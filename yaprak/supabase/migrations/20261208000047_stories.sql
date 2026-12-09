-- m47: Hikâyeler (24 saat), gizlilik DB'de, görüntülenme/tepki, öne çıkanlar, temizlik
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden','beta_invite','beta_note','appeal_result',
   'support_reply','support_new','dm','group_reply','group_announce','friend_request','friend_accept','sanction','story_views','story_react'));
create or replace function public.notif_type_on(p_user uuid, p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_type in ('support_reply','support_new','appeal_result','sanction') then true else coalesce((
    select case
      when p_type = 'follow' then t_follows when p_type in ('book_like','story_react','story_views') then t_likes
      when p_type in ('comment','post_comment') then t_comments when p_type in ('new_chapter','new_book') then t_chapters
      when p_type = 'dm' then t_messages when p_type in ('friend_request','friend_accept') then t_friends
      when p_type in ('group_reply','group_announce') then t_groups else t_reading end
    from notif_prefs where user_id = p_user), true) end $$;

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('image','text','book','quote','post')),
  body text not null default '' check (char_length(body) <= 300),
  bg text check (bg in ('plum','forest','sea','sunset','night','sand')),
  media_path text,
  ref_id uuid,
  place text check (char_length(place) <= 60),
  audience text not null default 'followers' check (audience in ('everyone','followers','friends')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  check ((kind = 'image') = (media_path is not null)),
  check ((kind in ('book','quote','post')) = (ref_id is not null)),
  check (kind <> 'text' or (char_length(btrim(body)) >= 1 and bg is not null))
);
create index stories_author_idx on public.stories (author_id, created_at desc);
create index stories_expiry_idx on public.stories (expires_at);

create table public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
create index story_views_viewer_idx on public.story_views (viewer_id);
create table public.story_reactions (
  story_id uuid not null references public.stories(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('❤️','😂','😮','😢','👏','🔥')),
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);
create index story_reactions_user_idx on public.story_reactions (user_id);

