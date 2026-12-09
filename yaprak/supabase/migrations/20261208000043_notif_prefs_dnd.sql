-- m43 (Sohbet Aşama 5): bildirim tercihleri, Rahatsız Etme (sunucuda uygulanır), özel mesaj/grup/arkadaş bildirimleri
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden','beta_invite','beta_note','appeal_result',
   'support_reply','support_new','dm','group_reply','group_announce','friend_request','friend_accept'));

create table public.notif_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  push_enabled boolean not null default true,
  t_follows boolean not null default true,
  t_likes boolean not null default true,
  t_comments boolean not null default true,
  t_chapters boolean not null default true,
  t_messages boolean not null default true,
  t_friends boolean not null default true,
  t_groups boolean not null default true,
  t_reading boolean not null default true,
  dnd_enabled boolean not null default false,
  dnd_start time not null default '23:00',
  dnd_end time not null default '08:00',
  dnd_days smallint[] not null default '{1,2,3,4,5,6,7}',   -- ISO gün (1=Pzt … 7=Paz); aralık o gün başlar
  dnd_level text not null default 'all' check (dnd_level in ('all','important')),
  snooze_until timestamptz,
  tz text not null default 'Europe/Istanbul',
  updated_at timestamptz not null default now()
);
alter table public.notif_prefs enable row level security;
create policy np_own on public.notif_prefs for select using (user_id = auth.uid());
revoke all on public.notif_prefs from anon, authenticated;
grant select on public.notif_prefs to authenticated;

