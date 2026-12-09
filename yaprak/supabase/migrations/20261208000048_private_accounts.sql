-- m48: gizli hesap + takip istekleri + kullanıcı sessize alma
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden','beta_invite','beta_note','appeal_result',
   'support_reply','support_new','dm','group_reply','group_announce','friend_request','friend_accept','sanction','story_views','story_react','follow_request','follow_accept'));
create or replace function public.notif_type_on(p_user uuid, p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_type in ('support_reply','support_new','appeal_result','sanction') then true else coalesce((
    select case
      when p_type in ('follow','follow_request','follow_accept') then t_follows when p_type in ('book_like','story_react','story_views') then t_likes
      when p_type in ('comment','post_comment') then t_comments when p_type in ('new_chapter','new_book') then t_chapters
      when p_type = 'dm' then t_messages when p_type in ('friend_request','friend_accept') then t_friends
      when p_type in ('group_reply','group_announce') then t_groups else t_reading end
    from notif_prefs where user_id = p_user), true) end $$;

create table public.follow_requests (
  requester_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (requester_id, target_id), check (requester_id <> target_id)
);
create index follow_requests_target_idx on public.follow_requests (target_id, created_at desc);
alter table public.follow_requests enable row level security;
create policy fr_sel on public.follow_requests for select using (requester_id = auth.uid() or target_id = auth.uid());
revoke all on public.follow_requests from anon, authenticated;
grant select on public.follow_requests to authenticated;

create table public.muted_users (
  muter_id uuid not null references public.profiles(id) on delete cascade,
  muted_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id), check (muter_id <> muted_id)
);
create index muted_users_muted_idx on public.muted_users (muted_id);
alter table public.muted_users enable row level security;
create policy mu_sel on public.muted_users for select using (muter_id = auth.uid());
revoke all on public.muted_users from anon, authenticated;
grant select on public.muted_users to authenticated;

-- Doğrudan takip yalnızca herkese açık hesaplara; gizli hesaba istek RPC ile
drop policy if exists fol_ins on public.follows;
create policy fol_ins on public.follows for insert with check (follower_id = auth.uid() and not public.is_blocked_pair(follower_id, followee_id)
  and not exists (select 1 from profiles p where p.id = followee_id and p.is_private));

create or replace function public.on_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.skip_follow_notif', true), '') = '1' then return null; end if;
  insert into notifications(user_id, actor_id, type) values (new.followee_id, new.follower_id, 'follow');
  return null;
end $$;

