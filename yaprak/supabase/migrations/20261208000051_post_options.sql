-- m51: gönderi seçenekleri (taslak, görünürlük, yorum kapatma, sabitleme, yer adı), yorum beğenisi/sıralama, yeni bildirimler, metin koruması
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden','beta_invite','beta_note','appeal_result',
   'support_reply','support_new','dm','group_reply','group_announce','friend_request','friend_accept','sanction','story_views','story_react','follow_request','follow_accept','mention','post_like','comment_reply'));
create or replace function public.notif_type_on(p_user uuid, p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_type in ('support_reply','support_new','appeal_result','sanction') then true else coalesce((
    select case
      when p_type in ('follow','follow_request','follow_accept') then t_follows when p_type in ('book_like','story_react','story_views','post_like') then t_likes
      when p_type in ('comment','post_comment','mention','comment_reply') then t_comments when p_type in ('new_chapter','new_book') then t_chapters
      when p_type = 'dm' then t_messages when p_type in ('friend_request','friend_accept') then t_friends
      when p_type in ('group_reply','group_announce') then t_groups else t_reading end
    from notif_prefs where user_id = p_user), true) end $$;

alter table public.posts add column status text not null default 'published' check (status in ('published','draft'));
alter table public.posts add column visibility text not null default 'everyone' check (visibility in ('everyone','followers'));
alter table public.posts add column comments_off boolean not null default false;
alter table public.posts add column pinned_at timestamptz;
alter table public.posts add column place text check (char_length(place) <= 60);
create index posts_pinned_idx on public.posts (author_id, pinned_at) where pinned_at is not null;
create index posts_draft_idx on public.posts (author_id) where status = 'draft';

drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select using (
  not public.is_blocked_pair(auth.uid(), posts.author_id)
  and (book_id is null or exists (select 1 from books b where b.id = posts.book_id and b.visibility = 'published') or author_id = auth.uid())
  and (author_id = auth.uid() or (status = 'published' and public.can_see_private(posts.author_id)
       and (visibility = 'everyone' or exists (select 1 from follows f where f.follower_id = auth.uid() and f.followee_id = posts.author_id) or public.is_staff()))));

-- Yorumlar kapalıysa yeni yorum yazılamaz
drop policy if exists pc_ins on public.post_comments;
create policy pc_ins on public.post_comments for insert with check (user_id = auth.uid()
  and exists (select 1 from posts p where p.id = post_id and not p.comments_off and not public.is_blocked_pair(auth.uid(), p.author_id))
  and not exists (select 1 from profiles where id = auth.uid() and suspended));

-- Yayın zamanı, sabitleme sınırı, aynı metni tekrar paylaşma ve yasaklı sözcük koruması
create or replace function public.post_publish_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if old.status = 'draft' and new.status = 'published' then new.created_at := now(); end if;
    if new.pinned_at is not null and old.pinned_at is null and (select count(*) from posts where author_id = new.author_id and pinned_at is not null) >= 3 then
      raise exception 'En fazla 3 gönderiyi sabitleyebilirsin.'; end if;
  end if;
  if tg_op = 'INSERT' or new.body is distinct from old.body then
    if not (public.text_is_clean(new.body) and public.text_is_clean(new.place)) then raise exception 'Metinde uygunsuz sözcük var.'; end if;
  end if;
  if new.status = 'published' and (tg_op = 'INSERT' or old.status = 'draft') and exists (
    select 1 from posts x where x.author_id = new.author_id and x.status = 'published' and x.body = new.body and x.created_at > now() - interval '10 minutes' and x.id is distinct from new.id) then
    raise exception 'Aynı metni kısa süre içinde tekrar paylaşamazsın.'; end if;
  return new;
end $$;
create trigger post_publish_guard_trg before insert or update on public.posts for each row execute function public.post_publish_guard();
revoke execute on function public.post_publish_guard() from public, anon, authenticated;

create or replace function public.comment_text_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if not public.text_is_clean(new.body) then raise exception 'Yorumda uygunsuz sözcük var.'; end if;
  if exists (select 1 from post_comments x where x.user_id = new.user_id and x.post_id = new.post_id and x.body = new.body and x.created_at > now() - interval '2 minutes') then
    raise exception 'Aynı yorumu tekrar gönderemezsin.'; end if;
  return new;
end $$;
create trigger post_comment_text_guard_trg before insert on public.post_comments for each row execute function public.comment_text_guard();
revoke execute on function public.comment_text_guard() from public, anon, authenticated;

-- Yorum beğenisi
alter table public.post_comments add column like_count int not null default 0;
create table public.comment_likes (
  comment_id uuid not null references public.post_comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id));
