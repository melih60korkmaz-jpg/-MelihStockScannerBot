-- Sohbet Aşama 4: Topluluk odaları (kullanıcılar kendi kurar) + yöneticiyle iletişim hattı
alter table public.chat_groups
  add column is_room boolean not null default false,
  add column official boolean not null default false;
alter table public.chat_groups alter column owner_id drop not null;
create unique index chat_rooms_name_uq on public.chat_groups (lower(btrim(name))) where is_room;
create index chat_rooms_disc_idx on public.chat_groups (category, member_count desc) where is_room;

-- Uygulama yöneticileri, odalarda örtük yönetici sayılır
create or replace function public.chat_role(g uuid, u uuid default auth.uid()) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    case when exists (select 1 from chat_groups c where c.id = g and c.is_room)
          and exists (select 1 from profiles p where p.id = u and p.role in ('admin','moderator') and not p.suspended) then 'admin' end,
    (select role from chat_group_members where group_id = g and user_id = u)) $$;

-- Odalar keşif listesinden ayrı
create or replace function public.discover_chat_groups(p_q text default null, p_category text default null, p_limit integer default 30)
returns table (id uuid, name text, description text, category text, kind text, member_count integer, avatar_url text, joined boolean, requested boolean)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, g.description, g.category, g.kind, g.member_count, g.avatar_url,
         is_chat_member(g.id), exists (select 1 from chat_group_requests r where r.group_id = g.id and r.user_id = auth.uid())
  from chat_groups g
  where auth.uid() is not null and not g.is_room and g.kind in ('public','approval') and g.status = 'active'
    and not exists (select 1 from chat_group_bans b where b.group_id = g.id and b.user_id = auth.uid())
    and (p_category is null or g.category = p_category)
    and (p_q is null or g.name ilike '%' || replace(replace(p_q, '%', ''), '_', '') || '%')
  order by g.member_count desc, g.created_at desc limit least(coalesce(p_limit, 30), 100) $$;

create or replace function public.discover_rooms(p_q text default null, p_category text default null)
returns table (id uuid, name text, description text, category text, member_count integer, official boolean, joined boolean)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, g.description, g.category, g.member_count, g.official, is_chat_member(g.id)
  from chat_groups g
  where auth.uid() is not null and g.is_room and g.status = 'active'
    and not exists (select 1 from chat_group_bans b where b.group_id = g.id and b.user_id = auth.uid())
    and (p_category is null or g.category = p_category)
    and (p_q is null or g.name ilike '%' || replace(replace(p_q, '%', ''), '_', '') || '%')
  order by g.official desc, g.member_count desc, g.name limit 100 $$;

-- Kullanıcılar kendi odasını açar; onay beklemez (kötüye kullanım şikâyet + yönetici kapatma + destek hattıyla ele alınır)
create or replace function public.create_chat_room(p_name text, p_desc text, p_category text, p_rules text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); gid uuid;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  if exists (select 1 from profiles where id = me and suspended) then raise exception 'Hesabın askıda.'; end if;
  if (select created_at from profiles where id = me) > now() - interval '1 day' then raise exception 'Yeni hesaplar ilk gün oda kuramaz.'; end if;
  if (select count(*) from chat_groups where owner_id = me and is_room and status = 'active') >= 3 then raise exception 'En fazla 3 aktif oda kurabilirsin.'; end if;
  if (select count(*) from chat_groups where owner_id = me and is_room and created_at > now() - interval '1 day') >= 2 then raise exception 'Bugün çok fazla oda kurdun.'; end if;
  if exists (select 1 from chat_groups where is_room and lower(btrim(name)) = lower(btrim(p_name))) then raise exception 'Bu isimde bir oda zaten var.'; end if;
  insert into chat_groups (owner_id, name, description, category, rules, kind, is_room)
    values (me, btrim(p_name), coalesce(p_desc, ''), coalesce(nullif(btrim(p_category), ''), 'Genel Sohbet'), coalesce(p_rules, ''), 'public', true) returning id into gid;
  insert into chat_group_members (group_id, user_id, role) values (gid, me, 'owner');
  update chat_groups set member_count = 1 where id = gid;
  return gid;
end $$;

-- Odalar daha büyük olabilir (5000); gruplar 1000
create or replace function public.join_chat_group(p_id uuid) returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g chat_groups;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into g from chat_groups where id = p_id and status = 'active';
  if not found or g.kind = 'private' then raise exception 'Grup bulunamadı.'; end if;
  if exists (select 1 from chat_group_bans where group_id = p_id and user_id = me) then raise exception 'Bu gruba katılamazsın.'; end if;
  if exists (select 1 from profiles where id = me and suspended) then raise exception 'Hesabın askıda.'; end if;
  if is_chat_member(p_id) then return 'member'; end if;
  if g.member_count >= (case when g.is_room then 5000 else 1000 end) then raise exception 'Grup dolu.'; end if;
  if (select count(*) from chat_group_members where user_id = me) >= 100 then raise exception 'En fazla 100 gruba/odaya üye olabilirsin.'; end if;
  if g.kind = 'public' then perform _chat_add_member(p_id, me); return 'member'; end if;
  if exists (select 1 from chat_group_requests where group_id = p_id and user_id = me and status = 'declined') then raise exception 'Katılma isteğin reddedildi.'; end if;
  if (select count(*) from chat_group_requests where user_id = me and status = 'pending') >= 20 then raise exception 'Çok fazla bekleyen isteğin var.'; end if;
  insert into chat_group_requests (group_id, user_id) values (p_id, me) on conflict do nothing;
  return 'requested';
