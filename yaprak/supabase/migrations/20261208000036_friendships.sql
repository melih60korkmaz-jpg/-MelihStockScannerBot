-- Sohbet Aşama 2: arkadaşlık (takipten ayrı)
create table public.friendships (
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  requester uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b), check (requester in (user_a, user_b))
);
create index friendships_b_idx on public.friendships (user_b);
create index friendships_requester_idx on public.friendships (requester, created_at);
alter table public.friendships enable row level security;
create policy fr_read on public.friendships for select using (auth.uid() in (user_a, user_b));
revoke all on public.friendships from anon;
grant select on public.friendships to authenticated;

alter table public.chat_prefs add column friend_requests boolean not null default true;

create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from friendships where user_a = least(a, b) and user_b = greatest(a, b) and status = 'accepted') $$;

create or replace function public.friend_state(p_other uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select case when status = 'accepted' then 'friends'
                               when status = 'pending' and requester = auth.uid() then 'outgoing'
                               when status = 'pending' then 'incoming'
                               when requester = auth.uid() then 'declined' else 'none' end
     from friendships where user_a = least(auth.uid(), p_other) and user_b = greatest(auth.uid(), p_other)), 'none') $$;

create or replace function public.send_friend_request(p_to uuid) returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); f friendships;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  if p_to = me then raise exception 'Kendine istek gönderemezsin.'; end if;
  if exists (select 1 from profiles where id = me and suspended) then raise exception 'Hesabın askıda.'; end if;
  if not exists (select 1 from profiles where id = p_to) or is_blocked_pair(me, p_to) then raise exception 'Bu kullanıcıya istek gönderemezsin.'; end if;
  if not coalesce((select friend_requests from chat_prefs where user_id = p_to), true) then raise exception 'Bu kullanıcı arkadaşlık isteği kabul etmiyor.'; end if;
  select * into f from friendships where user_a = least(me, p_to) and user_b = greatest(me, p_to) for update;
  if found then
    if f.status = 'accepted' then raise exception 'Zaten arkadaşsınız.'; end if;
    if f.status = 'pending' and f.requester = me then raise exception 'İstek zaten gönderildi.'; end if;
    if f.status = 'pending' then -- karşılıklı istek: doğrudan kabul
      update friendships set status = 'accepted', updated_at = now() where user_a = f.user_a and user_b = f.user_b; return; end if;
    if f.requester = me and f.updated_at > now() - interval '30 days' then raise exception 'İstek reddedildi; 30 gün sonra tekrar deneyebilirsin.'; end if;
    update friendships set status = 'pending', requester = me, updated_at = now(), created_at = now() where user_a = f.user_a and user_b = f.user_b; return;
  end if;
  if (select count(*) from friendships where requester = me and status = 'pending') >= 50 then raise exception 'Bekleyen istek sınırına ulaştın (50).'; end if;
  if (select count(*) from friendships where requester = me and created_at > now() - interval '1 day') >= (case when (select created_at from profiles where id = me) > now() - interval '1 day' then 5 else 30 end) then
    raise exception 'Bugün çok fazla istek gönderdin. Yarın tekrar dene.'; end if;
  insert into friendships (user_a, user_b, requester) values (least(me, p_to), greatest(me, p_to), me);
end $$;

create or replace function public.respond_friend_request(p_other uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  update friendships set status = case when p_accept then 'accepted' else 'declined' end, updated_at = now()
   where user_a = least(auth.uid(), p_other) and user_b = greatest(auth.uid(), p_other) and requester = p_other and status = 'pending';
  if not found then raise exception 'İstek bulunamadı.'; end if;
end $$;

-- arkadaşlıktan çıkar veya gönderilen isteği geri çek
create or replace function public.remove_friend(p_other uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from friendships where user_a = least(auth.uid(), p_other) and user_b = greatest(auth.uid(), p_other)
    and (status = 'accepted' or (status = 'pending' and requester = auth.uid()));
end $$;

create or replace function public.my_friends(p_kind text default 'friends')
returns table (user_id uuid, username text, display_name text, avatar_url text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, p.avatar_url, f.updated_at
  from friendships f join profiles p on p.id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
  where auth.uid() in (f.user_a, f.user_b) and not is_blocked_pair(auth.uid(), p.id)
    and ((p_kind = 'friends' and f.status = 'accepted')
      or (p_kind = 'incoming' and f.status = 'pending' and f.requester <> auth.uid())
      or (p_kind = 'outgoing' and f.status = 'pending' and f.requester = auth.uid()))
  order by f.updated_at desc $$;

-- engellenince arkadaşlık düşer
create or replace function public.block_drops_friendship() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from friendships where user_a = least(new.blocker_id, new.blocked_id) and user_b = greatest(new.blocker_id, new.blocked_id);
  return new;
end $$;
create trigger blocked_users_drop_friend after insert on public.blocked_users for each row execute function public.block_drops_friendship();
revoke execute on function public.block_drops_friendship() from public, anon, authenticated;

-- tercihlere "arkadaşlık isteği al" eklendi
drop function public.my_chat_prefs();
drop function public.set_chat_prefs(text, text, boolean, boolean, boolean);
create function public.my_chat_prefs()
returns table (who_can_message text, who_can_invite text, show_online boolean, show_last_seen boolean, read_receipts boolean, friend_requests boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(c.who_can_message, 'everyone'), coalesce(c.who_can_invite, 'everyone'),
         coalesce(c.show_online, false), coalesce(c.show_last_seen, false), coalesce(c.read_receipts, false), coalesce(c.friend_requests, true)
  from (select 1) x left join chat_prefs c on c.user_id = auth.uid(); $$;
create function public.set_chat_prefs(p_msg text, p_invite text, p_online boolean, p_seen boolean, p_receipts boolean, p_friend boolean default true)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  insert into chat_prefs (user_id, who_can_message, who_can_invite, show_online, show_last_seen, read_receipts, friend_requests, updated_at)
  values (auth.uid(), p_msg, p_invite, p_online, p_seen, p_receipts, p_friend, now())
  on conflict (user_id) do update set who_can_message = excluded.who_can_message, who_can_invite = excluded.who_can_invite,
    show_online = excluded.show_online, show_last_seen = excluded.show_last_seen, read_receipts = excluded.read_receipts,
    friend_requests = excluded.friend_requests, updated_at = now();
end $$;

revoke execute on function public.friend_state(uuid), public.send_friend_request(uuid), public.respond_friend_request(uuid,boolean),
  public.remove_friend(uuid), public.my_friends(text), public.my_chat_prefs(), public.set_chat_prefs(text,text,boolean,boolean,boolean,boolean) from public, anon;
grant execute on function public.friend_state(uuid), public.send_friend_request(uuid), public.respond_friend_request(uuid,boolean),
  public.remove_friend(uuid), public.my_friends(text), public.my_chat_prefs(), public.set_chat_prefs(text,text,boolean,boolean,boolean,boolean) to authenticated;