-- Önemli türler: Rahatsız Etme "yalnızca önemli" iken ve tür anahtarlarından bağımsız geçer
create or replace function public.notif_is_important(p_type text, p_user uuid, p_actor uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_type in ('support_reply','support_new','appeal_result','group_announce')
      or (p_type in ('dm','friend_request','friend_accept') and p_actor is not null and are_friends(p_user, p_actor)) $$;

create or replace function public.notif_type_on(p_user uuid, p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_type in ('support_reply','support_new','appeal_result') then true else coalesce((
    select case
      when p_type = 'follow' then t_follows when p_type = 'book_like' then t_likes
      when p_type in ('comment','post_comment') then t_comments when p_type in ('new_chapter','new_book') then t_chapters
      when p_type = 'dm' then t_messages when p_type in ('friend_request','friend_accept') then t_friends
      when p_type in ('group_reply','group_announce') then t_groups else t_reading end
    from notif_prefs where user_id = p_user), true) end $$;

-- Rahatsız Etme: erteleme veya takvim penceresi içinde mi? (gece yarısını aşan aralıklar desteklenir)
create or replace function public.notif_in_dnd(p_user uuid, p_at timestamptz default now()) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare p notif_prefs; lt timestamp; t time; d int; pd int; ok boolean;
begin
  select * into p from notif_prefs where user_id = p_user;
  if not found then return false; end if;
  if p.snooze_until is not null and p.snooze_until > p_at then return true; end if;
  if not p.dnd_enabled then return false; end if;
  lt := p_at at time zone p.tz; t := lt::time; d := extract(isodow from lt)::int; pd := case when d = 1 then 7 else d - 1 end;
  if p.dnd_start <= p.dnd_end then ok := (t >= p.dnd_start and t < p.dnd_end and d = any(p.dnd_days));
  else ok := ((t >= p.dnd_start and d = any(p.dnd_days)) or (t < p.dnd_end and pd = any(p.dnd_days))); end if;
  return ok;
end $$;

-- Kapalı türler hiç bildirim satırı oluşturmaz
create or replace function public.notif_prefs_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not notif_type_on(new.user_id, new.type) then return null; end if;
  return new;
end $$;
create trigger notifications_prefs_guard before insert on public.notifications for each row execute function public.notif_prefs_guard();
revoke execute on function public.notif_prefs_guard() from public, anon, authenticated;

-- Anlık bildirim: ana anahtar + Rahatsız Etme (sunucuda); metinler genişletildi
create or replace function public.push_on_notification() returns trigger language plpgsql security definer set search_path = public as $$
declare actor text; body text; p notif_prefs; imp boolean;
begin
  if not exists (select 1 from push_tokens where user_id = new.user_id) then return new; end if;
  select * into p from notif_prefs where user_id = new.user_id;
  if found and not p.push_enabled then return new; end if;
  imp := notif_is_important(new.type, new.user_id, new.actor_id);
  if notif_in_dnd(new.user_id) and not (imp and found and p.dnd_level = 'important' and (p.snooze_until is null or p.snooze_until <= now())) then return new; end if;
  select coalesce(display_name, username) into actor from profiles where id = new.actor_id;
  body := coalesce('@' || actor || ' ', '') || case new.type
    when 'follow' then 'seni takip etmeye başladı' when 'book_like' then 'kitabını beğendi' when 'comment' then 'yorum yaptı'
    when 'new_chapter' then 'yeni bir bölüm yayımladı' when 'new_book' then 'yeni bir kitap yayımladı' when 'post_comment' then 'gönderine yorum yaptı'
    when 'beta_invite' then 'seni beta okuyucu olarak davet etti' when 'beta_note' then 'taslağına beta notu bıraktı' when 'collab' then 'ortak yazarlık hakkında bir gelişme var'
    when 'badge' then 'yeni bir rozet kazandın' when 'goal' then 'haftalık okuma hedefine ulaştın' when 'goal_day' then 'bugünkü okuma hedefine ulaştın'
    when 'dm' then 'sana mesaj gönderdi' when 'group_reply' then 'sohbette mesajını yanıtladı' when 'group_announce' then 'bir grupta duyuru yaptı'
    when 'friend_request' then 'sana arkadaşlık isteği gönderdi' when 'friend_accept' then 'arkadaşlık isteğini kabul etti'
    when 'support_reply' then 'destek mesajına yanıt verdi' when 'support_new' then 'yöneticiye yeni bir destek mesajı gönderdi'
    when 'appeal_result' then 'itirazın sonuçlandı'
    else 'yeni bir bildirimin var' end;
  perform public.push_send(new.user_id, 'Yaprak', body, jsonb_build_object('type', new.type, 'book_id', new.book_id, 'ref_id', new.ref_id));
  return new;
end $$;

-- Özel mesaj bildirimi: sessize alınan konuşma bildirim üretmez; 15 dk içinde tekrar yok (yığılmaz)
create or replace function public.notify_on_dm() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from dm_member_state where user_id = new.recipient_id and other_id = new.sender_id and muted) then return new; end if;
  if is_blocked_pair(new.sender_id, new.recipient_id) then return new; end if;
  if exists (select 1 from notifications where user_id = new.recipient_id and type = 'dm' and ref_id = new.sender_id and not read and created_at > now() - interval '15 minutes') then return new; end if;
  insert into notifications (user_id, actor_id, type, ref_id) values (new.recipient_id, new.sender_id, 'dm', new.sender_id);
  return new;
end $$;
create trigger messages_notify after insert on public.messages for each row execute function public.notify_on_dm();

-- Grup: yalnızca yanıt (yanıtlanan kişiye) ve duyuru (sessize almayan üyelere) bildirim üretir; kalabalık odalarda yığılma olmaz
create or replace function public.notify_on_group_message() returns trigger language plpgsql security definer set search_path = public as $$
declare ra uuid;
begin
  if new.kind = 'announcement' then
    insert into notifications (user_id, actor_id, type, ref_id)
      select m.user_id, new.sender_id, 'group_announce', new.group_id from chat_group_members m
      where m.group_id = new.group_id and m.user_id <> new.sender_id and not m.notif_muted and not is_blocked_pair(m.user_id, new.sender_id) limit 1000;
  elsif new.reply_to is not null then
    select sender_id into ra from chat_group_messages where id = new.reply_to;
    if ra is not null and ra <> new.sender_id and is_chat_member(new.group_id, ra) and not is_blocked_pair(ra, new.sender_id)
       and not exists (select 1 from chat_group_members where group_id = new.group_id and user_id = ra and notif_muted)
       and not exists (select 1 from notifications where user_id = ra and type = 'group_reply' and ref_id = new.group_id and not read and created_at > now() - interval '15 minutes') then
      insert into notifications (user_id, actor_id, type, ref_id) values (ra, new.sender_id, 'group_reply', new.group_id);
    end if;
  end if;
  return new;
end $$;
create trigger chat_group_messages_notify after insert on public.chat_group_messages for each row execute function public.notify_on_group_message();

-- Arkadaşlık bildirimleri
create or replace function public.notify_on_friendship() returns trigger language plpgsql security definer set search_path = public as $$
declare other uuid;
begin
  other := case when new.user_a = new.requester then new.user_b else new.user_a end;
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status <> 'pending') then
    insert into notifications (user_id, actor_id, type, ref_id) values (other, new.requester, 'friend_request', new.requester);
  elsif new.status = 'accepted' and tg_op = 'UPDATE' and old.status = 'pending' then
    insert into notifications (user_id, actor_id, type, ref_id) values (new.requester, other, 'friend_accept', other);
  end if;
  return new;
end $$;
create trigger friendships_notify after insert or update of status on public.friendships for each row execute function public.notify_on_friendship();
revoke execute on function public.notify_on_dm(), public.notify_on_group_message(), public.notify_on_friendship() from public, anon, authenticated;