create table public.story_highlights (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 30),
  created_at timestamptz not null default now()
);
create index story_highlights_owner_idx on public.story_highlights (owner_id);
create table public.story_highlight_items (
  highlight_id uuid not null references public.story_highlights(id) on delete cascade,
  story_id uuid not null references public.stories(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (highlight_id, story_id)
);
create index story_highlight_items_story_idx on public.story_highlight_items (story_id);

-- Görünürlük: tek doğruluk kaynağı
create or replace function public.story_visible(p_story uuid, p_viewer uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from stories st where st.id = p_story and p_viewer is not null and (
    st.author_id = p_viewer
    or (not is_blocked_pair(st.author_id, p_viewer)
        and not exists (select 1 from profiles pr where pr.id = st.author_id and pr.suspended)
        and (st.expires_at > now() or exists (select 1 from story_highlight_items hi where hi.story_id = st.id))
        and (st.audience = 'everyone'
             or (st.audience = 'followers' and (exists (select 1 from follows f where f.follower_id = p_viewer and f.followee_id = st.author_id) or are_friends(p_viewer, st.author_id)))
             or (st.audience = 'friends' and are_friends(p_viewer, st.author_id)))))) $$;

alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.story_reactions enable row level security;
alter table public.story_highlights enable row level security;
alter table public.story_highlight_items enable row level security;
create policy st_sel on public.stories for select using (public.story_visible(id));
create policy st_del on public.stories for delete using (author_id = auth.uid());
create policy sr_own on public.story_reactions for select using (user_id = auth.uid());
create policy sh_own on public.story_highlights for select using (owner_id = auth.uid());
revoke all on public.stories, public.story_views, public.story_reactions, public.story_highlights, public.story_highlight_items from anon, authenticated;
grant select, delete on public.stories to authenticated;
grant select on public.story_reactions, public.story_highlights to authenticated;

-- Özel medya kovası
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('story-media', 'story-media', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false;
create or replace function public.story_media_visible(p_name text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from stories s where s.media_path = p_name and story_visible(s.id)) $$;
create policy st_media_ins on storage.objects for insert to authenticated with check (bucket_id = 'story-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy st_media_sel on storage.objects for select to authenticated using (bucket_id = 'story-media' and ((storage.foldername(name))[1] = auth.uid()::text or public.story_media_visible(name)));
create policy st_media_del on storage.objects for delete to authenticated using (bucket_id = 'story-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- Oluşturma
create or replace function public.create_story(p_kind text, p_body text, p_bg text, p_media text, p_ref uuid, p_place text, p_audience text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sid uuid; v text := btrim(coalesce(p_body, '')); acc_new boolean;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  if exists (select 1 from profiles where id = me and suspended) then raise exception 'Hesabın askıda.'; end if;
  if chat_restricted(me) then raise exception 'Sohbet özelliklerin kısıtlandı.'; end if;
  acc_new := (select created_at from profiles where id = me) > now() - interval '1 day';
  if (select count(*) from stories where author_id = me and created_at > now() - interval '24 hours') >= (case when acc_new then 5 else 30 end) then
    raise exception 'Günlük hikâye sınırına ulaştın.'; end if;
  if not (text_is_clean(v) and text_is_clean(p_place)) then raise exception 'Metinde uygunsuz sözcük var.'; end if;
  if acc_new and (v ~* '(https?://|www\.)' or p_place ~* '(https?://|www\.)') then raise exception 'Yeni hesaplar hikâyede bağlantı paylaşamaz.'; end if;
  if p_kind = 'image' and (p_media is null or split_part(p_media, '/', 1) <> me::text) then raise exception 'Geçersiz görsel.'; end if;
  insert into stories (author_id, kind, body, bg, media_path, ref_id, place, audience)
    values (me, p_kind, v, nullif(p_bg, ''), case when p_kind = 'image' then p_media end, case when p_kind in ('book','quote','post') then p_ref end, nullif(btrim(p_place), ''), p_audience) returning id into sid;
  return sid;
end $$;

-- Tepsi: takip ettiklerim + arkadaşlarım + ben; görmediklerim önde
create or replace function public.story_tray()
returns table (author_id uuid, username text, display_name text, avatar_url text, total integer, unseen integer, latest_at timestamptz, is_me boolean)
language sql stable security definer set search_path = public as $$
  select s.author_id, p.username, p.display_name, p.avatar_url, count(*)::int,
         (count(*) filter (where not exists (select 1 from story_views v where v.story_id = s.id and v.viewer_id = auth.uid())))::int,
         max(s.created_at), s.author_id = auth.uid()
  from stories s join profiles p on p.id = s.author_id
  where auth.uid() is not null and s.expires_at > now() and story_visible(s.id)
    and (s.author_id = auth.uid() or exists (select 1 from follows f where f.follower_id = auth.uid() and f.followee_id = s.author_id) or are_friends(auth.uid(), s.author_id))
  group by s.author_id, p.username, p.display_name, p.avatar_url
  order by (s.author_id = auth.uid()) desc, (count(*) filter (where not exists (select 1 from story_views v where v.story_id = s.id and v.viewer_id = auth.uid())) > 0) desc, max(s.created_at) desc limit 60 $$;

create or replace function public.author_stories(p_author uuid)
returns table (id uuid, kind text, body text, bg text, media_path text, ref_id uuid, place text, audience text, created_at timestamptz, expires_at timestamptz, seen boolean, my_reaction text, views bigint, reactions bigint)
language sql stable security definer set search_path = public as $$
  select s.id, s.kind, s.body, s.bg, s.media_path, s.ref_id, s.place, s.audience, s.created_at, s.expires_at,
    exists (select 1 from story_views v where v.story_id = s.id and v.viewer_id = auth.uid()),
    (select emoji from story_reactions r where r.story_id = s.id and r.user_id = auth.uid()),
    case when s.author_id = auth.uid() then (select count(*) from story_views v where v.story_id = s.id) end,
    case when s.author_id = auth.uid() then (select count(*) from story_reactions r where r.story_id = s.id) end
  from stories s where s.author_id = p_author and s.expires_at > now() and story_visible(s.id) order by s.created_at $$;

create or replace function public.my_story_archive() returns table (id uuid, kind text, body text, bg text, media_path text, created_at timestamptz, expires_at timestamptz, views bigint)
language sql stable security definer set search_path = public as $$
  select s.id, s.kind, s.body, s.bg, s.media_path, s.created_at, s.expires_at, (select count(*) from story_views v where v.story_id = s.id)
  from stories s where s.author_id = auth.uid() and s.created_at > now() - interval '30 days' order by s.created_at desc limit 100 $$;

create or replace function public.story_viewers(p_story uuid) returns table (user_id uuid, username text, display_name text, avatar_url text, viewed_at timestamptz, emoji text)
language sql stable security definer set search_path = public as $$
  select v.viewer_id, p.username, p.display_name, p.avatar_url, v.viewed_at, r.emoji
  from story_views v join profiles p on p.id = v.viewer_id left join story_reactions r on r.story_id = v.story_id and r.user_id = v.viewer_id
  where v.story_id = p_story and exists (select 1 from stories s where s.id = p_story and s.author_id = auth.uid()) order by v.viewed_at desc limit 200 $$;

create or replace function public.story_mark_viewed(p_story uuid) returns void language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if not story_visible(p_story) then return; end if;
  select author_id into a from stories where id = p_story;
  if a = auth.uid() then return; end if;
  insert into story_views (story_id, viewer_id) values (p_story, auth.uid()) on conflict do nothing;
end $$;

-- Özet bildirim: 1., 10. ve 50. görüntülemede (okunmamış eskisi güncellenir)
create or replace function public.story_views_digest() returns trigger language plpgsql security definer set search_path = public as $$
declare a uuid; n integer;
begin
  select author_id into a from stories where id = new.story_id;
  select count(*) into n from story_views where story_id = new.story_id;
  if n in (1, 10, 50, 200) then
    delete from notifications where user_id = a and type = 'story_views' and ref_id = new.story_id and not read;
    insert into notifications (user_id, actor_id, type, ref_id) values (a, case when n = 1 then new.viewer_id end, 'story_views', new.story_id);
  end if;
  return new;
end $$;
create trigger story_views_digest_trg after insert on public.story_views for each row execute function public.story_views_digest();

create or replace function public.story_react(p_story uuid, p_emoji text) returns void language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if not story_visible(p_story) then raise exception 'Hikâye bulunamadı.'; end if;
  select author_id into a from stories where id = p_story;
  if a = auth.uid() then raise exception 'Kendi hikâyene tepki veremezsin.'; end if;
  if chat_restricted(auth.uid()) then raise exception 'Sohbet özelliklerin kısıtlandı.'; end if;
  if p_emoji is null then delete from story_reactions where story_id = p_story and user_id = auth.uid(); return; end if;
  insert into story_reactions (story_id, user_id, emoji) values (p_story, auth.uid(), p_emoji)
    on conflict (story_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  if not exists (select 1 from notifications where user_id = a and type = 'story_react' and actor_id = auth.uid() and ref_id = p_story) then
    insert into notifications (user_id, actor_id, type, ref_id) values (a, auth.uid(), 'story_react', p_story);
  end if;
end $$;

-- Öne çıkanlar
create or replace function public.create_highlight(p_title text, p_stories uuid[]) returns uuid language plpgsql security definer set search_path = public as $$
declare hid uuid; s uuid;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  if (select count(*) from story_highlights where owner_id = auth.uid()) >= 20 then raise exception 'En fazla 20 öne çıkan oluşturabilirsin.'; end if;
  if not text_is_clean(p_title) then raise exception 'Başlıkta uygunsuz sözcük var.'; end if;
  insert into story_highlights (owner_id, title) values (auth.uid(), btrim(p_title)) returning id into hid;
  foreach s in array coalesce(p_stories, '{}') loop
    if exists (select 1 from stories where id = s and author_id = auth.uid()) then insert into story_highlight_items (highlight_id, story_id) values (hid, s) on conflict do nothing; end if;
  end loop;
  return hid;
end $$;
create or replace function public.highlight_add(p_highlight uuid, p_story uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from story_highlights where id = p_highlight and owner_id = auth.uid()) or not exists (select 1 from stories where id = p_story and author_id = auth.uid()) then raise exception 'Bu işlem yapılamaz.'; end if;
  if (select count(*) from story_highlight_items where highlight_id = p_highlight) >= 100 then raise exception 'Bir öne çıkanda en fazla 100 hikâye olabilir.'; end if;
  insert into story_highlight_items (highlight_id, story_id) values (p_highlight, p_story) on conflict do nothing;
end $$;
create or replace function public.highlight_remove(p_highlight uuid, p_story uuid) returns void language sql security definer set search_path = public as $$
  delete from story_highlight_items where highlight_id = p_highlight and story_id = p_story and exists (select 1 from story_highlights where id = p_highlight and owner_id = auth.uid()) $$;
create or replace function public.delete_highlight(p_highlight uuid) returns void language sql security definer set search_path = public as $$
  delete from story_highlights where id = p_highlight and owner_id = auth.uid() $$;
create or replace function public.author_highlights(p_author uuid) returns table (id uuid, title text, cover_story uuid, cover_path text, cover_kind text, cover_bg text, total integer)
language sql stable security definer set search_path = public as $$
  select h.id, h.title, (array_agg(s.id order by s.created_at desc))[1], (array_agg(s.media_path order by s.created_at desc))[1], (array_agg(s.kind order by s.created_at desc))[1],
         (array_agg(s.bg order by s.created_at desc))[1], count(*)::int
  from story_highlights h join story_highlight_items hi on hi.highlight_id = h.id join stories s on s.id = hi.story_id
  where h.owner_id = p_author and story_visible(s.id) group by h.id, h.title, h.created_at order by h.created_at desc $$;
create or replace function public.highlight_stories(p_highlight uuid)
returns table (id uuid, kind text, body text, bg text, media_path text, ref_id uuid, place text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.kind, s.body, s.bg, s.media_path, s.ref_id, s.place, s.created_at
  from story_highlight_items hi join stories s on s.id = hi.story_id where hi.highlight_id = p_highlight and story_visible(s.id) order by s.created_at $$;

-- Temizlik: 30 günden eski ve öne çıkanlarda olmayan hikâyeler silinir (görsel dosyaları depodan istemci/yönetim ayrıca siler)
create or replace function public.purge_old_stories() returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from stories s where s.expires_at < now() - interval '30 days' and not exists (select 1 from story_highlight_items hi where hi.story_id = s.id);
  get diagnostics n = row_count; return n;
end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('purge-old-stories', '15 3 * * *', 'select public.purge_old_stories()');
  end if;
end $$;

revoke execute on function public.story_visible(uuid,uuid), public.story_media_visible(text), public.create_story(text,text,text,text,uuid,text,text), public.story_tray(),
  public.author_stories(uuid), public.my_story_archive(), public.story_viewers(uuid), public.story_mark_viewed(uuid), public.story_react(uuid,text),
  public.create_highlight(text,uuid[]), public.highlight_add(uuid,uuid), public.highlight_remove(uuid,uuid), public.delete_highlight(uuid),
  public.author_highlights(uuid), public.highlight_stories(uuid), public.purge_old_stories(), public.story_views_digest() from public, anon;
grant execute on function public.story_visible(uuid,uuid), public.story_media_visible(text), public.create_story(text,text,text,text,uuid,text,text), public.story_tray(),
  public.author_stories(uuid), public.my_story_archive(), public.story_viewers(uuid), public.story_mark_viewed(uuid), public.story_react(uuid,text),
  public.create_highlight(text,uuid[]), public.highlight_add(uuid,uuid), public.highlight_remove(uuid,uuid), public.delete_highlight(uuid),
  public.author_highlights(uuid), public.highlight_stories(uuid) to authenticated;
