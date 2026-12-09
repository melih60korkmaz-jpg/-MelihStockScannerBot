-- m41: odalar/gruplar yalnızca yönetici tarafından açılır (anahtarla geri açılabilir), yönetim ekranı RPC'leri, 7 kitap odası
create table public.app_flags (key text primary key, on_ boolean not null default false, updated_at timestamptz not null default now());
alter table public.app_flags enable row level security;
revoke all on public.app_flags from anon, authenticated;
insert into public.app_flags (key, on_) values ('user_chat_creation', false);

alter table public.chat_groups add column book_id uuid references public.books(id) on delete set null;
create index chat_groups_book_idx on public.chat_groups (book_id) where book_id is not null;

create or replace function public.chat_flags() returns table (user_creation boolean)
language sql stable security definer set search_path = public as $$
  select coalesce((select on_ from app_flags where key = 'user_chat_creation'), false) $$;

-- Kullanıcı kaynaklı oda/grup oluşturma anahtarı kapalıyken engellenir (yönetici RPC'leri sahipsiz resmi oda açar)
create or replace function public.chat_creation_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.owner_id is not null and not new.official
     and not coalesce((select on_ from app_flags where key = 'user_chat_creation'), false) then
    raise exception 'Oda ve grup kurma şimdilik yalnızca yönetici tarafından yapılıyor. Önerini “Yöneticiyle iletişime geç” ile iletebilirsin.'; end if;
  return new;
end $$;
create trigger chat_groups_creation_guard before insert on public.chat_groups for each row execute function public.chat_creation_guard();
revoke execute on function public.chat_creation_guard() from public, anon, authenticated;

create or replace function public.admin_set_chat_creation(p_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_staff();
  update app_flags set on_ = p_on, updated_at = now() where key = 'user_chat_creation';
  perform public.admin_log_action(case when p_on then 'chat_creation_on' else 'chat_creation_off' end, 'chat_group', null, null);
end $$;

create or replace function public.admin_rooms()
returns table (id uuid, name text, description text, category text, rules text, status text, official boolean, member_count integer, messages bigint, book_id uuid, owner_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_staff();
  return query select g.id, g.name, g.description, g.category, g.rules, g.status, g.official, g.member_count,
    (select count(*) from chat_group_messages m where m.group_id = g.id), g.book_id, p.username
  from chat_groups g left join profiles p on p.id = g.owner_id
  where g.is_room order by g.official desc, g.status, g.created_at limit 300;
end $$;

create or replace function public.admin_create_room(p_name text, p_desc text, p_category text, p_rules text, p_book uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  perform public.require_staff();
  if char_length(btrim(p_name)) < 3 then raise exception 'Ad en az 3 karakter olmalı.'; end if;
  if exists (select 1 from chat_groups where is_room and lower(btrim(name)) = lower(btrim(p_name))) then raise exception 'Bu isimde bir oda zaten var.'; end if;
  insert into chat_groups (owner_id, name, description, category, rules, kind, is_room, official, book_id)
    values (null, btrim(p_name), coalesce(p_desc, ''), coalesce(nullif(btrim(p_category), ''), 'Genel Sohbet'), coalesce(p_rules, ''), 'public', true, true, p_book) returning id into gid;
  perform public.admin_log_action('room_created', 'chat_group', gid, p_name);
  return gid;
end $$;

create or replace function public.admin_update_room(p_id uuid, p_name text, p_desc text, p_category text, p_rules text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_staff();
  update chat_groups set name = btrim(p_name), description = coalesce(p_desc, ''), category = coalesce(nullif(btrim(p_category), ''), category), rules = coalesce(p_rules, '')
   where id = p_id and is_room;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  perform public.admin_log_action('room_updated', 'chat_group', p_id, p_name);
end $$;

create or replace function public.admin_toggle_room(p_id uuid, p_closed boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_staff();
  update chat_groups set status = case when p_closed then 'closed' else 'active' end where id = p_id and is_room;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  perform public.admin_log_action(case when p_closed then 'room_closed' else 'room_reopened' end, 'chat_group', p_id, null);
end $$;

-- oda listesi: kitap bağlantısı da dönsün
drop function public.discover_rooms(text, text);
create function public.discover_rooms(p_q text default null, p_category text default null)
returns table (id uuid, name text, description text, category text, member_count integer, official boolean, joined boolean, book_id uuid)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, g.description, g.category, g.member_count, g.official, is_chat_member(g.id), g.book_id
  from chat_groups g
  where auth.uid() is not null and g.is_room and g.status = 'active'
    and not exists (select 1 from chat_group_bans b where b.group_id = g.id and b.user_id = auth.uid())
    and (p_category is null or g.category = p_category)
    and (p_q is null or g.name ilike '%' || replace(replace(p_q, '%', ''), '_', '') || '%')
  order by g.official desc, g.member_count desc, g.name limit 100 $$;

-- 7 kitap odası (yalnızca kitap adları; kitaplar uygulamada yayımlı olmak zorunda değil)
insert into public.chat_groups (owner_id, name, description, category, rules, kind, is_room, official)
select null, n, d, 'Kitap Odaları', 'Saygılı ol. Spoiler vermeden önce uyar. Reklam, spam ve kişisel bilgi paylaşımı yasak.', 'public', true, true
from (values
 ('Suç ve Ceza','Dostoyevski''nin romanı üzerine sohbet.'),
 ('Sefiller','Victor Hugo''nun romanı üzerine sohbet.'),
 ('Simyacı','Paulo Coelho''nun romanı üzerine sohbet.'),
 ('1984','George Orwell''ın romanı üzerine sohbet.'),
 ('Küçük Prens','Saint-Exupéry''nin kitabı üzerine sohbet.'),
 ('Yüzüklerin Efendisi','Tolkien''in serisi üzerine sohbet.'),
 ('Dune','Frank Herbert''in romanı üzerine sohbet.')) v(n, d);

revoke execute on function public.chat_flags(), public.admin_set_chat_creation(boolean), public.admin_rooms(), public.admin_create_room(text,text,text,text,uuid),
  public.admin_update_room(uuid,text,text,text,text), public.admin_toggle_room(uuid,boolean), public.discover_rooms(text,text) from public, anon;
grant execute on function public.chat_flags(), public.admin_set_chat_creation(boolean), public.admin_rooms(), public.admin_create_room(text,text,text,text,uuid),
  public.admin_update_room(uuid,text,text,text,text), public.admin_toggle_room(uuid,boolean), public.discover_rooms(text,text) to authenticated;
