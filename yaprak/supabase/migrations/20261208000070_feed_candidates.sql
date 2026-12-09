-- Yaprak m70: topluluk akışı performansı — sıralama yalnızca en yeni 1000 aday gönderi üzerinde yapılır (30k gönderide 1.6 sn → hızlı).
-- Geri alma: m51 tanımındaki community_feed yeniden çalıştırılır.
CREATE OR REPLACE FUNCTION public.community_feed(p_filter text DEFAULT 'all'::text, p_limit integer DEFAULT 20, p_before_rank double precision DEFAULT NULL::double precision)
 RETURNS TABLE(id uuid, created_at timestamp with time zone, rank double precision, author_id uuid, username text, avatar_url text, kind text, body text, edited_at timestamp with time zone, book_id uuid, book_title text, book_cover text, quote_id uuid, tagged_author_id uuid, tagged_username text, like_count integer, comment_count integer, liked boolean, saved boolean, followed boolean, media text[], pinned boolean, comments_off boolean, visibility text, place text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  return query
  select * from (
    select p.id, p.created_at,
           extract(epoch from p.created_at)::double precision + case when p.author_id = me or f.followee_id is not null then 172800 else 0 end as rank,
           p.author_id, u.username, u.avatar_url, p.kind, p.body, p.edited_at,
           p.book_id, b.title, b.cover_url, p.quote_id, p.tagged_author_id, t.username,
           p.like_count, p.comment_count,
           exists (select 1 from post_likes l where l.post_id = p.id and l.user_id = me),
           exists (select 1 from post_saves s where s.post_id = p.id and s.user_id = me),
           (f.followee_id is not null),
           coalesce((select array_agg(m.url order by m.position) from post_media m where m.post_id = p.id), '{}'::text[]), (p.pinned_at is not null), p.comments_off, p.visibility, p.place
    from (
      -- Aday kümesi: yalnızca en yeni 1000 uygun gönderi (created_at sırasıyla indeksten). rank = zaman + en çok 2 gün öne çıkarma olduğundan
      -- before-rank sınırı created_at < before ile kesin biçimde daraltılır; böylece sıralama tüm tabloyu taramaz.
      select * from posts c
      where c.status = 'published'
        and (p_before_rank is null or c.created_at < to_timestamp(p_before_rank))
        and (p_filter = 'all' or (p_filter = 'books' and c.kind in ('recommendation','discussion')) or (p_filter = 'quotes' and c.kind = 'quote')
             or (p_filter = 'authors' and c.kind in ('announcement','event'))
             or (p_filter = 'following' and (c.author_id = me or exists (select 1 from follows ff where ff.follower_id = me and ff.followee_id = c.author_id))))
      order by c.created_at desc limit 1000
    ) p
    join profiles u on u.id = p.author_id
    left join books b on b.id = p.book_id
    left join profiles t on t.id = p.tagged_author_id
    left join follows f on f.follower_id = me and f.followee_id = p.author_id
    where p.status = 'published' and (p.book_id is null or b.id is not null or p.author_id = me)
      and not exists (select 1 from muted_users mu where mu.muter_id = me and mu.muted_id = p.author_id)
      and (p_filter = 'all'
        or (p_filter = 'books' and p.kind in ('recommendation','discussion'))
        or (p_filter = 'quotes' and p.kind = 'quote')
        or (p_filter = 'authors' and p.kind in ('announcement','event'))
        or (p_filter = 'following' and (f.followee_id is not null or p.author_id = me)))
  ) x
  where p_before_rank is null or x.rank < p_before_rank
  order by x.rank desc
  limit least(greatest(coalesce(p_limit, 20), 1), 30);
end $function$

;