create or replace function public.can_see_private(p_owner uuid, p_viewer uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select p_viewer is not null and (p_owner = p_viewer
    or not exists (select 1 from profiles p where p.id = p_owner and p.is_private)
    or exists (select 1 from follows f where f.follower_id = p_viewer and f.followee_id = p_owner)
    or public.is_staff()) $$;
revoke execute on function public.can_see_private(uuid, uuid) from public, anon;
grant execute on function public.can_see_private(uuid, uuid) to authenticated;

-- Gizli hesabın gönderileri yalnızca takipçilerine
drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select using (
  not public.is_blocked_pair(auth.uid(), posts.author_id)
  and (book_id is null or exists (select 1 from books b where b.id = posts.book_id and b.visibility = 'published') or author_id = auth.uid())
  and public.can_see_private(posts.author_id));

-- Hikâye görünürlüğü: gizli hesabın hikâyesi (kitle "herkes" olsa da) yalnızca takipçilere
create or replace function public.story_visible(p_story uuid, p_viewer uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from stories st where st.id = p_story and p_viewer is not null and (
    st.author_id = p_viewer
    or (not is_blocked_pair(st.author_id, p_viewer)
        and not exists (select 1 from profiles pr where pr.id = st.author_id and pr.suspended)
        and can_see_private(st.author_id, p_viewer)
        and (st.expires_at > now() or exists (select 1 from story_highlight_items hi where hi.story_id = st.id))
        and (st.audience = 'everyone'
             or (st.audience = 'followers' and (exists (select 1 from follows f where f.follower_id = p_viewer and f.followee_id = st.author_id) or are_friends(p_viewer, st.author_id)))
             or (st.audience = 'friends' and are_friends(p_viewer, st.author_id)))))) $$;

-- Takip akışı
create or replace function public.follow_user(p_target uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  if me = p_target then raise exception 'Kendini takip edemezsin.'; end if;
  if not exists (select 1 from profiles where id = p_target and not suspended) or is_blocked_pair(me, p_target) then raise exception 'Bu kullanıcı takip edilemez.'; end if;
  if exists (select 1 from follows where follower_id = me and followee_id = p_target) then return 'following'; end if;
  if (select count(*) from follows where follower_id = me and created_at > now() - interval '1 hour')
   + (select count(*) from follow_requests where requester_id = me and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Çok hızlı takip ediyorsun, biraz bekle.'; end if;
  if (select is_private from profiles where id = p_target) then
    if exists (select 1 from follow_requests where requester_id = me and target_id = p_target) then return 'requested'; end if;
    insert into follow_requests (requester_id, target_id) values (me, p_target);
    insert into notifications (user_id, actor_id, type) values (p_target, me, 'follow_request');
    return 'requested';
  end if;
  insert into follows (follower_id, followee_id) values (me, p_target);
  return 'following';
end $$;

create or replace function public.unfollow_user(p_target uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from follows where follower_id = auth.uid() and followee_id = p_target;
  delete from follow_requests where requester_id = auth.uid() and target_id = p_target;
  delete from notifications where user_id = p_target and actor_id = auth.uid() and type = 'follow_request' and not read;
end $$;

create or replace function public.respond_follow_request(p_requester uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from follow_requests where requester_id = p_requester and target_id = me) then raise exception 'İstek bulunamadı.'; end if;
  delete from follow_requests where requester_id = p_requester and target_id = me;
  delete from notifications where user_id = me and actor_id = p_requester and type = 'follow_request';
  if p_accept and not is_blocked_pair(me, p_requester) then
    perform set_config('app.skip_follow_notif', '1', true);
    insert into follows (follower_id, followee_id) values (p_requester, me) on conflict do nothing;
    perform set_config('app.skip_follow_notif', '', true);
    insert into notifications (user_id, actor_id, type) values (p_requester, me, 'follow_accept');
  end if;
end $$;

create or replace function public.remove_follower(p_follower uuid) returns void language sql security definer set search_path = public as $$
  delete from follows where follower_id = p_follower and followee_id = auth.uid() $$;

create or replace function public.follow_state(p_other uuid) returns text language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from follows where follower_id = auth.uid() and followee_id = p_other) then 'following'
              when exists (select 1 from follow_requests where requester_id = auth.uid() and target_id = p_other) then 'requested'
              when exists (select 1 from follow_requests where requester_id = p_other and target_id = auth.uid()) then 'incoming'
              else 'none' end $$;

create or replace function public.my_follow_requests() returns table (user_id uuid, username text, display_name text, avatar_url text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.requester_id, p.username, p.display_name, p.avatar_url, r.created_at from follow_requests r join profiles p on p.id = r.requester_id
  where r.target_id = auth.uid() and not p.suspended and not is_blocked_pair(auth.uid(), r.requester_id) order by r.created_at desc limit 200 $$;
create or replace function public.pending_follow_requests() returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from follow_requests r where r.target_id = auth.uid() and not is_blocked_pair(auth.uid(), r.requester_id) $$;

-- Hesap açılınca bekleyen istekler otomatik kabul edilir
create or replace function public.on_privacy_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.is_private and not new.is_private then
    perform set_config('app.skip_follow_notif', '1', true);
    insert into follows (follower_id, followee_id) select requester_id, new.id from follow_requests where target_id = new.id on conflict do nothing;
    perform set_config('app.skip_follow_notif', '', true);
    delete from follow_requests where target_id = new.id;
  end if;
  return new;
end $$;
create trigger profiles_privacy_trg after update of is_private on public.profiles for each row execute function public.on_privacy_change();

-- Sessize alma
create or replace function public.mute_user(p_target uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_target = auth.uid() then raise exception 'Geçersiz işlem.'; end if;
  insert into muted_users (muter_id, muted_id) values (auth.uid(), p_target) on conflict do nothing;
end $$;
create or replace function public.unmute_user(p_target uuid) returns void language sql security definer set search_path = public as $$
  delete from muted_users where muter_id = auth.uid() and muted_id = p_target $$;
create or replace function public.my_muted() returns table (user_id uuid, username text, display_name text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select m.muted_id, p.username, p.display_name, p.avatar_url from muted_users m join profiles p on p.id = m.muted_id where m.muter_id = auth.uid() order by m.created_at desc $$;

create or replace function public.community_feed(p_filter text default 'all', p_limit int default 20, p_before_rank double precision default null)
returns table (id uuid, created_at timestamptz, rank double precision, author_id uuid, username text, avatar_url text, kind text, body text, edited_at timestamptz,
  book_id uuid, book_title text, book_cover text, quote_id uuid, tagged_author_id uuid, tagged_username text, like_count int, comment_count int,
  liked boolean, saved boolean, followed boolean, media text[])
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
           coalesce((select array_agg(m.url order by m.position) from post_media m where m.post_id = p.id), '{}'::text[])
    from posts p
    join profiles u on u.id = p.author_id
    left join books b on b.id = p.book_id
    left join profiles t on t.id = p.tagged_author_id
    left join follows f on f.follower_id = me and f.followee_id = p.author_id
    where (p.book_id is null or b.id is not null or p.author_id = me)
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

-- Hikâye tepsisinde sessize alınanlar görünmez
create or replace function public.story_tray()
returns table (author_id uuid, username text, display_name text, avatar_url text, total integer, unseen integer, latest_at timestamptz, is_me boolean)
language sql stable security definer set search_path = public as $$
  select s.author_id, p.username, p.display_name, p.avatar_url, count(*)::int,
         (count(*) filter (where not exists (select 1 from story_views v where v.story_id = s.id and v.viewer_id = auth.uid())))::int,
         max(s.created_at), s.author_id = auth.uid()
  from stories s join profiles p on p.id = s.author_id
  where auth.uid() is not null and s.expires_at > now() and story_visible(s.id)
    and not exists (select 1 from muted_users mu where mu.muter_id = auth.uid() and mu.muted_id = s.author_id)
    and (s.author_id = auth.uid() or exists (select 1 from follows f where f.follower_id = auth.uid() and f.followee_id = s.author_id) or are_friends(auth.uid(), s.author_id))
  group by s.author_id, p.username, p.display_name, p.avatar_url
  order by (s.author_id = auth.uid()) desc, (count(*) filter (where not exists (select 1 from story_views v where v.story_id = s.id and v.viewer_id = auth.uid())) > 0) desc, max(s.created_at) desc limit 60 $$;

revoke execute on function public.follow_user(uuid), public.unfollow_user(uuid), public.respond_follow_request(uuid,boolean), public.remove_follower(uuid), public.follow_state(uuid),
  public.my_follow_requests(), public.pending_follow_requests(), public.mute_user(uuid), public.unmute_user(uuid), public.my_muted(), public.story_tray(), public.on_privacy_change() from public, anon;
grant execute on function public.follow_user(uuid), public.unfollow_user(uuid), public.respond_follow_request(uuid,boolean), public.remove_follower(uuid), public.follow_state(uuid),
  public.my_follow_requests(), public.pending_follow_requests(), public.mute_user(uuid), public.unmute_user(uuid), public.my_muted(), public.story_tray() to authenticated;
