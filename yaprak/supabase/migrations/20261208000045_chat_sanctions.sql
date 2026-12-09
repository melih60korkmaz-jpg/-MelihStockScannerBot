-- m45 (Sohbet Aşama 6): sunucuda doğrulanan şikâyet delili, yaptırımlar (uyarı/susturma/yasak), itiraz, yönetim
alter table public.reports add column subject_user uuid references public.profiles(id) on delete set null;
create index reports_subject_idx on public.reports (subject_user) where subject_user is not null;

-- Şikâyet eklenirken: hedef kullanıcıyı belirle; sohbet mesajı şikâyetlerinde delil kopyasını SUNUCU alır (istemciye güvenilmez)
create or replace function public.reports_prepare() returns trigger language plpgsql security definer set search_path = public as $$
declare m record; g record; un text;
begin
  if new.target_type = 'dm_message' then
    select * into m from messages where id = new.target_id;
    if not found or auth.uid() is distinct from new.reporter_id or new.reporter_id not in (m.sender_id, m.recipient_id) or m.sender_id = new.reporter_id then
      raise exception 'Bu mesajı bildiremezsin.'; end if;
    select username into un from profiles where id = m.sender_id;
    new.subject_user := m.sender_id;
    new.evidence := left('@' || un || ': ' || case when m.kind = 'text' then m.body else '[' || m.kind || '] ' || m.body end, 1000);
  elsif new.target_type = 'group_message' then
    select * into g from chat_group_messages where id = new.target_id;
    if not found or auth.uid() is distinct from new.reporter_id or not is_chat_member(g.group_id, new.reporter_id) or g.sender_id = new.reporter_id then
      raise exception 'Bu mesajı bildiremezsin.'; end if;
    select username into un from profiles where id = g.sender_id;
    new.subject_user := g.sender_id;
    new.evidence := left('@' || un || ': ' || case when g.kind in ('text','announcement') then g.body else '[' || g.kind || '] ' || g.body end, 1000);
  elsif new.target_type in ('user','group_admin') then new.subject_user := new.target_id;
  elsif new.target_type = 'chat_group' then select owner_id into new.subject_user from chat_groups where id = new.target_id;
  end if;
  return new;
end $$;
create trigger reports_prepare_trg before insert on public.reports for each row execute function public.reports_prepare();
revoke execute on function public.reports_prepare() from public, anon, authenticated;

-- Yaptırımlar
create table public.chat_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('warning','mute','ban')),
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  expires_at timestamptz,
  status text not null default 'active' check (status in ('active','lifted')),
  created_by uuid references public.profiles(id) on delete set null,
  report_id uuid references public.reports(id) on delete set null,
  created_at timestamptz not null default now(),
  lifted_at timestamptz,
  check ((kind = 'mute') = (expires_at is not null))
);
create index chat_sanctions_user_idx on public.chat_sanctions (user_id, status);
create index chat_sanctions_by_idx on public.chat_sanctions (created_by) where created_by is not null;
create index chat_sanctions_report_idx on public.chat_sanctions (report_id) where report_id is not null;
alter table public.chat_sanctions enable row level security;
create policy cs_own on public.chat_sanctions for select using (user_id = auth.uid());
revoke all on public.chat_sanctions from anon, authenticated;
grant select on public.chat_sanctions to authenticated;

create table public.chat_appeals (
  id uuid primary key default gen_random_uuid(),
  sanction_id uuid not null references public.chat_sanctions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 10 and 1000),
  status text not null default 'open' check (status in ('open','accepted','rejected')),
  admin_note text check (char_length(admin_note) <= 500),
  resolved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index chat_appeals_one_open on public.chat_appeals (sanction_id) where status = 'open';
