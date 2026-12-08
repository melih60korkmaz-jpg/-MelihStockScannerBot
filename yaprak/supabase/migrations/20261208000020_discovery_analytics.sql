-- Yaprak 2.0 / m20: dengeli keşif sıralaması, yükselen yazarlar, okur önerileri, yazar kitap analitiği, profil alanları.

-- Dengeli sıralama: etkileşim (logaritmik) + puan, yeni kitaplara/yazarlara azalan bir tazelik desteği.
create or replace function public.balanced_books(p_limit int default 20, p_offset int default 0)
returns setof public.books language sql stable security definer set search_path = public as $$
  select b.* from books b
  where b.visibility = 'published' and b.chapter_count >= 1
    and (not b.mature or b.author_id = auth.uid() or public.is_adult(auth.uid()))
    and not public.is_blocked_pair(b.author_id, auth.uid())
  order by (ln(1 + b.read_count) + 2 * ln(1 + b.like_count) + coalesce(b.rating_avg, 0) * ln(1 + coalesce(b.rating_count, 0)))
           * (1 + 1.5 * exp(-extract(epoch from now() - coalesce(b.published_at, b.created_at)) / 86400.0 / 14.0)) desc,
           b.id
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
$$;
grant execute on function public.balanced_books(int, int) to anon, authenticated;

-- Yükselen yazarlar: son 14 günde okunma + yeni takipçi alan, henüz küçük (<500 takipçi) yazarlar
create or replace function public.rising_authors(p_limit int default 12)
returns table (id uuid, username text, display_name text, avatar_url text, book_count bigint, reads_14d bigint, new_followers_14d bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, p.avatar_url,
    (select count(*) from books b where b.author_id = p.id and b.visibility = 'published'),
    (select count(*) from chapter_reads r join books b on b.id = r.book_id where b.author_id = p.id and b.visibility = 'published' and r.first_read_at > now() - interval '14 days'),
    (select count(*) from follows f where f.followee_id = p.id and f.created_at > now() - interval '14 days')
  from profiles p
  where not p.suspended and not public.is_blocked_pair(p.id, auth.uid())
    and exists (select 1 from books b where b.author_id = p.id and b.visibility = 'published')
    and (select count(*) from follows f where f.followee_id = p.id) < 500
  order by 7 * 3 + 6 desc, p.id
  limit least(greatest(p_limit, 1), 30);
$$;
grant execute on function public.rising_authors(int) to anon, authenticated;

-- Okurların önerdikleri: son 30 günde "Favorilerim" rafına en çok eklenen kitaplar (gerçek raf kayıtları)
create or replace function public.reader_picks(p_limit int default 20)
returns setof public.books language sql stable security definer set search_path = public as $$
  select b.* from books b
  join (select sb.book_id, count(distinct s.user_id) c
          from shelf_books sb join reading_shelves s on s.id = sb.shelf_id and s.system_key = 'favorites'
         where sb.added_at > now() - interval '30 days' group by sb.book_id) f on f.book_id = b.id
  where b.visibility = 'published' and (not b.mature or b.author_id = auth.uid() or public.is_adult(auth.uid()))
    and not public.is_blocked_pair(b.author_id, auth.uid())
  order by f.c desc, b.like_count desc, b.id limit least(greatest(p_limit, 1), 50);
$$;
grant execute on function public.reader_picks(int) to anon, authenticated;

-- Yazar: kitap başına gerçek analitik (yalnızca kendi kitapları)
create or replace function public.author_book_stats()
returns table (id uuid, title text, visibility text, reads bigint, readers bigint, completed bigint, likes int, comments int, rating_avg numeric, reads_7d bigint, reads_30d bigint, writing_seconds bigint, words bigint)
language sql stable security definer set search_path = public as $$
  select b.id, b.title, b.visibility, b.read_count::bigint,
    (select count(distinct user_id) from chapter_reads r where r.book_id = b.id),
    (select count(*) from reading_progress p where p.book_id = b.id and p.completed),
    b.like_count, b.comment_count, b.rating_avg,
    (select count(*) from chapter_reads r where r.book_id = b.id and r.first_read_at > now() - interval '7 days'),
    (select count(*) from chapter_reads r where r.book_id = b.id and r.first_read_at > now() - interval '30 days'),
    coalesce((select sum(c.writing_seconds) from book_chapters c where c.book_id = b.id), 0)::bigint,
    coalesce((select sum(c.word_count) from book_chapters c where c.book_id = b.id), 0)::bigint
  from books b where b.author_id = auth.uid() and b.visibility <> 'removed' order by b.created_at desc;
$$;
revoke execute on function public.author_book_stats() from public, anon; grant execute on function public.author_book_stats() to authenticated;

-- Bölüm bazında okunma (kendi kitabın)
create or replace function public.author_chapter_stats(p_book uuid)
returns table (id uuid, pos int, title text, status text, reads int, likes int, words int)
language sql stable security definer set search_path = public as $$
  select c.id, c.position, c.title, c.status, c.read_count, c.like_count, c.word_count
  from book_chapters c join books b on b.id = c.book_id where c.book_id = p_book and b.author_id = auth.uid() order by c.position;
$$;
revoke execute on function public.author_chapter_stats(uuid) from public, anon; grant execute on function public.author_chapter_stats(uuid) to authenticated;

-- Profil: kapak, vurgu rengi ve toplam okunma (gerçek toplam)
drop function if exists public.get_profile(uuid);
create function public.get_profile(p_id uuid)
returns table (id uuid, username text, display_name text, bio text, avatar_url text, is_private boolean, followers bigint, following bigint, weekly_goal_minutes int, cover_url text, accent text, total_reads bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name,
    case when not p.is_private or p.id = auth.uid() or exists (select 1 from follows f where f.follower_id = auth.uid() and f.followee_id = p.id) then p.bio end,
    p.avatar_url, p.is_private,
    (select count(*) from follows where followee_id = p.id), (select count(*) from follows where follower_id = p.id),
    case when p.id = auth.uid() then p.weekly_goal_minutes end,
    p.cover_url, p.accent,
    (select coalesce(sum(b.read_count), 0) from books b where b.author_id = p.id and b.visibility = 'published')
  from profiles p where p.id = p_id;
$$;
grant execute on function public.get_profile(uuid) to anon, authenticated;
