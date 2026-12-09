-- Sohbet Aşama 1: gizlilik ayarları, mesaj istekleri, DM zenginleştirme.
-- Tüm gönderim tek kapıdan (send_dm) geçer; doğrudan INSERT kapatılır.

-- 1) Sohbet tercihleri ---------------------------------------------------
create table public.chat_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  who_can_message text not null default 'everyone' check (who_can_message in ('everyone','following','friends','nobody')),
  who_can_invite text not null default 'everyone' check (who_can_invite in ('everyone','friends','nobody')),
  show_online boolean not null default false,
  show_last_seen boolean not null default false,
  read_receipts boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.chat_prefs enable row level security;
create policy cp_own on public.chat_prefs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.chat_prefs from anon;
grant select, insert, update on public.chat_prefs to authenticated;

create table public.presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  last_seen timestamptz not null default now()
);
alter table public.presence enable row level security; -- politika yok: yalnızca RPC ile erişilir
revoke all on public.presence from anon, authenticated;

-- 2) Dostluk (Aşama 2'de gerçek tabloyla değiştirilecek) -------------------
create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$ select false $$;
revoke execute on function public.are_friends(uuid, uuid) from public, anon;
grant execute on function public.are_friends(uuid, uuid) to authenticated;

-- 3) Konuşmalar ve kişi başı durum -----------------------------------------
create table public.dm_threads (
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  initiator uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b),
  check (initiator in (user_a, user_b))
);
alter table public.dm_threads enable row level security;
create policy dt_read on public.dm_threads for select using (auth.uid() in (user_a, user_b));
revoke all on public.dm_threads from anon;
grant select on public.dm_threads to authenticated;

create table public.dm_member_state (
  user_id uuid not null references public.profiles(id) on delete cascade,
  other_id uuid not null references public.profiles(id) on delete cascade,
  archived boolean not null default false,
  muted boolean not null default false,
  read_upto timestamptz not null default '-infinity',
  primary key (user_id, other_id)
);
alter table public.dm_member_state enable row level security;
create policy dms_own on public.dm_member_state for select using (user_id = auth.uid());
revoke all on public.dm_member_state from anon;
grant select on public.dm_member_state to authenticated;

-- 4) messages genişletmesi ---------------------------------------------------
alter table public.messages
  add column kind text not null default 'text' check (kind in ('text','image','book','quote','post')),
  add column reply_to uuid references public.messages(id) on delete set null,
  add column ref_id uuid,
  add column image_path text;
alter table public.messages drop constraint messages_body_check;
alter table public.messages add constraint messages_body_check check (
  char_length(btrim(body)) <= 2000 and (kind <> 'text' or char_length(btrim(body)) >= 1));
alter table public.messages add constraint messages_ref_check check (
  (kind in ('book','quote','post') and ref_id is not null) or kind in ('text','image'));
alter table public.messages add constraint messages_img_check check ((kind = 'image') = (image_path is not null));

-- mevcut konuşmalar kabul edilmiş sayılır; okundu bilgisi kişi başı işarete taşınır
insert into public.dm_threads (user_a, user_b, initiator, status, created_at, updated_at)
select least(sender_id, recipient_id), greatest(sender_id, recipient_id),
       (array_agg(sender_id order by created_at))[1], 'accepted', min(created_at), max(created_at)
from public.messages group by 1, 2;

insert into public.dm_member_state (user_id, other_id, read_upto)
select recipient_id, sender_id, coalesce(max(created_at) filter (where read_at is not null), '-infinity')
from public.messages group by 1, 2
on conflict do nothing;

-- Doğrudan yazma kapanır; okuma sütun bazlı (read_at sızmasın)
drop policy msg_send on public.messages;
revoke insert, update on public.messages from authenticated;
revoke select on public.messages from authenticated;
grant select (id, sender_id, recipient_id, body, created_at, kind, reply_to, ref_id, image_path) on public.messages to authenticated;
grant delete on public.messages to authenticated;

-- 5) Özel görsel kovası ---------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-images', 'chat-images', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false;

create or replace function public.chat_can_see_image(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from messages m
    where m.image_path = p_name and auth.uid() in (m.sender_id, m.recipient_id)
      and not is_blocked_pair(m.sender_id, m.recipient_id));
$$;
revoke execute on function public.chat_can_see_image(text) from public, anon;
grant execute on function public.chat_can_see_image(text) to authenticated;

create policy st_chat_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy st_chat_sel on storage.objects for select to authenticated
  using (bucket_id = 'chat-images' and ((storage.foldername(name))[1] = auth.uid()::text or public.chat_can_see_image(name)));