create index chat_appeals_user_idx on public.chat_appeals (user_id);
alter table public.chat_appeals enable row level security;
create policy ca_own on public.chat_appeals for select using (user_id = auth.uid());
revoke all on public.chat_appeals from anon, authenticated;
grant select on public.chat_appeals to authenticated;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden','beta_invite','beta_note','appeal_result',
   'support_reply','support_new','dm','group_reply','group_announce','friend_request','friend_accept','sanction'));
create or replace function public.notif_is_important(p_type text, p_user uuid, p_actor uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_type in ('support_reply','support_new','appeal_result','group_announce','sanction')
      or (p_type in ('dm','friend_request','friend_accept') and p_actor is not null and are_friends(p_user, p_actor)) $$;
create or replace function public.notif_type_on(p_user uuid, p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_type in ('support_reply','support_new','appeal_result','sanction') then true else coalesce((
    select case
      when p_type = 'follow' then t_follows when p_type = 'book_like' then t_likes
      when p_type in ('comment','post_comment') then t_comments when p_type in ('new_chapter','new_book') then t_chapters
      when p_type = 'dm' then t_messages when p_type in ('friend_request','friend_accept') then t_friends
      when p_type in ('group_reply','group_announce') then t_groups else t_reading end
    from notif_prefs where user_id = p_user), true) end $$;

-- Etkin kısıtlama var mı? (uyarı kısıtlamaz)
create or replace function public.chat_restricted(p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from chat_sanctions where user_id = p_user and status = 'active' and kind in ('mute','ban') and (expires_at is null or expires_at > now())) $$;

create or replace function public.chat_sanction_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  u := case when tg_table_name = 'friendships' then (to_jsonb(new) ->> 'requester')::uuid else (to_jsonb(new) ->> 'sender_id')::uuid end;
  if tg_table_name = 'friendships' and (to_jsonb(new) ->> 'status') <> 'pending' then return new; end if;
  if chat_restricted(u) then raise exception 'Sohbet özelliklerin kısıtlandı. Ayrıntı ve itiraz için Sohbet ayarları > Yaptırımlarım.'; end if;
  return new;
end $$;
create trigger messages_sanction_guard before insert on public.messages for each row execute function public.chat_sanction_guard();
create trigger chat_group_messages_sanction_guard before insert on public.chat_group_messages for each row execute function public.chat_sanction_guard();
create trigger friendships_sanction_guard before insert or update of status, requester on public.friendships for each row execute function public.chat_sanction_guard();
revoke execute on function public.chat_sanction_guard() from public, anon, authenticated;

-- Yönetim: yaptırım ver / kaldır
create or replace function public.admin_sanction(p_user uuid, p_kind text, p_hours integer, p_reason text, p_report uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  perform public.require_staff();
  if p_kind not in ('warning','mute','ban') then raise exception 'Geçersiz yaptırım.'; end if;
  if p_user = auth.uid() then raise exception 'Kendine yaptırım uygulayamazsın.'; end if;
  if (select role from profiles where id = p_user) in ('admin','moderator') then raise exception 'Yönetim ekibine yaptırım uygulanamaz.'; end if;
  if p_kind = 'mute' and (p_hours is null or p_hours < 1 or p_hours > 720) then raise exception 'Susturma süresi 1–720 saat olmalı.'; end if;
  insert into chat_sanctions (user_id, kind, reason, expires_at, created_by, report_id)
    values (p_user, p_kind, btrim(p_reason), case when p_kind = 'mute' then now() + make_interval(hours => p_hours) end, auth.uid(), p_report) returning id into sid;
  insert into notifications (user_id, actor_id, type, ref_id) values (p_user, auth.uid(), 'sanction', sid);
  if p_report is not null then
    update reports set status = 'resolved' where status = 'open' and (id = p_report or (subject_user = p_user and target_type = (select target_type from reports where id = p_report) and target_id = (select target_id from reports where id = p_report)));
  end if;
  perform public.admin_log_action('chat_' || p_kind, 'user', p_user, p_reason);
  return sid;
end $$;

create or replace function public.admin_lift_sanction(p_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_staff();
  update chat_sanctions set status = 'lifted', lifted_at = now() where id = p_id and status = 'active';
  if not found then raise exception 'Aktif yaptırım bulunamadı.'; end if;
  perform public.admin_log_action('chat_sanction_lifted', 'user', (select user_id from chat_sanctions where id = p_id), p_note);
end $$;

create or replace function public.admin_chat_sanctions(p_active boolean default true)
returns table (id uuid, user_id uuid, username text, kind text, reason text, expires_at timestamptz, status text, created_at timestamptz, by_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_staff();
  return query select s.id, s.user_id, p.username, s.kind, s.reason, s.expires_at, s.status, s.created_at, b.username
    from chat_sanctions s join profiles p on p.id = s.user_id left join profiles b on b.id = s.created_by
    where (not p_active) or (s.status = 'active' and s.kind in ('mute','ban') and (s.expires_at is null or s.expires_at > now()))
    order by s.created_at desc limit 100;
end $$;

-- Kullanıcı: yaptırımlarım ve itiraz
create or replace function public.my_sanctions()
returns table (id uuid, kind text, reason text, expires_at timestamptz, status text, active boolean, created_at timestamptz, appeal_status text, appeal_note text)
language sql stable security definer set search_path = public as $$
  select s.id, s.kind, s.reason, s.expires_at, s.status,
    (s.status = 'active' and s.kind in ('mute','ban') and (s.expires_at is null or s.expires_at > now())), s.created_at,
    a.status, a.admin_note
  from chat_sanctions s
  left join lateral (select status, admin_note from chat_appeals where sanction_id = s.id order by created_at desc limit 1) a on true
  where s.user_id = auth.uid() order by s.created_at desc limit 50 $$;

create or replace function public.create_chat_appeal(p_sanction uuid, p_message text) returns uuid
language plpgsql security definer set search_path = public as $$
declare s chat_sanctions; aid uuid;
begin
  select * into s from chat_sanctions where id = p_sanction and user_id = auth.uid();
  if not found or s.kind = 'warning' then raise exception 'Bu yaptırıma itiraz edilemez.'; end if;
  if s.status <> 'active' or (s.expires_at is not null and s.expires_at <= now()) then raise exception 'Bu yaptırım artık etkin değil.'; end if;
  if exists (select 1 from chat_appeals where sanction_id = p_sanction and status = 'open') then raise exception 'İtirazın zaten inceleniyor.'; end if;
  if (select count(*) from chat_appeals where sanction_id = p_sanction) >= 2 then raise exception 'Bu yaptırım için itiraz hakkın doldu.'; end if;
  insert into chat_appeals (sanction_id, user_id, message) values (p_sanction, auth.uid(), btrim(p_message)) returning id into aid;
  return aid;
end $$;

create or replace function public.admin_chat_appeals(p_status text default 'open')
returns table (id uuid, sanction_id uuid, user_id uuid, username text, kind text, reason text, message text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_staff();
  return query select a.id, a.sanction_id, a.user_id, p.username, s.kind, s.reason, a.message, a.status, a.created_at
    from chat_appeals a join chat_sanctions s on s.id = a.sanction_id join profiles p on p.id = a.user_id
    where p_status = 'all' or a.status = p_status order by a.created_at desc limit 100;
end $$;

create or replace function public.admin_resolve_chat_appeal(p_id uuid, p_accept boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a chat_appeals;
begin
  perform public.require_staff();
  select * into a from chat_appeals where id = p_id for update;
  if not found or a.status <> 'open' then raise exception 'İtiraz bulunamadı veya sonuçlandı.'; end if;
  update chat_appeals set status = case when p_accept then 'accepted' else 'rejected' end, admin_note = left(p_note, 500), resolved_by = auth.uid(), resolved_at = now() where id = p_id;
  if p_accept then update chat_sanctions set status = 'lifted', lifted_at = now() where id = a.sanction_id and status = 'active'; end if;
  insert into notifications (user_id, actor_id, type, ref_id) values (a.user_id, auth.uid(), 'appeal_result', a.sanction_id);
  perform public.admin_log_action(case when p_accept then 'chat_appeal_accepted' else 'chat_appeal_rejected' end, 'user', a.user_id, p_note);
end $$;

-- Yönetim paneli şikâyet listesi: hedef kullanıcı + aynı kullanıcıya gelen farklı şikâyetçi sayısı
drop function public.admin_reports(text);
create function public.admin_reports(p_status text default 'open')
returns table (id uuid, target_type text, target_id uuid, reason text, status text, created_at timestamptz, reporter text, summary text, book_id uuid, owner_id uuid, owner_name text, same_target bigint, evidence text, subject_count bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_staff();
  return query
  select r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at, rp.username,
    case r.target_type when 'book' then b.title when 'chapter' then c.title when 'comment' then left(m.body, 200) when 'post' then left(po.body, 200) when 'quote' then left(q.body, 200)
      when 'chat_group' then cg.name when 'group_message' then left(coalesce(r.evidence, gm.body), 200) when 'dm_message' then left(r.evidence, 200) else u.username end,
    case r.target_type when 'book' then b.id when 'chapter' then c.book_id when 'comment' then m.book_id when 'post' then po.book_id when 'quote' then q.book_id else null end,
    coalesce(r.subject_user, case r.target_type when 'book' then b.author_id when 'chapter' then cb.author_id when 'comment' then m.user_id when 'post' then po.author_id when 'quote' then q.user_id else u.id end),
    op.username,
    (select count(*) from reports x where x.target_type = r.target_type and x.target_id = r.target_id),
    r.evidence,
    (select count(distinct x.reporter_id) from reports x where r.subject_user is not null and x.subject_user = r.subject_user and x.created_at > now() - interval '30 days')
  from reports r
  join profiles rp on rp.id = r.reporter_id
  left join books b on r.target_type = 'book' and b.id = r.target_id
  left join book_chapters c on r.target_type = 'chapter' and c.id = r.target_id
  left join books cb on cb.id = c.book_id
  left join comments m on r.target_type = 'comment' and m.id = r.target_id
  left join posts po on r.target_type = 'post' and po.id = r.target_id
  left join quotes q on r.target_type = 'quote' and q.id = r.target_id
  left join chat_groups cg on r.target_type = 'chat_group' and cg.id = r.target_id
  left join chat_group_messages gm on r.target_type = 'group_message' and gm.id = r.target_id
  left join profiles u on r.target_type in ('user','group_admin') and u.id = r.target_id
  left join profiles op on op.id = coalesce(r.subject_user, case r.target_type when 'book' then b.author_id when 'chapter' then cb.author_id when 'comment' then m.user_id when 'post' then po.author_id when 'quote' then q.user_id else u.id end)
  where p_status = 'all' or r.status = p_status
  order by r.created_at desc limit 100;
end $$;

revoke execute on function public.chat_restricted(uuid), public.notif_is_important(text,uuid,uuid), public.notif_type_on(uuid,text) from public, anon;
revoke execute on function public.admin_sanction(uuid,text,integer,text,uuid), public.admin_lift_sanction(uuid,text), public.admin_chat_sanctions(boolean), public.my_sanctions(),
  public.create_chat_appeal(uuid,text), public.admin_chat_appeals(text), public.admin_resolve_chat_appeal(uuid,boolean,text), public.admin_reports(text) from public, anon;
grant execute on function public.admin_sanction(uuid,text,integer,text,uuid), public.admin_lift_sanction(uuid,text), public.admin_chat_sanctions(boolean), public.my_sanctions(),
  public.create_chat_appeal(uuid,text), public.admin_chat_appeals(text), public.admin_resolve_chat_appeal(uuid,boolean,text), public.admin_reports(text) to authenticated;
