-- FAZ 1 performans: 30 000 kitaplık yük testinde arama 430 ms (sıralı tarama) idi; tablo büyüdükçe daha da kötüleşirdi.
-- Eşleşme ifadeleri indeks kullanabilen işleçlere (<%, %, ilike) taşındı; aynı sonuç kuralları korunur
-- (başlık benzerliği artık yalnızca kelime benzerliği >= 0.4 ile aranır; bütün-başlık benzerliği 0.3 kuralı indeksle uyumsuz olduğu için kaldırıldı). Sıralama sütunlarına kısmi indeksler eklendi.
create index if not exists books_read_count_pub on public.books (read_count desc) where visibility = 'published';
create index if not exists books_like_count_pub on public.books (like_count desc) where visibility = 'published';
create index if not exists book_tags_tag_trgm on public.book_tags using gin (tag gin_trgm_ops);
create index if not exists profiles_username_trgm on public.profiles using gin (username gin_trgm_ops);
create index if not exists profiles_display_trgm on public.profiles using gin (display_name gin_trgm_ops);

-- plpgsql: arama metni parametre olarak sabitlenir; planlayıcı trigram GIN indekslerini kullanabilir.
create or replace function public.search_books(q text, p_limit int default 20, p_offset int default 0)
returns setof public.books language plpgsql stable
set search_path = public, extensions
set pg_trgm.similarity_threshold = 0.3
set pg_trgm.word_similarity_threshold = 0.4
set plan_cache_mode = force_custom_plan as $$
declare s text := left(trim(coalesce(q, '')), 60); l text; lk text;
begin
  if s = '' then return; end if;
  l := replace(replace(s, '%', ''), '_', ''); lk := '%' || l || '%';
  return query
  with ids as (
    select b.id from books b where b.visibility = 'published' and b.title ilike lk
    union
    select b.id from books b where b.visibility = 'published' and s <% b.title
    union
    select g.book_id from book_tags g where g.tag ilike lk
    union
    select g.book_id from book_tags g where g.tag % s and similarity(g.tag, s) >= 0.5
    union
    select b.id from profiles p join books b on b.author_id = p.id
      where b.visibility = 'published' and (p.username ilike lk or p.display_name ilike lk)
    union
    select b.id from profiles p join books b on b.author_id = p.id
      where b.visibility = 'published' and p.username % s and similarity(p.username, s) >= 0.4
  )
  select b.* from books b join (select b2.id from books b2 join ids on ids.id = b2.id order by b2.read_count desc limit 500) c on c.id = b.id
  where b.visibility = 'published'
  order by greatest(similarity(b.title, s), word_similarity(s, b.title)) desc, b.read_count desc
  limit least(p_limit, 50) offset greatest(p_offset, 0);
end $$;
grant execute on function public.search_books(text, int, int) to anon, authenticated;
