-- Yaprak m69: yazar içgörüleri — yalnızca kitabın yazarı çağırabilir (aksi hâlde boş döner değil, hata verir).
-- Bölüm başına yorum/satır içi yorum sayısı ve "bırakanlar" (o bölümde kalıp 14+ gündür devam etmeyen, bitirmemiş okurlar).
create or replace function public.author_chapter_insights(p_book uuid)
returns table (chapter_id uuid, pos int, comments bigint, inline_comments bigint, stalled bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from books where id = p_book and author_id = auth.uid()) then raise exception 'Bu kitabın yazarı değilsin.' using errcode = '42501'; end if;
  return query
  select c.id, c.position,
    (select count(*) from comments m where m.chapter_id = c.id and m.parent_id is null),
    (select count(*) from comments m where m.chapter_id = c.id and m.parent_id is null and m.anchor is not null),
    (select count(*) from reading_progress rp where rp.chapter_id = c.id and not rp.completed and rp.updated_at < now() - interval '14 days')
  from book_chapters c where c.book_id = p_book and c.status = 'published' order by c.position;
end $$;
grant execute on function public.author_chapter_insights(uuid) to authenticated;
revoke execute on function public.author_chapter_insights(uuid) from anon, public;

-- En çok tepki alan (beğeni+yanıt) satır içi yorumların alıntıları: hangi cümle okuru etkiledi?
create or replace function public.author_top_passages(p_book uuid)
returns table (chapter_id uuid, quote text, likes int, replies bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from books where id = p_book and author_id = auth.uid()) then raise exception 'Bu kitabın yazarı değilsin.' using errcode = '42501'; end if;
  return query
  select m.chapter_id, left(m.anchor->>'q', 200), m.like_count, (select count(*) from comments r where r.parent_id = m.id)
  from comments m where m.book_id = p_book and m.anchor is not null and m.parent_id is null
  order by (m.like_count + (select count(*) from comments r where r.parent_id = m.id)) desc, m.created_at desc limit 5;
end $$;
grant execute on function public.author_top_passages(uuid) to authenticated;
revoke execute on function public.author_top_passages(uuid) from anon, public;
