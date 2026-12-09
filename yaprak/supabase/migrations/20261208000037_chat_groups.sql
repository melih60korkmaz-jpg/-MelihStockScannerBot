-- Sohbet Aşama 3: grup sohbetleri (herkese açık / onaylı / davetli)
create table public.chat_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 3 and 50),
  description text not null default '' check (char_length(description) <= 500),
  category text not null default 'Genel Sohbet' check (char_length(category) <= 40),
  rules text not null default '' check (char_length(rules) <= 1500),
  avatar_url text,
  kind text not null default 'public' check (kind in ('public','approval','private')),
  status text not null default 'active' check (status in ('active','closed')),
  member_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index chat_groups_owner_idx on public.chat_groups (owner_id, created_at);
create index chat_groups_disc_idx on public.chat_groups (kind, status, member_count desc);

create table public.chat_group_members (
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','moderator','member')),
  muted_until timestamptz,           -- yönetici susturması
  notif_muted boolean not null default false, -- kişisel sessize alma
  read_upto timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index chat_group_members_user_idx on public.chat_group_members (user_id);

create table public.chat_group_bans (
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index chat_group_bans_user_idx on public.chat_group_bans (user_id);

create table public.chat_group_requests ( -- onaylı grup katılma istekleri
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','declined')),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index chat_group_requests_user_idx on public.chat_group_requests (user_id);

create table public.chat_group_invites ( -- kullanıcıya doğrudan davet
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  invitee uuid not null references public.profiles(id) on delete cascade,
  inviter uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','declined')),
  created_at timestamptz not null default now(),
  primary key (group_id, invitee)
);
create index chat_group_invites_inviter_idx on public.chat_group_invites (inviter, created_at);

create table public.chat_group_links ( -- süreli / tek kullanımlık davet bağlantısı
  code text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 18),
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  max_uses integer not null default 1 check (max_uses between 1 and 100),
  uses integer not null default 0,
  created_at timestamptz not null default now()
);
create index chat_group_links_group_idx on public.chat_group_links (group_id);
create index chat_group_links_user_idx on public.chat_group_links (created_by);

create table public.chat_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(btrim(body)) <= 2000),
  kind text not null default 'text' check (kind in ('text','image','book','quote','post','announcement')),
  reply_to uuid references public.chat_group_messages(id) on delete set null,
  ref_id uuid, image_path text,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  check (kind not in ('text','announcement') or char_length(btrim(body)) >= 1),
  check ((kind in ('book','quote','post') and ref_id is not null) or kind not in ('book','quote','post')),
  check ((kind = 'image') = (image_path is not null))
);
create index cgm_group_idx on public.chat_group_messages (group_id, created_at desc);
create index cgm_sender_idx on public.chat_group_messages (sender_id, created_at);
create index cgm_reply_idx on public.chat_group_messages (reply_to) where reply_to is not null;

create or replace function public.is_chat_member(g uuid, u uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from chat_group_members where group_id = g and user_id = u) $$;
create or replace function public.chat_role(g uuid, u uuid default auth.uid()) returns text
language sql stable security definer set search_path = public as $$
  select role from chat_group_members where group_id = g and user_id = u $$;

alter table public.chat_groups enable row level security;
alter table public.chat_group_members enable row level security;
alter table public.chat_group_bans enable row level security;
alter table public.chat_group_requests enable row level security;
alter table public.chat_group_invites enable row level security;
alter table public.chat_group_links enable row level security;
alter table public.chat_group_messages enable row level security;
-- yalnızca üyeler grubu / üyeleri / mesajları okur; keşif RPC ile
create policy cg_read on public.chat_groups for select using (public.is_chat_member(id));
create policy cgm_read on public.chat_group_members for select using (public.is_chat_member(group_id));
create policy cgmsg_read on public.chat_group_messages for select using (public.is_chat_member(group_id));
create policy cgi_read on public.chat_group_invites for select using (invitee = auth.uid());
create policy cgr_read on public.chat_group_requests for select using (user_id = auth.uid());
revoke all on public.chat_groups, public.chat_group_members, public.chat_group_bans, public.chat_group_requests,
  public.chat_group_invites, public.chat_group_links, public.chat_group_messages from anon, authenticated;