create index comment_likes_user_idx on public.comment_likes (user_id);
alter table public.comment_likes enable row level security;
create policy cl_sel on public.comment_likes for select using (user_id = auth.uid());
create policy cl_ins on public.comment_likes for insert with check (user_id = auth.uid() and exists (select 1 from post_comments c where c.id = comment_id));
create policy cl_del on public.comment_likes for delete using (user_id = auth.uid());
revoke all on public.comment_likes from anon, authenticated;
grant select, insert, delete on public.comment_likes to authenticated;
create or replace function public.comment_likes_cnt() returns trigger language plpgsql security definer set search_path = public as $$
declare cid uuid := coalesce(new.comment_id, old.comment_id);
begin update post_comments set like_count = (select count(*) from comment_likes where comment_id = cid) where id = cid; return null; end $$;
create trigger comment_likes_cnt_trg after insert or delete on public.comment_likes for each row execute function public.comment_likes_cnt();
revoke execute on function public.comment_likes_cnt() from public, anon, authenticated;

create or replace function public.post_comments_list(p_post uuid, p_sort text default 'new')
returns table (id uuid, user_id uuid, username text, avatar_url text, body text, created_at timestamptz, parent_id uuid, like_count int, liked boolean)
language sql stable set search_path = public as $$
  select c.id, c.user_id, u.username, u.avatar_url, c.body, c.created_at, c.parent_id, c.like_count,
         exists (select 1 from comment_likes l where l.comment_id = c.id and l.user_id = auth.uid())
  from post_comments c join profiles u on u.id = c.user_id
  where c.post_id = p_post and not exists (select 1 from muted_users mu where mu.muter_id = auth.uid() and mu.muted_id = c.user_id)
  order by case when p_sort = 'top' then c.like_count end desc nulls last, case when p_sort = 'old' then c.created_at end asc, c.created_at desc
  limit 300 $$;

-- Bildirimler: gönderi beğenisi, yoruma yanıt, yorumda @bahsetme, gönderide etiketlenme
create or replace function public.on_post_like() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select author_id into owner from posts where id = new.post_id;
  if owner is not null and owner <> new.user_id and not exists (select 1 from notifications where user_id = owner and actor_id = new.user_id and type = 'post_like' and ref_id = new.post_id) then
    insert into notifications (user_id, actor_id, type, ref_id) values (owner, new.user_id, 'post_like', new.post_id);
  end if;
  return null;
end $$;
create trigger post_like_notify after insert on public.post_likes for each row execute function public.on_post_like();
create or replace function public.on_post_comment_extra() returns trigger language plpgsql security definer set search_path = public as $$
declare pa uuid; owner uuid; u uuid;
begin
  if new.parent_id is not null then
    select user_id into pa from post_comments where id = new.parent_id;
    select author_id into owner from posts where id = new.post_id;
    if pa is not null and pa <> new.user_id and pa is distinct from owner and not is_blocked_pair(new.user_id, pa) then
      insert into notifications (user_id, actor_id, type, ref_id) values (pa, new.user_id, 'comment_reply', new.post_id);
    end if;
  end if;
  for u in select p.id from profiles p where lower(p.username) = any (public.extract_mentions(new.body)) and p.id <> new.user_id and not p.suspended and not is_blocked_pair(new.user_id, p.id)
      and exists (select 1 from posts x where x.id = new.post_id and x.status = 'published' and (x.visibility = 'everyone' or x.author_id = p.id or exists (select 1 from follows f where f.follower_id = p.id and f.followee_id = x.author_id))
                  and (x.author_id = p.id or public.can_see_private(x.author_id, p.id))) limit 5 loop
    insert into notifications (user_id, actor_id, type, ref_id) values (u, new.user_id, 'mention', new.post_id);
  end loop;
  return null;
