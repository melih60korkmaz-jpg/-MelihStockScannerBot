-- m50: hashtag, @bahsetme, keşfet/arama/yazar sayfası listeleri, önerilen kullanıcılar
create or replace function public.norm_tag(t text) returns text language sql immutable as $$
  select lower(replace(replace(t, 'İ', 'i'), 'I', 'ı')) $$;
create or replace function public.extract_tags(p_text text) returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct public.norm_tag(m[1])), '{}') from regexp_matches(p_text, '#([A-Za-z0-9_çğıöşüÇĞİÖŞÜâîûÂÎÛ]{2,40})', 'g') m $$;
create or replace function public.extract_mentions(p_text text) returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct lower(m[1])), '{}') from regexp_matches(p_text, '@([A-Za-z0-9_]{3,30})', 'g') m $$;

create table public.post_hashtags (
  post_id uuid not null references public.posts(id) on delete cascade,
  tag text not null check (char_length(tag) between 2 and 40),
  created_at timestamptz not null default now(),
  primary key (post_id, tag));
create index post_hashtags_tag_idx on public.post_hashtags (tag, created_at desc);
create table public.post_mentions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (post_id, user_id));
create index post_mentions_user_idx on public.post_mentions (user_id);
alter table public.post_hashtags enable row level security;
alter table public.post_mentions enable row level security;
create policy ph_sel on public.post_hashtags for select using (exists (select 1 from posts p where p.id = post_id));
create policy pmn_sel on public.post_mentions for select using (exists (select 1 from posts p where p.id = post_id));
revoke all on public.post_hashtags, public.post_mentions from anon, authenticated;
grant select on public.post_hashtags, public.post_mentions to authenticated;

create or replace function public.posts_index() returns trigger language plpgsql security definer set search_path = public as $$
declare t text; u uuid; n int := 0;
begin
  if tg_op = 'UPDATE' then
    if new.body is not distinct from old.body then return new; end if;
    delete from post_hashtags where post_id = new.id;
  end if;
  foreach t in array (public.extract_tags(new.body))[1:10] loop insert into post_hashtags (post_id, tag) values (new.id, t) on conflict do nothing; end loop;
  for u in select p.id from profiles p where lower(p.username) = any (public.extract_mentions(new.body)) and p.id <> new.author_id and not p.suspended and not is_blocked_pair(new.author_id, p.id) limit 5 loop
    if not exists (select 1 from post_mentions where post_id = new.id and user_id = u) then
      insert into post_mentions (post_id, user_id) values (new.id, u);
      insert into notifications (user_id, actor_id, type, ref_id) values (u, new.author_id, 'mention', new.id);
    end if;
  end loop;
  return new;
end $$;
create trigger posts_index_trg after insert or update of body on public.posts for each row execute function public.posts_index();

-- Ortak gönderi listesi (PostCard ile aynı sütunlar). Kapsamlar: tag, search, popular, new, photos, author, tagged
create or replace function public.posts_list(p_scope text, p_arg text default null, p_limit int default 20, p_before double precision default null)
returns table (id uuid, created_at timestamptz, rank double precision, author_id uuid, username text, avatar_url text, kind text, body text, edited_at timestamptz,
  book_id uuid, book_title text, book_cover text, quote_id uuid, tagged_author_id uuid, tagged_username text, like_count int, comment_count int,
  liked boolean, saved boolean, followed boolean, media text[])
