-- Türkçe karakter duyarsız arama: "gumus ormanin sarkisi" → "Gümüş Ormanın Şarkısı".
create extension if not exists pg_trgm;
-- plpgsql bilerek: SQL işlevi satır içine açılır ve indeksle eşleşmez; plpgsql çağrısı indeks ifadesiyle birebir eşleşir.
create or replace function public.tr_fold(t text) returns text language plpgsql immutable parallel safe as $$
begin return translate(lower(replace(replace(coalesce(t, ''), 'İ', 'i'), 'I', 'i')), 'ığüşöçâîû', 'igusocaiu'); end $$;
grant execute on function public.tr_fold(text) to anon, authenticated;

create index if not exists books_title_fold_trgm on public.books using gin (public.tr_fold(title) gin_trgm_ops);
create index if not exists book_tags_tag_fold_trgm on public.book_tags using gin (public.tr_fold(tag) gin_trgm_ops);
create index if not exists profiles_username_fold_trgm on public.profiles using gin (public.tr_fold(username) gin_trgm_ops);
create index if not exists profiles_display_fold_trgm on public.profiles using gin (public.tr_fold(display_name) gin_trgm_ops);

create or replace function public.search_books(q text, p_limit int default 20, p_offset int default 0)
returns setof public.books language plpgsql stable
set search_path = public, extensions
set pg_trgm.similarity_threshold = 0.3
set pg_trgm.word_similarity_threshold = 0.4
set plan_cache_mode = force_custom_plan as $$
declare s text := public.tr_fold(left(trim(coalesce(q, '')), 60)); l text; lk text;
begin
  if s = '' then return; end if;
  l := replace(replace(s, '%', ''), '_', ''); lk := '%' || l || '%';
  return query
  with ids as (
    select b.id from books b where b.visibility = 'published' and public.tr_fold(b.title) ilike lk
    union
    select b.id from books b where b.visibility = 'published' and s <% public.tr_fold(b.title)
    union
    select g.book_id from book_tags g where public.tr_fold(g.tag) ilike lk
    union
    select g.book_id from book_tags g where public.tr_fold(g.tag) % s and similarity(public.tr_fold(g.tag), s) >= 0.5
    union
    select b.id from profiles p join books b on b.author_id = p.id
      where b.visibility = 'published' and (public.tr_fold(p.username) ilike lk or public.tr_fold(p.display_name) ilike lk)
    union
    select b.id from profiles p join books b on b.author_id = p.id
      where b.visibility = 'published' and public.tr_fold(p.username) % s and similarity(public.tr_fold(p.username), s) >= 0.4
  )
  select b.* from books b join (select b2.id from books b2 join ids on ids.id = b2.id order by b2.read_count desc limit 500) c on c.id = b.id
  where b.visibility = 'published'
  order by greatest(similarity(public.tr_fold(b.title), s), word_similarity(s, public.tr_fold(b.title))) desc, b.read_count desc
  limit least(p_limit, 50) offset greatest(p_offset, 0);
end $$;
grant execute on function public.search_books(text, int, int) to anon, authenticated;

create or replace function public.search_profiles(q text, p_limit int default 10)
returns table (id uuid, username text, display_name text, avatar_url text)
language sql stable set search_path = public, extensions as $$
  with t as (select public.tr_fold(left(trim(q), 40)) as s, replace(replace(public.tr_fold(left(trim(q), 40)), '%', ''), '_', '') as l)
  select p.id, p.username, p.display_name, p.avatar_url from profiles p, t
  where t.s <> '' and not p.suspended
    and (public.tr_fold(p.username) ilike '%' || t.l || '%' or public.tr_fold(p.display_name) ilike '%' || t.l || '%'
         or similarity(public.tr_fold(p.username), t.s) >= 0.4)
  order by greatest(similarity(public.tr_fold(p.username), t.s), similarity(public.tr_fold(p.display_name), t.s)) desc limit least(p_limit, 30);
$$;
grant execute on function public.search_profiles(text, int) to anon, authenticated;