end $$;

-- Yönetici: uygunsuz odayı kapat / yeniden aç
create or replace function public.admin_set_room_status(p_id uuid, p_closed boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_staff();
  update chat_groups set status = case when p_closed then 'closed' else 'active' end where id = p_id and is_room and not official;
  if not found then raise exception 'Oda bulunamadı veya resmi oda kapatılamaz.'; end if;
  perform public.admin_log_action(case when p_closed then 'room_closed' else 'room_reopened' end, 'chat_group', p_id, p_note);
end $$;

-- 14 resmi oda
insert into public.chat_groups (owner_id, name, description, category, rules, kind, is_room, official, member_count)
select null, n, d, n, 'Saygılı ol, spoiler verirken uyar, kişisel bilgi paylaşma, reklam ve spam yapma. Kurallara uymayanlar odadan çıkarılabilir.', 'public', true, true, 0
from (values
 ('Genel Sohbet','Her konuda sohbet.'),('Kitap Severler','Okumayı sevenlerin odası.'),('Roman Dünyası','Romanlar üzerine sohbet.'),
 ('Aşk Romanları','Aşk temalı kitaplar.'),('Fantastik Dünya','Fantastik evrenler ve yaratıklar.'),('Bilim Kurgu','Gelecek, uzay ve teknoloji hikâyeleri.'),
 ('Polisiye ve Gizem','Cinayet, gizem, ipuçları.'),('Korku ve Gerilim','Karanlık ve gerilimli hikâyeler.'),('Şiir ve Edebiyat','Şiir, deneme ve edebiyat sohbeti.'),
 ('Kitap Önerileri','Ne okumalı? Önerini paylaş, öneri iste.'),('Yazarlar Kulübü','Yazarlar için yazım sohbeti.'),('Yeni Yazarlar','İlk adımını atan yazarların odası.'),
 ('Okuma Arkadaşları','Birlikte okuyacak arkadaş bul.'),('Gece Okurları','Gece okuyanlar için.')) v(n, d);

-- Yöneticiyle iletişim (destek)
create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null check (char_length(btrim(subject)) between 3 and 100),
  body text not null check (char_length(btrim(body)) between 5 and 1500),
  ref_type text check (ref_type in ('chat_group','user','message','other')),
  ref_id uuid,
  status text not null default 'open' check (status in ('open','answered','closed')),
  admin_reply text check (char_length(admin_reply) <= 1500),
  replied_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  replied_at timestamptz
);
create index support_user_idx on public.support_requests (user_id, created_at desc);
create index support_status_idx on public.support_requests (status, created_at);
alter table public.support_requests enable row level security;
create policy sup_own on public.support_requests for select using (user_id = auth.uid());
revoke all on public.support_requests from anon, authenticated;
grant select on public.support_requests to authenticated;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden','beta_invite','beta_note','appeal_result','support_reply'));

create or replace function public.create_support_request(p_subject text, p_body text, p_ref_type text default null, p_ref uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  if (select count(*) from support_requests where user_id = auth.uid() and created_at > now() - interval '1 day') >= 5 then raise exception 'Bugün çok fazla mesaj gönderdin; yanıtları bekle.'; end if;
  if (select count(*) from support_requests where user_id = auth.uid() and status = 'open') >= 3 then raise exception 'Yanıt bekleyen 3 mesajın var.'; end if;
  insert into support_requests (user_id, subject, body, ref_type, ref_id) values (auth.uid(), btrim(p_subject), btrim(p_body), p_ref_type, p_ref) returning id into nid;
  return nid;
end $$;

create or replace function public.admin_support(p_status text default 'open')
returns table (id uuid, user_id uuid, username text, subject text, body text, ref_type text, ref_id uuid, status text, admin_reply text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_staff();
  return query select s.id, s.user_id, p.username, s.subject, s.body, s.ref_type, s.ref_id, s.status, s.admin_reply, s.created_at
    from support_requests s join profiles p on p.id = s.user_id where p_status = 'all' or s.status = p_status order by s.created_at desc limit 100;
end $$;

create or replace function public.admin_reply_support(p_id uuid, p_reply text, p_close boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  perform public.require_staff();
  update support_requests set admin_reply = left(btrim(p_reply), 1500), replied_by = auth.uid(), replied_at = now(),
    status = case when p_close then 'closed' else 'answered' end where id = p_id returning user_id into u;
  if u is null then raise exception 'Mesaj bulunamadı.'; end if;
  insert into notifications (user_id, actor_id, type) values (u, auth.uid(), 'support_reply');
end $$;

revoke execute on function public.chat_role(uuid,uuid), public.discover_chat_groups(text,text,integer), public.discover_rooms(text,text), public.create_chat_room(text,text,text,text),
  public.join_chat_group(uuid), public.admin_set_room_status(uuid,boolean,text), public.create_support_request(text,text,text,uuid),
  public.admin_support(text), public.admin_reply_support(uuid,text,boolean) from public, anon;
grant execute on function public.chat_role(uuid,uuid), public.discover_chat_groups(text,text,integer), public.discover_rooms(text,text), public.create_chat_room(text,text,text,text),
  public.join_chat_group(uuid), public.admin_set_room_status(uuid,boolean,text), public.create_support_request(text,text,text,uuid),
  public.admin_support(text), public.admin_reply_support(uuid,text,boolean) to authenticated;
