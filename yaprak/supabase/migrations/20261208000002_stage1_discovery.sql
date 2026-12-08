-- Aşama 1b: gizlilik düzeltmesi + keşif altyapısı

-- 1) Doğum tarihi herkese açık olmamalı (sütun düzeyinde yetki)
revoke select on public.profiles from anon, authenticated;
grant select (id, username, display_name, bio, avatar_url, role, suspended, created_at) on public.profiles to anon, authenticated;

-- 2) Editörün seçtikleri (yazma yalnızca moderatör/yönetici)
create table public.editor_picks (
  book_id uuid primary key references public.books(id) on delete cascade,
  position int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.editor_picks enable row level security;
create policy ep_read on public.editor_picks for select using (true);
create policy ep_write on public.editor_picks for all using (public.is_staff()) with check (public.is_staff());
grant select on public.editor_picks to anon;
grant select, insert, update, delete on public.editor_picks to authenticated;

-- 3) Trend: son N günde en çok (tekil) okunan yayımlı kitaplar
create or replace function public.trending_books(p_days int default 7, p_limit int default 20)
returns setof public.books language sql stable security definer set search_path = public as $$
  select b.* from books b
  join (select book_id, count(*) c from chapter_reads where first_read_at > now() - make_interval(days => greatest(p_days,1)) group by book_id) r on r.book_id = b.id
  where b.visibility = 'published'
  order by r.c desc, b.like_count desc limit least(p_limit, 50);
$$;

-- 4) Yazım hatasına toleranslı arama (başlık benzerliği, etiket, yazar)
create or replace function public.search_books(q text, p_limit int default 20, p_offset int default 0)
returns setof public.books language sql stable set search_path = public, extensions as $$
  with t as (select left(trim(q), 60) as s, replace(replace(left(trim(q), 60), '%', ''), '_', '') as l)
  select b.* from books b, t
  where t.s <> '' and b.visibility = 'published' and (
    b.title ilike '%' || t.l || '%' or word_similarity(t.s, b.title) >= 0.4 or similarity(b.title, t.s) >= 0.3
    or exists (select 1 from book_tags g where g.book_id = b.id and (g.tag ilike '%' || t.l || '%' or similarity(g.tag, t.s) >= 0.5))
    or exists (select 1 from profiles p where p.id = b.author_id and (p.username ilike '%' || t.l || '%' or p.display_name ilike '%' || t.l || '%' or similarity(p.username, t.s) >= 0.4)))
  order by greatest(similarity(b.title, t.s), word_similarity(t.s, b.title)) desc, b.read_count desc
  limit least(p_limit, 50) offset greatest(p_offset, 0);
$$;

create or replace function public.search_profiles(q text, p_limit int default 10)
returns table (id uuid, username text, display_name text, avatar_url text)
language sql stable set search_path = public, extensions as $$
  with t as (select left(trim(q), 40) as s, replace(replace(left(trim(q), 40), '%', ''), '_', '') as l)
  select p.id, p.username, p.display_name, p.avatar_url from profiles p, t
  where t.s <> '' and not p.suspended and (p.username ilike '%' || t.l || '%' or p.display_name ilike '%' || t.l || '%' or similarity(p.username, t.s) >= 0.4)
  order by similarity(p.username, t.s) desc limit least(p_limit, 30);
$$;

-- 5) Popüler etiketler ve yeni yazarlar
create or replace function public.popular_tags(p_limit int default 12)
returns table (tag text, uses bigint) language sql stable security definer set search_path = public as $$
  select g.tag, count(*) from book_tags g join books b on b.id = g.book_id where b.visibility = 'published'
  group by g.tag order by count(*) desc, g.tag limit least(p_limit, 30);
$$;
create or replace function public.new_authors(p_limit int default 12)
returns table (id uuid, username text, display_name text, avatar_url text, book_count bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, p.avatar_url, count(b.id) from profiles p
  join books b on b.author_id = p.id and b.visibility = 'published'
  where not p.suspended group by p.id order by min(b.published_at) desc limit least(p_limit, 30);
$$;

grant execute on function public.trending_books(int, int), public.search_books(text, int, int), public.search_profiles(text, int),
  public.popular_tags(int), public.new_authors(int) to anon, authenticated;
