-- Yaprak 2.0 / m27: Spoiler kontrollü yorumlar (okuma ilerlemesine göre) + yazar portfolyosu için seçili alıntılar.
alter table public.comments add column is_spoiler boolean not null default false;

-- Bölüm yorumları: okur ulaşmadığı bölümün yorumunu (ve spoiler işaretli yorumları) görmez; gövde sunucuda gizlenir.
-- SECURITY INVOKER: mevcut yorum okuma politikaları (engelleme dahil) aynen geçerli.
create or replace function public.book_chapter_comments(p_book uuid, p_all boolean default false)
returns table (id uuid, chapter_id uuid, pos int, chapter_title text, user_id uuid, username text, body text, is_spoiler boolean, created_at timestamptz, locked boolean)
language sql stable security invoker set search_path = public as $$
  with me as (
    select coalesce((select c.position from reading_progress rp join book_chapters c on c.id = rp.chapter_id where rp.user_id = auth.uid() and rp.book_id = p_book), 0) as reached,
           coalesce((select rp.completed from reading_progress rp where rp.user_id = auth.uid() and rp.book_id = p_book), false) as done,
           exists (select 1 from books b where b.id = p_book and b.author_id = auth.uid()) as is_author),
  x as (
    select cm.id, cm.chapter_id, ch.position as pos, ch.title as chapter_title, cm.user_id, p.username, cm.body, cm.is_spoiler, cm.created_at,
           (not (p_all or me.is_author or cm.user_id = auth.uid() or me.done) and (ch.position > me.reached or cm.is_spoiler)) as locked
    from comments cm join book_chapters ch on ch.id = cm.chapter_id join profiles p on p.id = cm.user_id cross join me
    where cm.book_id = p_book and cm.parent_id is null)
  select x.id, x.chapter_id, x.pos, x.chapter_title, x.user_id, x.username, case when x.locked then null else x.body end, x.is_spoiler, x.created_at, x.locked
  from x order by x.pos, x.created_at desc limit 300
$$;
grant execute on function public.book_chapter_comments(uuid, boolean) to authenticated;
revoke execute on function public.book_chapter_comments(uuid, boolean) from anon, public;

-- Portfolyo: yazarın profilinde göstereceği en çok 3 alıntı (kendi cümleleri)
alter table public.profiles add column featured_quotes text[] not null default '{}'
  check (cardinality(featured_quotes) <= 3 and char_length(array_to_string(featured_quotes, '')) <= 900);
grant select (featured_quotes) on public.profiles to anon, authenticated;
