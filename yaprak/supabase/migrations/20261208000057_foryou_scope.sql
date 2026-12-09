-- Keşfet: "Sana özel" kapsamı — kural tabanlı (beğendiğin/kaydettiğin etiketler ve beğendiğin yazarlar öne çıkar). Yapay zekâ değildir.
create or replace function public.posts_list(p_scope text, p_arg text default null, p_limit int default 20, p_before double precision default null)
returns table (id uuid, created_at timestamptz, rank double precision, author_id uuid, username text, avatar_url text, kind text, body text, edited_at timestamptz,
  book_id uuid, book_title text, book_cover text, quote_id uuid, tagged_author_id uuid, tagged_username text, like_count int, comment_count int,
  liked boolean, saved boolean, followed boolean, media text[], pinned boolean, comments_off boolean, visibility text, place text)
language plpgsql stable set search_path = public as $$
#variable_conflict use_column
declare me uuid := auth.uid(); q text := lower(btrim(coalesce(p_arg, '')));
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  if p_scope not in ('tag','search','popular','new','photos','author','tagged','drafts','foryou') then raise exception 'Geçersiz kapsam.'; end if;
  if p_scope = 'search' and char_length(q) < 2 then return; end if;
  return query
  select * from (
    select p.id, p.created_at,
           (case when p_scope = 'foryou' then (p.like_count * 3 + p.comment_count * 2 + 5 * (select count(*) from post_hashtags h2 where h2.post_id = p.id and h2.tag in (select h3.tag from post_hashtags h3 join post_likes l3 on l3.post_id = h3.post_id where l3.user_id = me union select h4.tag from post_hashtags h4 join post_saves s4 on s4.post_id = h4.post_id where s4.user_id = me)) + 4 * (case when exists (select 1 from post_likes l5 join posts p5 on p5.id = l5.post_id where l5.user_id = me and p5.author_id = p.author_id) then 1 else 0 end))::double precision + extract(epoch from p.created_at)::double precision / 1e10
                 when p_scope = 'popular' then (p.like_count * 3 + p.comment_count * 2)::double precision + extract(epoch from p.created_at)::double precision / 1e10
                 else extract(epoch from p.created_at)::double precision + case when p_scope = 'author' and p.pinned_at is not null then 1e10 else 0 end end) as rank,
           p.author_id, u.username, u.avatar_url, p.kind, p.body, p.edited_at,
           p.book_id, b.title, b.cover_url, p.quote_id, p.tagged_author_id, t.username,
           p.like_count, p.comment_count,
           exists (select 1 from post_likes l where l.post_id = p.id and l.user_id = me),
           exists (select 1 from post_saves s where s.post_id = p.id and s.user_id = me),
           (f.followee_id is not null),
           coalesce((select array_agg(m.url order by m.position) from post_media m where m.post_id = p.id), '{}'::text[]), (p.pinned_at is not null), p.comments_off, p.visibility, p.place
    from posts p
    join profiles u on u.id = p.author_id
    left join books b on b.id = p.book_id
    left join profiles t on t.id = p.tagged_author_id
    left join follows f on f.follower_id = me and f.followee_id = p.author_id
    where (p.book_id is null or b.id is not null or p.author_id = me)
      and (p.status = 'published' or (p_scope = 'drafts' and p.author_id = me))
      and (p_scope in ('author','tagged','drafts') or not exists (select 1 from muted_users mu where mu.muter_id = me and mu.muted_id = p.author_id))
      and (case p_scope
        when 'tag' then exists (select 1 from post_hashtags h where h.post_id = p.id and h.tag = public.norm_tag(ltrim(q, '#')))
        when 'search' then p.body ilike '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
        when 'popular' then p.created_at > now() - interval '14 days'
        when 'foryou' then p.created_at > now() - interval '14 days' and p.author_id <> me
        when 'new' then true
        when 'photos' then exists (select 1 from post_media m where m.post_id = p.id)
        when 'author' then p.author_id = q::uuid
        when 'drafts' then p.author_id = me and p.status = 'draft'
        when 'tagged' then (p.tagged_author_id = q::uuid or exists (select 1 from post_mentions pm where pm.post_id = p.id and pm.user_id = q::uuid))
        end)
  ) x
  where p_before is null or x.rank < p_before
  order by x.rank desc
  limit least(greatest(coalesce(p_limit, 20), 1), 30);
end $$;