-- Konuşma/grup okunduğunda ilgili bildirimler okundu olur
create or replace function public.mark_thread_read(p_other uuid) returns void language sql security definer set search_path = public as $$
  insert into dm_member_state (user_id, other_id, read_upto) values (auth.uid(), p_other, now())
  on conflict (user_id, other_id) do update set read_upto = now();
  update notifications set read = true where user_id = auth.uid() and type = 'dm' and ref_id = p_other and not read; $$;
create or replace function public.set_chat_group_state(p_id uuid, p_muted boolean default null, p_read boolean default false) returns void language plpgsql security definer set search_path = public as $$
begin
  update chat_group_members set notif_muted = coalesce(p_muted, notif_muted), read_upto = case when p_read then now() else read_upto end
   where group_id = p_id and user_id = auth.uid();
  if p_read then update notifications set read = true where user_id = auth.uid() and type in ('group_reply','group_announce') and ref_id = p_id and not read; end if;
end $$;

-- Tercih RPC'leri
create or replace function public.my_notif_prefs() returns table (push_enabled boolean, t_follows boolean, t_likes boolean, t_comments boolean, t_chapters boolean, t_messages boolean,
  t_friends boolean, t_groups boolean, t_reading boolean, dnd_enabled boolean, dnd_start text, dnd_end text, dnd_days smallint[], dnd_level text, snooze_until timestamptz, tz text, in_dnd boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(p.push_enabled, true), coalesce(p.t_follows, true), coalesce(p.t_likes, true), coalesce(p.t_comments, true), coalesce(p.t_chapters, true), coalesce(p.t_messages, true),
    coalesce(p.t_friends, true), coalesce(p.t_groups, true), coalesce(p.t_reading, true), coalesce(p.dnd_enabled, false),
    to_char(coalesce(p.dnd_start, '23:00'::time), 'HH24:MI'), to_char(coalesce(p.dnd_end, '08:00'::time), 'HH24:MI'),
    coalesce(p.dnd_days, '{1,2,3,4,5,6,7}'::smallint[]), coalesce(p.dnd_level, 'all'), p.snooze_until, coalesce(p.tz, 'Europe/Istanbul'), notif_in_dnd(auth.uid())
  from (select 1) x left join notif_prefs p on p.user_id = auth.uid() $$;

create or replace function public.set_notif_prefs(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k text; v jsonb; days smallint[]; z text;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  insert into notif_prefs (user_id) values (me) on conflict do nothing;
  for k, v in select * from jsonb_each(p) loop
    if k in ('push_enabled','t_follows','t_likes','t_comments','t_chapters','t_messages','t_friends','t_groups','t_reading','dnd_enabled') then
      if jsonb_typeof(v) <> 'boolean' then raise exception 'Geçersiz değer: %', k; end if;
      execute format('update notif_prefs set %I = $1, updated_at = now() where user_id = $2', k) using (v #>> '{}')::boolean, me;
    elsif k in ('dnd_start','dnd_end') then
      execute format('update notif_prefs set %I = $1::time, updated_at = now() where user_id = $2', k) using v #>> '{}', me;
    elsif k = 'dnd_days' then
      select coalesce(array_agg(x::smallint), '{}') into days from jsonb_array_elements_text(v) x where x::int between 1 and 7;
      update notif_prefs set dnd_days = days, updated_at = now() where user_id = me;
    elsif k = 'dnd_level' then
      if (v #>> '{}') not in ('all','important') then raise exception 'Geçersiz seviye.'; end if;
      update notif_prefs set dnd_level = v #>> '{}', updated_at = now() where user_id = me;
    elsif k = 'snooze_minutes' then
      update notif_prefs set snooze_until = case when (v #>> '{}')::int <= 0 then null else now() + make_interval(mins => least((v #>> '{}')::int, 60 * 24 * 7)) end, updated_at = now() where user_id = me;
    elsif k = 'tz' then
      z := v #>> '{}'; if not exists (select 1 from pg_timezone_names where name = z) then raise exception 'Geçersiz saat dilimi.'; end if;
      update notif_prefs set tz = z, updated_at = now() where user_id = me;
    else raise exception 'Bilinmeyen ayar: %', k; end if;
  end loop;
end $$;

revoke execute on function public.notif_is_important(text,uuid,uuid), public.notif_type_on(uuid,text), public.notif_in_dnd(uuid,timestamptz), public.my_notif_prefs(), public.set_notif_prefs(jsonb) from public, anon;
grant execute on function public.my_notif_prefs(), public.set_notif_prefs(jsonb) to authenticated;