end $$;
create trigger post_comment_extra_notify after insert on public.post_comments for each row execute function public.on_post_comment_extra();
revoke execute on function public.on_post_like(), public.on_post_comment_extra() from public, anon, authenticated;

create or replace function public.posts_index() returns trigger language plpgsql security definer set search_path = public as $$
declare t text; u uuid;
begin
  if tg_op = 'UPDATE' and new.body is not distinct from old.body and new.status is not distinct from old.status then return new; end if;
  if tg_op = 'UPDATE' and new.body is distinct from old.body then delete from post_hashtags where post_id = new.id; end if;
  foreach t in array (public.extract_tags(new.body))[1:10] loop insert into post_hashtags (post_id, tag) values (new.id, t) on conflict do nothing; end loop;
  if new.status <> 'published' then return new; end if;
  for u in select p.id from profiles p where (lower(p.username) = any (public.extract_mentions(new.body)) or p.id = new.tagged_author_id) and p.id <> new.author_id and not p.suspended and not is_blocked_pair(new.author_id, p.id) limit 6 loop
    if not exists (select 1 from post_mentions where post_id = new.id and user_id = u) then
      insert into post_mentions (post_id, user_id) values (new.id, u);
      insert into notifications (user_id, actor_id, type, ref_id) values (u, new.author_id, 'mention', new.id);
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists posts_index_trg on public.posts;
create trigger posts_index_trg after insert or update of body, status on public.posts for each row execute function public.posts_index();

-- Gönderi oluşturma: taslak, görünürlük, yorum kapatma, yer adı
drop function public.create_post_media(text, text, uuid, uuid, text[]);
create or replace function public.create_post_media(p_kind text, p_body text, p_book uuid, p_tagged uuid, p_urls text[], p_status text default 'published', p_visibility text default 'everyone', p_comments_off boolean default false, p_place text default null) returns uuid
language plpgsql set search_path = public as $$
declare pid uuid; i int;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  if p_kind not in ('post','announcement','recommendation','discussion') then raise exception 'Bu tür görselle paylaşılamaz.'; end if;
  if coalesce(array_length(p_urls, 1), 0) > 6 then raise exception 'En fazla 6 görsel ekleyebilirsin.'; end if;
  if p_status = 'draft' and (select count(*) from posts where author_id = auth.uid() and status = 'draft') >= 20 then raise exception 'En fazla 20 taslağın olabilir.'; end if;
  insert into posts(author_id, kind, body, book_id, tagged_author_id, status, visibility, comments_off, place)
    values (auth.uid(), p_kind, p_body, p_book, p_tagged, p_status, p_visibility, p_comments_off, nullif(btrim(p_place), '')) returning id into pid;
  for i in 1 .. coalesce(array_length(p_urls, 1), 0) loop
    insert into post_media(post_id, url, position) values (pid, p_urls[i], i - 1);
  end loop;
  return pid;
end $$;

drop function public.community_feed(text, int, double precision);
create or replace function public.community_feed(p_filter text default 'all', p_limit int default 20, p_before_rank double precision default null)
returns table (id uuid, created_at timestamptz, rank double precision, author_id uuid, username text, avatar_url text, kind text, body text, edited_at timestamptz,
  book_id uuid, book_title text, book_cover text, quote_id uuid, tagged_author_id uuid, tagged_username text, like_count int, comment_count int,
  liked boolean, saved boolean, followed boolean, media text[], pinned boolean, comments_off boolean, visibility text, place text)