grant select on public.chat_groups, public.chat_group_members, public.chat_group_messages, public.chat_group_invites, public.chat_group_requests to authenticated;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.chat_group_messages; exception when duplicate_object then null; end;
  end if;
end $$;

-- grup görselleri: üyeler de görebilir
create or replace function public.chat_can_see_image(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from messages m where m.image_path = p_name and auth.uid() in (m.sender_id, m.recipient_id)
                   and not is_blocked_pair(m.sender_id, m.recipient_id))
      or exists (select 1 from chat_group_messages g where g.image_path = p_name and is_chat_member(g.group_id)); $$;

-- şikâyet türleri ve delil kopyası
alter table public.reports drop constraint reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in
  ('book','chapter','comment','user','post','quote','chat_group','group_message','dm_message','group_admin'));
alter table public.reports add column evidence text check (char_length(evidence) <= 1000);

-- ---- RPC'ler ----
create or replace function public.create_chat_group(p_name text, p_desc text, p_category text, p_rules text, p_kind text, p_avatar text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); gid uuid;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  if exists (select 1 from profiles where id = me and suspended) then raise exception 'Hesabın askıda.'; end if;
  if (select created_at from profiles where id = me) > now() - interval '1 day' then raise exception 'Yeni hesaplar ilk gün grup kuramaz.'; end if;
  if (select count(*) from chat_groups where owner_id = me and status = 'active') >= 5 then raise exception 'En fazla 5 aktif grup kurabilirsin.'; end if;
  if (select count(*) from chat_groups where owner_id = me and created_at > now() - interval '1 day') >= 3 then raise exception 'Bugün çok fazla grup kurdun.'; end if;
  insert into chat_groups (owner_id, name, description, category, rules, kind, avatar_url)
    values (me, btrim(p_name), coalesce(p_desc, ''), coalesce(nullif(btrim(p_category), ''), 'Genel Sohbet'), coalesce(p_rules, ''), p_kind, p_avatar) returning id into gid;
  insert into chat_group_members (group_id, user_id, role) values (gid, me, 'owner');
  update chat_groups set member_count = 1 where id = gid;
  return gid;
end $$;