language plpgsql stable set search_path = public as $$
#variable_conflict use_column
declare me uuid := auth.uid(); q text := lower(btrim(coalesce(p_arg, '')));
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  if p_scope not in ('tag','search','popular','new','photos','author','tagged') then raise exception 'Geçersiz kapsam.'; end if;
  if p_scope = 'search' and char_length(q) < 2 then return; end if;
  return query
  select * from (
    select p.id, p.created_at,
           (case when p_scope = 'popular' then (p.like_count * 3 + p.comment_count * 2)::double precision + extract(epoch from p.created_at)::double precision / 1e10
                 else extract(epoch from p.created_at)::double precision end) as rank,
           p.author_id, u.username, u.avatar_url, p.kind, p.body, p.edited_at,
           p.book_id, b.title, b.cover_url, p.quote_id, p.tagged_author_id, t.username,
           p.like_count, p.comment_count,
           exists (select 1 from post_likes l where l.post_id = p.id and l.user_id = me),
           exists (select 1 from post_saves s where s.post_id = p.id and s.user_id = me),
           (f.followee_id is not null),
           coalesce((select array_agg(m.url order by m.position) from post_media m where m.post_id = p.id), '{}'::text[])
    from posts p
    join profiles u on u.id = p.author_id
    left join books b on b.id = p.book_id
    left join profiles t on t.id = p.tagged_author_id
    left join follows f on f.follower_id = me and f.followee_id = p.author_id
    where (p.book_id is null or b.id is not null or p.author_id = me)
      and (p_scope in ('author','tagged') or not exists (select 1 from muted_users mu where mu.muter_id = me and mu.muted_id = p.author_id))
      and (case p_scope
        when 'tag' then exists (select 1 from post_hashtags h where h.post_id = p.id and h.tag = public.norm_tag(ltrim(q, '#')))
        when 'search' then p.body ilike '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
        when 'popular' then p.created_at > now() - interval '14 days'
        when 'new' then true
        when 'photos' then exists (select 1 from post_media m where m.post_id = p.id)
        when 'author' then p.author_id = q::uuid
        when 'tagged' then (p.tagged_author_id = q::uuid or exists (select 1 from post_mentions pm where pm.post_id = p.id and pm.user_id = q::uuid))
        end)
  ) x
  where p_before is null or x.rank < p_before
  order by x.rank desc
  limit least(greatest(coalesce(p_limit, 20), 1), 30);
end $$;

create or replace function public.trending_hashtags(p_limit int default 12) returns table (tag text, n bigint)
language sql stable set search_path = public as $$
  select h.tag, count(*) from post_hashtags h join posts p on p.id = h.post_id
  where h.created_at > now() - interval '7 days' and not exists (select 1 from muted_users mu where mu.muter_id = auth.uid() and mu.muted_id = p.author_id)
  group by h.tag order by count(*) desc, max(h.created_at) desc limit least(greatest(p_limit, 1), 30) $$;
create or replace function public.search_hashtags(p_q text) returns table (tag text, n bigint)
language sql stable set search_path = public as $$
  select h.tag, count(*) from post_hashtags h join posts p on p.id = h.post_id
  where char_length(btrim(p_q, '# ')) >= 2 and h.tag like public.norm_tag(replace(replace(btrim(p_q, '# '), '%', ''), '_', '')) || '%'
  group by h.tag order by count(*) desc limit 10 $$;

-- Kurala dayalı kullanıcı önerisi: takip etmediğim, engelli/askıda/gizli olmayan; takipçi sayısı ve yakın zamanki gönderi etkinliği
create or replace function public.suggested_users(p_limit int default 10) returns table (id uuid, username text, display_name text, avatar_url text, followers bigint, posts bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, p.avatar_url,
    (select count(*) from follows f where f.followee_id = p.id),
    (select count(*) from posts x where x.author_id = p.id and x.created_at > now() - interval '30 days')
  from profiles p
  where auth.uid() is not null and p.id <> auth.uid() and not p.suspended and not p.is_private
    and not exists (select 1 from follows f where f.follower_id = auth.uid() and f.followee_id = p.id)
    and not exists (select 1 from follow_requests r where r.requester_id = auth.uid() and r.target_id = p.id)
    and not is_blocked_pair(auth.uid(), p.id)
    and not exists (select 1 from muted_users mu where mu.muter_id = auth.uid() and mu.muted_id = p.id)
  order by (select count(*) from follows f where f.followee_id = p.id) + 5 * (select count(*) from posts x where x.author_id = p.id and x.created_at > now() - interval '30 days') desc, p.created_at desc
  limit least(greatest(p_limit, 1), 30) $$;

create or replace function public.profile_post_count(p_user uuid) returns integer language sql stable set search_path = public as $$
  select count(*)::int from posts where author_id = p_user $$;

revoke execute on function public.norm_tag(text), public.extract_tags(text), public.extract_mentions(text), public.posts_index(), public.posts_list(text,text,int,double precision),
  public.trending_hashtags(int), public.search_hashtags(text), public.suggested_users(int), public.profile_post_count(uuid) from public, anon;
grant execute on function public.norm_tag(text), public.extract_tags(text), public.extract_mentions(text), public.posts_list(text,text,int,double precision),
  public.trending_hashtags(int), public.search_hashtags(text), public.suggested_users(int), public.profile_post_count(uuid) to authenticated;

-- Mevcut gönderiler için etiket geri doldurma
insert into public.post_hashtags (post_id, tag) select p.id, t from public.posts p, unnest((public.extract_tags(p.body))[1:10]) t on conflict do nothing;