language plpgsql stable set search_path = public as $$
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
    from posts p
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
end $$;
drop function public.posts_list(text, text, int, double precision);
create or replace function public.posts_list(p_scope text, p_arg text default null, p_limit int default 20, p_before double precision default null)
returns table (id uuid, created_at timestamptz, rank double precision, author_id uuid, username text, avatar_url text, kind text, body text, edited_at timestamptz,
  book_id uuid, book_title text, book_cover text, quote_id uuid, tagged_author_id uuid, tagged_username text, like_count int, comment_count int,
  liked boolean, saved boolean, followed boolean, media text[], pinned boolean, comments_off boolean, visibility text, place text)
language plpgsql stable set search_path = public as $$
#variable_conflict use_column
declare me uuid := auth.uid(); q text := lower(btrim(coalesce(p_arg, '')));
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  if p_scope not in ('tag','search','popular','new','photos','author','tagged','drafts') then raise exception 'Geçersiz kapsam.'; end if;
  if p_scope = 'search' and char_length(q) < 2 then return; end if;
  return query
  select * from (
    select p.id, p.created_at,
           (case when p_scope = 'popular' then (p.like_count * 3 + p.comment_count * 2)::double precision + extract(epoch from p.created_at)::double precision / 1e10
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
create or replace function public.home_feed(p_limit int default 30, p_before timestamptz default null)
returns table (type text, id uuid, created_at timestamptz, author_id uuid, username text, avatar_url text, kind text, body text,
               book_id uuid, book_title text, chapter_id uuid, chapter_title text, quote_id uuid, event_at timestamptz,
               like_count int, comment_count int, liked boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'oturum gerekli'; end if;
  return query
  select * from (
    select 'post'::text, p.id, p.created_at, p.author_id, u.username, u.avatar_url, p.kind, p.body, p.book_id, b.title, null::uuid, null::text, p.quote_id, p.event_at,
           p.like_count, p.comment_count, exists (select 1 from post_likes l where l.post_id = p.id and l.user_id = me)
    from posts p join profiles u on u.id = p.author_id left join books b on b.id = p.book_id
    where (p.author_id = me or exists (select 1 from follows f where f.follower_id = me and f.followee_id = p.author_id))
      and p.status = 'published' and not exists (select 1 from muted_users mu where mu.muter_id = me and mu.muted_id = p.author_id)
      and not public.is_blocked_pair(me, p.author_id) and (p.book_id is null or (b.visibility = 'published' and (not b.mature or b.author_id = auth.uid() or public.is_adult(auth.uid()))))
    union all
    select 'chapter'::text, c.id, c.published_at, b.author_id, u.username, u.avatar_url, null::text, null::text, b.id, b.title, c.id, c.title, null::uuid, null::timestamptz,
           c.like_count, 0, false
    from book_chapters c join books b on b.id = c.book_id and b.visibility = 'published' and (not b.mature or b.author_id = auth.uid() or public.is_adult(auth.uid())) join profiles u on u.id = b.author_id
    where c.status = 'published' and c.published_at > now() - interval '21 days'
      and exists (select 1 from follows f where f.follower_id = me and f.followee_id = b.author_id) and not public.is_blocked_pair(me, b.author_id)
  ) x(type, id, created_at, author_id, username, avatar_url, kind, body, book_id, book_title, chapter_id, chapter_title, quote_id, event_at, like_count, comment_count, liked)
  where p_before is null or x.created_at < p_before
  order by x.created_at desc limit least(greatest(p_limit, 1), 60);
end $$;

revoke execute on function public.create_post_media(text,text,uuid,uuid,text[],text,text,boolean,text), public.community_feed(text,int,double precision), public.posts_list(text,text,int,double precision),
  public.post_comments_list(uuid,text), public.home_feed(int,timestamptz), public.posts_index() from public, anon;
grant execute on function public.create_post_media(text,text,uuid,uuid,text[],text,text,boolean,text), public.community_feed(text,int,double precision), public.posts_list(text,text,int,double precision),
  public.post_comments_list(uuid,text), public.home_feed(int,timestamptz) to authenticated;