create or replace function public.update_chat_group(p_id uuid, p_name text, p_desc text, p_category text, p_rules text, p_kind text, p_avatar text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(chat_role(p_id), '') not in ('owner','admin') then raise exception 'Bu işlem için yetkin yok.'; end if;
  update chat_groups set name = btrim(p_name), description = coalesce(p_desc, ''), category = coalesce(nullif(btrim(p_category), ''), category),
    rules = coalesce(p_rules, ''), kind = case when chat_role(p_id) = 'owner' then p_kind else kind end, avatar_url = coalesce(p_avatar, avatar_url)
   where id = p_id and status = 'active';
end $$;

create or replace function public.close_chat_group(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(chat_role(p_id), '') <> 'owner' then raise exception 'Yalnızca kurucu grubu kapatabilir.'; end if;
  update chat_groups set status = 'closed' where id = p_id;
end $$;

create or replace function public._chat_add_member(g uuid, u uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into chat_group_members (group_id, user_id) values (g, u) on conflict do nothing;
  if found then update chat_groups set member_count = member_count + 1 where id = g; end if;
  delete from chat_group_requests where group_id = g and user_id = u;
  delete from chat_group_invites where group_id = g and invitee = u;
end $$;
revoke execute on function public._chat_add_member(uuid, uuid) from public, anon, authenticated;

create or replace function public.discover_chat_groups(p_q text default null, p_category text default null, p_limit integer default 30)
returns table (id uuid, name text, description text, category text, kind text, member_count integer, avatar_url text, joined boolean, requested boolean)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, g.description, g.category, g.kind, g.member_count, g.avatar_url,
         is_chat_member(g.id), exists (select 1 from chat_group_requests r where r.group_id = g.id and r.user_id = auth.uid())
  from chat_groups g
  where auth.uid() is not null and g.kind in ('public','approval') and g.status = 'active'
    and not exists (select 1 from chat_group_bans b where b.group_id = g.id and b.user_id = auth.uid())
    and (p_category is null or g.category = p_category)
    and (p_q is null or g.name ilike '%' || replace(replace(p_q, '%', ''), '_', '') || '%')
  order by g.member_count desc, g.created_at desc limit least(coalesce(p_limit, 30), 100) $$;

create or replace function public.join_chat_group(p_id uuid) returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g chat_groups;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into g from chat_groups where id = p_id and status = 'active';
  if not found or g.kind = 'private' then raise exception 'Grup bulunamadı.'; end if;
  if exists (select 1 from chat_group_bans where group_id = p_id and user_id = me) then raise exception 'Bu gruba katılamazsın.'; end if;
  if exists (select 1 from profiles where id = me and suspended) then raise exception 'Hesabın askıda.'; end if;
  if is_chat_member(p_id) then return 'member'; end if;
  if g.member_count >= 1000 then raise exception 'Grup dolu.'; end if;
  if (select count(*) from chat_group_members where user_id = me) >= 100 then raise exception 'En fazla 100 gruba üye olabilirsin.'; end if;
  if g.kind = 'public' then perform _chat_add_member(p_id, me); return 'member'; end if;
  if exists (select 1 from chat_group_requests where group_id = p_id and user_id = me and status = 'declined') then raise exception 'Katılma isteğin reddedildi.'; end if;
  if (select count(*) from chat_group_requests where user_id = me and status = 'pending') >= 20 then raise exception 'Çok fazla bekleyen isteğin var.'; end if;
  insert into chat_group_requests (group_id, user_id) values (p_id, me) on conflict do nothing;
  return 'requested';
end $$;

create or replace function public.group_requests(p_id uuid)
returns table (user_id uuid, username text, display_name text, avatar_url text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.user_id, p.username, p.display_name, p.avatar_url, r.created_at
  from chat_group_requests r join profiles p on p.id = r.user_id
  where r.group_id = p_id and r.status = 'pending' and chat_role(p_id) in ('owner','admin','moderator') order by r.created_at $$;

create or replace function public.respond_join_request(p_id uuid, p_user uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(chat_role(p_id), '') not in ('owner','admin','moderator') then raise exception 'Bu işlem için yetkin yok.'; end if;
  if not exists (select 1 from chat_group_requests where group_id = p_id and user_id = p_user and status = 'pending') then raise exception 'İstek bulunamadı.'; end if;
  if p_accept then perform _chat_add_member(p_id, p_user);
  else update chat_group_requests set status = 'declined' where group_id = p_id and user_id = p_user; end if;
end $$;

create or replace function public.create_group_link(p_id uuid, p_hours integer default 24, p_uses integer default 1) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if coalesce(chat_role(p_id), '') not in ('owner','admin') then raise exception 'Bu işlem için yetkin yok.'; end if;
  if (select count(*) from chat_group_links where created_by = auth.uid() and created_at > now() - interval '1 day') >= 20 then raise exception 'Bugün çok fazla bağlantı ürettin.'; end if;
  insert into chat_group_links (group_id, created_by, expires_at, max_uses)
    values (p_id, auth.uid(), now() + make_interval(hours => least(greatest(p_hours, 1), 24 * 30)), least(greatest(p_uses, 1), 100)) returning code into c;
  return c;
end $$;

create or replace function public.join_by_link(p_code text) returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); l chat_group_links;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into l from chat_group_links where code = p_code for update;
  if not found or l.expires_at < now() or l.uses >= l.max_uses then raise exception 'Bağlantı geçersiz veya süresi dolmuş.'; end if;
  if not exists (select 1 from chat_groups where id = l.group_id and status = 'active') then raise exception 'Grup kapalı.'; end if;
  if exists (select 1 from chat_group_bans where group_id = l.group_id and user_id = me) then raise exception 'Bu gruba katılamazsın.'; end if;
  if is_chat_member(l.group_id) then return l.group_id; end if;
  if (select member_count from chat_groups where id = l.group_id) >= 1000 then raise exception 'Grup dolu.'; end if;
  perform _chat_add_member(l.group_id, me);
  update chat_group_links set uses = uses + 1 where code = p_code;
  return l.group_id;
end $$;

create or replace function public.invite_to_chat_group(p_id uuid, p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pol text; ex chat_group_invites;
begin
  if chat_role(p_id) is null then raise exception 'Üye değilsin.'; end if;
  if chat_role(p_id) = 'member' and (select kind from chat_groups where id = p_id) <> 'public' then raise exception 'Bu grupta yalnızca yöneticiler davet edebilir.'; end if;
  if not exists (select 1 from chat_groups where id = p_id and status = 'active') then raise exception 'Grup kapalı.'; end if;
  if p_user = me or is_chat_member(p_id, p_user) then raise exception 'Kullanıcı zaten grupta.'; end if;
  if is_blocked_pair(me, p_user) or exists (select 1 from chat_group_bans where group_id = p_id and user_id = p_user) then raise exception 'Bu kullanıcıyı davet edemezsin.'; end if;
  select who_can_invite into pol from chat_prefs where user_id = p_user; pol := coalesce(pol, 'everyone');
  if pol = 'nobody' or (pol = 'friends' and not are_friends(me, p_user)) then raise exception 'Bu kullanıcı grup davetlerini kabul etmiyor.'; end if;
  if (select count(*) from chat_group_invites where inviter = me and created_at > now() - interval '1 day') >= (case when (select created_at from profiles where id = me) > now() - interval '1 day' then 5 else 30 end) then
    raise exception 'Bugün çok fazla davet gönderdin.'; end if;
  select * into ex from chat_group_invites where group_id = p_id and invitee = p_user;
  if found then raise exception '%', case when ex.status = 'declined' then 'Davet reddedildi; tekrar gönderilemez.' else 'Davet zaten gönderildi.' end; end if;
  insert into chat_group_invites (group_id, invitee, inviter) values (p_id, p_user, me);
end $$;

create or replace function public.my_group_invites()
returns table (group_id uuid, name text, member_count integer, inviter_name text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select i.group_id, g.name, g.member_count, p.username, i.created_at
  from chat_group_invites i join chat_groups g on g.id = i.group_id and g.status = 'active' join profiles p on p.id = i.inviter
  where i.invitee = auth.uid() and i.status = 'pending' and not is_blocked_pair(auth.uid(), i.inviter) order by i.created_at desc $$;

create or replace function public.respond_group_invite(p_id uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from chat_group_invites where group_id = p_id and invitee = auth.uid() and status = 'pending') then raise exception 'Davet bulunamadı.'; end if;
  if p_accept then
    if exists (select 1 from chat_group_bans where group_id = p_id and user_id = auth.uid()) then raise exception 'Bu gruba katılamazsın.'; end if;
    perform _chat_add_member(p_id, auth.uid());
  else update chat_group_invites set status = 'declined' where group_id = p_id and invitee = auth.uid(); end if;
end $$;

create or replace function public.leave_chat_group(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare r text := chat_role(p_id); nxt uuid;
begin
  if r is null then return; end if;
  if r = 'owner' then
    select user_id into nxt from chat_group_members where group_id = p_id and user_id <> auth.uid()
      order by (role = 'admin') desc, (role = 'moderator') desc, joined_at limit 1;
    if nxt is null then update chat_groups set status = 'closed' where id = p_id;
    else update chat_group_members set role = 'owner' where group_id = p_id and user_id = nxt; update chat_groups set owner_id = nxt where id = p_id; end if;
  end if;
  delete from chat_group_members where group_id = p_id and user_id = auth.uid();
  update chat_groups set member_count = greatest(member_count - 1, 0) where id = p_id;
end $$;

create or replace function public.remove_chat_member(p_id uuid, p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare me text := coalesce(chat_role(p_id), ''); tr text := chat_role(p_id, p_user);
begin
  if me not in ('owner','admin','moderator') or tr is null or tr = 'owner' or p_user = auth.uid() then raise exception 'Bu işlem yapılamaz.'; end if;
  if me = 'moderator' and tr <> 'member' then raise exception 'Moderatörler yalnızca üyeleri çıkarabilir.'; end if;
  if me = 'admin' and tr = 'admin' then raise exception 'Yöneticiyi yalnızca kurucu çıkarabilir.'; end if;
  delete from chat_group_members where group_id = p_id and user_id = p_user;
  update chat_groups set member_count = greatest(member_count - 1, 0) where id = p_id;
  insert into chat_group_bans (group_id, user_id) values (p_id, p_user) on conflict do nothing;
end $$;

create or replace function public.set_chat_member_role(p_id uuid, p_user uuid, p_role text) returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(chat_role(p_id), '') <> 'owner' or p_role not in ('admin','moderator','member') or p_user = auth.uid() then raise exception 'Bu işlem yapılamaz.'; end if;
  update chat_group_members set role = p_role where group_id = p_id and user_id = p_user;
end $$;

create or replace function public.mute_chat_member(p_id uuid, p_user uuid, p_minutes integer) returns void language plpgsql security definer set search_path = public as $$
declare me text := coalesce(chat_role(p_id), ''); tr text := chat_role(p_id, p_user);
begin
  if me not in ('owner','admin','moderator') or tr is null or tr in ('owner','admin') and me <> 'owner' or tr = 'owner' or (me = 'moderator' and tr <> 'member') then raise exception 'Bu işlem yapılamaz.'; end if;
  update chat_group_members set muted_until = case when p_minutes <= 0 then null else now() + make_interval(mins => least(p_minutes, 60 * 24 * 30)) end
   where group_id = p_id and user_id = p_user;
end $$;

create or replace function public.chat_group_members_list(p_id uuid)
returns table (user_id uuid, username text, display_name text, avatar_url text, role text, muted_until timestamptz)
language sql stable security definer set search_path = public as $$
  select m.user_id, p.username, p.display_name, p.avatar_url, m.role, m.muted_until
  from chat_group_members m join profiles p on p.id = m.user_id
  where m.group_id = p_id and is_chat_member(p_id)
  order by (m.role = 'owner') desc, (m.role = 'admin') desc, (m.role = 'moderator') desc, m.joined_at limit 500 $$;

create or replace function public.send_group_message(p_id uuid, p_body text, p_kind text default 'text', p_reply_to uuid default null, p_ref uuid default null, p_image text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m chat_group_members; v text := btrim(coalesce(p_body, '')); nid uuid;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into m from chat_group_members where group_id = p_id and user_id = me;
  if not found then raise exception 'Bu grubun üyesi değilsin.'; end if;
  if not exists (select 1 from chat_groups where id = p_id and status = 'active') then raise exception 'Grup kapalı.'; end if;
  if exists (select 1 from profiles where id = me and suspended) then raise exception 'Hesabın askıda.'; end if;
  if m.muted_until is not null and m.muted_until > now() then raise exception 'Bu grupta geçici olarak susturuldun.'; end if;
  if p_kind not in ('text','image','book','quote','post','announcement') then raise exception 'Geçersiz mesaj türü.'; end if;
  if p_kind = 'announcement' and m.role not in ('owner','admin') then raise exception 'Duyuruyu yalnızca yöneticiler yapabilir.'; end if;
  if p_kind in ('text','announcement') and v = '' then raise exception 'Mesaj boş olamaz.'; end if;
  if p_kind in ('book','quote','post') and p_ref is null then raise exception 'Paylaşılacak içerik eksik.'; end if;
  if p_kind = 'image' and (p_image is null or split_part(p_image, '/', 1) <> me::text) then raise exception 'Geçersiz görsel.'; end if;
  if p_kind <> 'image' then p_image := null; end if;
  if (select count(*) from chat_group_messages where sender_id = me and created_at > now() - interval '1 minute') >= 12 then raise exception 'Çok hızlı mesaj gönderiyorsun, biraz bekle.'; end if;
  if p_kind = 'text' and exists (select 1 from chat_group_messages where sender_id = me and group_id = p_id and body = v and created_at > now() - interval '2 minutes') then raise exception 'Aynı mesajı tekrar gönderemezsin.'; end if;
  if v ~* '(https?://|www\.)' and (select created_at from profiles where id = me) > now() - interval '1 day' and m.role = 'member' then raise exception 'Yeni hesaplar bağlantı paylaşamaz.'; end if;
  if (select count(*) from chat_group_messages where sender_id = me and created_at > now() - interval '1 hour' and body ~* '(https?://|www\.)') >= 5 and v ~* '(https?://|www\.)' then raise exception 'Çok fazla bağlantı paylaştın.'; end if;
  if p_reply_to is not null and not exists (select 1 from chat_group_messages where id = p_reply_to and group_id = p_id) then raise exception 'Yanıtlanan mesaj bulunamadı.'; end if;
  insert into chat_group_messages (group_id, sender_id, body, kind, reply_to, ref_id, image_path) values (p_id, me, v, p_kind, p_reply_to, p_ref, p_image) returning id into nid;
  return nid;
end $$;

create or replace function public.delete_group_message(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare g uuid; s uuid; sr text;
begin
  select group_id, sender_id into g, s from chat_group_messages where id = p_id;
  if g is null then return; end if;
  sr := chat_role(g, s);
  if s = auth.uid() or (chat_role(g) in ('owner','admin') and coalesce(sr, 'member') <> 'owner') or (chat_role(g) = 'moderator' and coalesce(sr, 'member') = 'member') then
    delete from chat_group_messages where id = p_id;
  else raise exception 'Bu mesajı silemezsin.'; end if;
end $$;

create or replace function public.pin_group_message(p_id uuid, p_pinned boolean) returns void language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  select group_id into g from chat_group_messages where id = p_id;
  if g is null or coalesce(chat_role(g), '') not in ('owner','admin','moderator') then raise exception 'Bu işlem için yetkin yok.'; end if;
  if p_pinned and (select count(*) from chat_group_messages where group_id = g and pinned) >= 3 then raise exception 'En fazla 3 mesaj sabitlenebilir.'; end if;
  update chat_group_messages set pinned = p_pinned where id = p_id;
end $$;

create or replace function public.set_chat_group_state(p_id uuid, p_muted boolean default null, p_read boolean default false) returns void language plpgsql security definer set search_path = public as $$
begin
  update chat_group_members set notif_muted = coalesce(p_muted, notif_muted), read_upto = case when p_read then now() else read_upto end
   where group_id = p_id and user_id = auth.uid();
end $$;

create or replace function public.my_chat_groups()
returns table (id uuid, name text, avatar_url text, kind text, role text, status text, member_count integer, notif_muted boolean, last_body text, last_kind text, last_at timestamptz, unread bigint)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, g.avatar_url, g.kind, m.role, g.status, g.member_count, m.notif_muted, lm.body, lm.kind, lm.created_at,
         (select count(*) from chat_group_messages x where x.group_id = g.id and x.created_at > m.read_upto and x.sender_id <> auth.uid())
  from chat_group_members m join chat_groups g on g.id = m.group_id
  left join lateral (select body, kind, created_at from chat_group_messages where group_id = g.id order by created_at desc limit 1) lm on true
  where m.user_id = auth.uid() order by coalesce(lm.created_at, g.created_at) desc $$;

revoke execute on function public.is_chat_member(uuid,uuid), public.chat_role(uuid,uuid), public.create_chat_group(text,text,text,text,text,text),
  public.update_chat_group(uuid,text,text,text,text,text,text), public.close_chat_group(uuid), public.discover_chat_groups(text,text,integer),
  public.join_chat_group(uuid), public.group_requests(uuid), public.respond_join_request(uuid,uuid,boolean), public.create_group_link(uuid,integer,integer),
  public.join_by_link(text), public.invite_to_chat_group(uuid,uuid), public.my_group_invites(), public.respond_group_invite(uuid,boolean),
  public.leave_chat_group(uuid), public.remove_chat_member(uuid,uuid), public.set_chat_member_role(uuid,uuid,text), public.mute_chat_member(uuid,uuid,integer),
  public.chat_group_members_list(uuid), public.send_group_message(uuid,text,text,uuid,uuid,text), public.delete_group_message(uuid),
  public.pin_group_message(uuid,boolean), public.set_chat_group_state(uuid,boolean,boolean), public.my_chat_groups() from public, anon;
grant execute on function public.is_chat_member(uuid,uuid), public.chat_role(uuid,uuid), public.create_chat_group(text,text,text,text,text,text),
  public.update_chat_group(uuid,text,text,text,text,text,text), public.close_chat_group(uuid), public.discover_chat_groups(text,text,integer),
  public.join_chat_group(uuid), public.group_requests(uuid), public.respond_join_request(uuid,uuid,boolean), public.create_group_link(uuid,integer,integer),
  public.join_by_link(text), public.invite_to_chat_group(uuid,uuid), public.my_group_invites(), public.respond_group_invite(uuid,boolean),
  public.leave_chat_group(uuid), public.remove_chat_member(uuid,uuid), public.set_chat_member_role(uuid,uuid,text), public.mute_chat_member(uuid,uuid,integer),
  public.chat_group_members_list(uuid), public.send_group_message(uuid,text,text,uuid,uuid,text), public.delete_group_message(uuid),
  public.pin_group_message(uuid,boolean), public.set_chat_group_state(uuid,boolean,boolean), public.my_chat_groups() to authenticated;