create policy st_chat_del on storage.objects for delete to authenticated
  using (bucket_id = 'chat-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- 6) Gönderim kapısı -------------------------------------------------------
create or replace function public.send_dm(
  p_to uuid, p_body text, p_kind text default 'text',
  p_reply_to uuid default null, p_ref uuid default null, p_image text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); a uuid; b uuid; t dm_threads; pol text; known boolean;
  v_body text := btrim(coalesce(p_body, '')); new_id uuid; acc_new boolean;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  if p_to is null or p_to = me then raise exception 'Kendine mesaj gönderemezsin.'; end if;
  if exists (select 1 from profiles where id = me and suspended) then raise exception 'Hesabın askıda.'; end if;
  if not exists (select 1 from profiles where id = p_to) then raise exception 'Kullanıcı bulunamadı.'; end if;
  if is_blocked_pair(me, p_to) then raise exception 'Bu kullanıcıya mesaj gönderemezsin.'; end if;
  if p_kind not in ('text','image','book','quote','post') then raise exception 'Geçersiz mesaj türü.'; end if;
  if p_kind = 'text' and v_body = '' then raise exception 'Mesaj boş olamaz.'; end if;
  if char_length(v_body) > 2000 then raise exception 'Mesaj çok uzun.'; end if;
  if p_kind in ('book','quote','post') and p_ref is null then raise exception 'Paylaşılacak içerik eksik.'; end if;
  if p_kind = 'image' and (p_image is null or split_part(p_image, '/', 1) <> me::text) then raise exception 'Geçersiz görsel.'; end if;
  if p_kind <> 'image' then p_image := null; end if;
  if p_kind in ('text') and exists (select 1 from messages where sender_id = me and recipient_id = p_to
       and body = v_body and created_at > now() - interval '1 minute') then
    raise exception 'Aynı mesajı tekrar gönderemezsin.'; end if;

  a := least(me, p_to); b := greatest(me, p_to);
  select * into t from dm_threads where user_a = a and user_b = b for update;
  acc_new := (select created_at from profiles where id = me) > now() - interval '1 day';

  if not found then
    select who_can_message into pol from chat_prefs where user_id = p_to;
    pol := coalesce(pol, 'everyone');
    known := exists (select 1 from follows where follower_id = p_to and followee_id = me) or are_friends(me, p_to);
    if pol = 'nobody' then raise exception 'Bu kullanıcı mesaj kabul etmiyor.'; end if;
    if pol = 'friends' and not are_friends(me, p_to) then raise exception 'Bu kullanıcı yalnızca arkadaşlarından mesaj kabul ediyor.'; end if;
    if pol = 'following' and not known then raise exception 'Bu kullanıcı yalnızca takip ettiklerinden mesaj kabul ediyor.'; end if;
    if (select count(*) from dm_threads where initiator = me and created_at > now() - interval '1 day') >= (case when acc_new then 5 else 20 end) then
      raise exception 'Bugün çok fazla yeni kişiye yazdın. Yarın tekrar dene.'; end if;
    if (select count(*) from dm_threads where initiator = me and status = 'declined' and updated_at > now() - interval '7 days') >= 3 then
      raise exception 'İstekler art arda reddedildi; bir süre yeni kişiye yazamazsın.'; end if;
    if not known and (p_kind = 'image' or v_body ~* '(https?://|www\.)') then
      raise exception 'Kabul edilene kadar ilk mesajda bağlantı veya görsel gönderemezsin.'; end if;
    insert into dm_threads (user_a, user_b, initiator, status)
      values (a, b, me, case when known then 'accepted' else 'pending' end) returning * into t;
  elsif t.status = 'pending' then
    if t.initiator = me then
      if exists (select 1 from messages where sender_id = me and recipient_id = p_to) then
        raise exception 'İstek kabul edilene kadar yeni mesaj gönderemezsin.'; end if;
    else
      update dm_threads set status = 'accepted', updated_at = now() where user_a = a and user_b = b;
    end if;
  elsif t.status = 'declined' then
    if t.initiator = me then raise exception 'Mesaj isteğin reddedildi.'; end if;
    update dm_threads set status = 'accepted', updated_at = now() where user_a = a and user_b = b;
  end if;

  if p_reply_to is not null and not exists (
      select 1 from messages where id = p_reply_to and least(sender_id, recipient_id) = a and greatest(sender_id, recipient_id) = b) then
    raise exception 'Yanıtlanan mesaj bulunamadı.'; end if;

  insert into messages (sender_id, recipient_id, body, kind, reply_to, ref_id, image_path)
    values (me, p_to, v_body, p_kind, p_reply_to, p_ref, p_image) returning id into new_id;
  update dm_threads set updated_at = now() where user_a = a and user_b = b;
  update dm_member_state set archived = false where user_id = p_to and other_id = me and archived;
  return new_id;
end $$;

create or replace function public.accept_dm(p_other uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update dm_threads set status = 'accepted', updated_at = now()
   where user_a = least(auth.uid(), p_other) and user_b = greatest(auth.uid(), p_other)
     and initiator = p_other and status in ('pending','declined');
  if not found then raise exception 'İstek bulunamadı.'; end if;
end $$;

create or replace function public.decline_dm(p_other uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update dm_threads set status = 'declined', updated_at = now()
   where user_a = least(auth.uid(), p_other) and user_b = greatest(auth.uid(), p_other)
     and initiator = p_other and status = 'pending';
  if not found then raise exception 'İstek bulunamadı.'; end if;
end $$;

create or replace function public.set_dm_state(p_other uuid, p_archived boolean default null, p_muted boolean default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  insert into dm_member_state (user_id, other_id, archived, muted)
    values (auth.uid(), p_other, coalesce(p_archived, false), coalesce(p_muted, false))
  on conflict (user_id, other_id) do update set
    archived = coalesce(p_archived, dm_member_state.archived),
    muted = coalesce(p_muted, dm_member_state.muted);
end $$;

create or replace function public.mark_thread_read(p_other uuid) returns void language sql security definer set search_path = public as $$
  insert into dm_member_state (user_id, other_id, read_upto) values (auth.uid(), p_other, now())
  on conflict (user_id, other_id) do update set read_upto = now(); $$;

-- 7) Okuma / liste RPC'leri --------------------------------------------------
create or replace function public.inbox2(p_archived boolean default false)
returns table (other_id uuid, username text, display_name text, avatar_url text, last_body text, last_kind text,
               last_sender uuid, last_at timestamptz, unread bigint, status text, i_started boolean, muted boolean, archived boolean)
language sql stable security definer set search_path = public as $$
  select o.other, p.username, p.display_name, p.avatar_url, lm.body, lm.kind, lm.sender_id, lm.created_at,
         (select count(*) from messages x where x.sender_id = o.other and x.recipient_id = auth.uid()
            and x.created_at > coalesce(s.read_upto, '-infinity')),
         t.status, t.initiator = auth.uid(), coalesce(s.muted, false), coalesce(s.archived, false)
  from (select case when user_a = auth.uid() then user_b else user_a end as other, user_a, user_b from dm_threads
        where auth.uid() in (user_a, user_b)) o
  join dm_threads t on t.user_a = o.user_a and t.user_b = o.user_b
  join profiles p on p.id = o.other
  left join dm_member_state s on s.user_id = auth.uid() and s.other_id = o.other
  cross join lateral (select m.body, m.kind, m.sender_id, m.created_at from messages m
      where least(m.sender_id, m.recipient_id) = o.user_a and greatest(m.sender_id, m.recipient_id) = o.user_b
      order by m.created_at desc limit 1) lm
  where not is_blocked_pair(auth.uid(), o.other)
    and coalesce(s.archived, false) = p_archived
    and (t.status = 'accepted' or (t.status = 'pending' and t.initiator = auth.uid()))
  order by lm.created_at desc;
$$;

create or replace function public.inbox()
returns table (other_id uuid, username text, display_name text, avatar_url text, last_body text, last_at timestamptz, unread bigint)
language sql stable security definer set search_path = public as $$
  select other_id, username, display_name, avatar_url, last_body, last_at, unread from inbox2(false); $$;

create or replace function public.message_requests()
returns table (other_id uuid, username text, display_name text, avatar_url text, first_body text, first_kind text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select o.other, p.username, p.display_name, p.avatar_url, lm.body, lm.kind, lm.created_at
  from (select case when user_a = auth.uid() then user_b else user_a end as other, user_a, user_b, initiator from dm_threads
        where auth.uid() in (user_a, user_b) and status = 'pending') o
  join profiles p on p.id = o.other
  cross join lateral (select m.body, m.kind, m.created_at from messages m
      where least(m.sender_id, m.recipient_id) = o.user_a and greatest(m.sender_id, m.recipient_id) = o.user_b
      order by m.created_at desc limit 1) lm
  where o.initiator = o.other and not is_blocked_pair(auth.uid(), o.other)
  order by lm.created_at desc;
$$;

create or replace function public.unread_messages() returns bigint language sql stable security definer set search_path = public as $$
  select coalesce(sum(unread), 0)::bigint from inbox2(false) where not muted; $$;

create or replace function public.pending_requests() returns bigint language sql stable security definer set search_path = public as $$
  select count(*) from message_requests(); $$;

create or replace function public.dm_thread_info(p_other uuid)
returns table (status text, i_started boolean, muted boolean, archived boolean, other_read_upto timestamptz, other_online boolean, other_last_seen timestamptz)
language sql stable security definer set search_path = public as $$
  select t.status, t.initiator = auth.uid(), coalesce(s.muted, false), coalesce(s.archived, false),
    case when coalesce((select read_receipts from chat_prefs where user_id = auth.uid()), false)
          and coalesce((select read_receipts from chat_prefs where user_id = p_other), false)
         then (select read_upto from dm_member_state where user_id = p_other and other_id = auth.uid()) end,
    case when coalesce((select show_online from chat_prefs where user_id = auth.uid()), false)
          and coalesce((select show_online from chat_prefs where user_id = p_other), false)
         then coalesce((select last_seen from presence where user_id = p_other) > now() - interval '2 minutes', false) end,
    case when coalesce((select show_last_seen from chat_prefs where user_id = auth.uid()), false)
          and coalesce((select show_last_seen from chat_prefs where user_id = p_other), false)
         then (select last_seen from presence where user_id = p_other) end
  from (select 1) x
  left join dm_threads t on t.user_a = least(auth.uid(), p_other) and t.user_b = greatest(auth.uid(), p_other)
  left join dm_member_state s on s.user_id = auth.uid() and s.other_id = p_other
  where not is_blocked_pair(auth.uid(), p_other);
$$;

create or replace function public.touch_presence() returns void language sql security definer set search_path = public as $$
  insert into presence (user_id, last_seen) select auth.uid(), now() where auth.uid() is not null
  on conflict (user_id) do update set last_seen = now(); $$;

create or replace function public.my_chat_prefs()
returns table (who_can_message text, who_can_invite text, show_online boolean, show_last_seen boolean, read_receipts boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(c.who_can_message, 'everyone'), coalesce(c.who_can_invite, 'everyone'),
         coalesce(c.show_online, false), coalesce(c.show_last_seen, false), coalesce(c.read_receipts, false)
  from (select 1) x left join chat_prefs c on c.user_id = auth.uid(); $$;

create or replace function public.set_chat_prefs(p_msg text, p_invite text, p_online boolean, p_seen boolean, p_receipts boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  insert into chat_prefs (user_id, who_can_message, who_can_invite, show_online, show_last_seen, read_receipts, updated_at)
  values (auth.uid(), p_msg, p_invite, p_online, p_seen, p_receipts, now())
  on conflict (user_id) do update set who_can_message = excluded.who_can_message, who_can_invite = excluded.who_can_invite,
    show_online = excluded.show_online, show_last_seen = excluded.show_last_seen,
    read_receipts = excluded.read_receipts, updated_at = now();
end $$;

create or replace function public.my_blocked()
returns table (user_id uuid, username text, display_name text, avatar_url text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.blocked_id, p.username, p.display_name, p.avatar_url, b.created_at
  from blocked_users b join profiles p on p.id = b.blocked_id where b.blocker_id = auth.uid() order by b.created_at desc; $$;

revoke execute on function
  public.send_dm(uuid,text,text,uuid,uuid,text), public.accept_dm(uuid), public.decline_dm(uuid),
  public.set_dm_state(uuid,boolean,boolean), public.mark_thread_read(uuid), public.inbox2(boolean), public.inbox(),
  public.message_requests(), public.unread_messages(), public.pending_requests(), public.dm_thread_info(uuid),
  public.touch_presence(), public.my_chat_prefs(), public.set_chat_prefs(text,text,boolean,boolean,boolean), public.my_blocked()
  from public, anon;
grant execute on function
  public.send_dm(uuid,text,text,uuid,uuid,text), public.accept_dm(uuid), public.decline_dm(uuid),
  public.set_dm_state(uuid,boolean,boolean), public.mark_thread_read(uuid), public.inbox2(boolean), public.inbox(),
  public.message_requests(), public.unread_messages(), public.pending_requests(), public.dm_thread_info(uuid),
  public.touch_presence(), public.my_chat_prefs(), public.set_chat_prefs(text,text,boolean,boolean,boolean), public.my_blocked()
  to authenticated;

create index dm_member_state_other_idx on public.dm_member_state (other_id);
create index dm_threads_initiator_idx on public.dm_threads (initiator, created_at);
create index dm_threads_b_idx on public.dm_threads (user_b);
create index messages_reply_idx on public.messages (reply_to) where reply_to is not null;
