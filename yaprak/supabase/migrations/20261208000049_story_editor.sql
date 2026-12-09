-- m49: hikâye düzenleyici verisi (yazı katmanları, etiketler), yeni kitleler, şikâyet türleri
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden','beta_invite','beta_note','appeal_result',
   'support_reply','support_new','dm','group_reply','group_announce','friend_request','friend_accept','sanction','story_views','story_react','follow_request','follow_accept','mention'));
create or replace function public.notif_type_on(p_user uuid, p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_type in ('support_reply','support_new','appeal_result','sanction') then true else coalesce((
    select case
      when p_type in ('follow','follow_request','follow_accept') then t_follows when p_type in ('book_like','story_react','story_views') then t_likes
      when p_type in ('comment','post_comment','mention') then t_comments when p_type in ('new_chapter','new_book') then t_chapters
      when p_type = 'dm' then t_messages when p_type in ('friend_request','friend_accept') then t_friends
      when p_type in ('group_reply','group_announce') then t_groups else t_reading end
    from notif_prefs where user_id = p_user), true) end $$;

alter table public.reports drop constraint reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in
  ('book','chapter','comment','user','post','quote','chat_group','group_message','dm_message','group_admin','story','post_comment'));

alter table public.stories add column overlays jsonb not null default '[]'::jsonb check (jsonb_typeof(overlays) = 'array' and jsonb_array_length(overlays) <= 6 and pg_column_size(overlays) < 3000);
alter table public.stories add column tags jsonb not null default '[]'::jsonb check (jsonb_typeof(tags) = 'array' and jsonb_array_length(tags) <= 5 and pg_column_size(tags) < 1500);
alter table public.stories drop constraint stories_audience_check;
alter table public.stories add constraint stories_audience_check check (audience in ('everyone','followers','friends','close_friends','selected'));

create table public.close_friends (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, friend_id), check (owner_id <> friend_id));
create index close_friends_friend_idx on public.close_friends (friend_id);
create table public.story_selected (
  story_id uuid not null references public.stories(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (story_id, user_id));
create index story_selected_user_idx on public.story_selected (user_id);
create table public.story_hidden_from (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  hidden_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, hidden_id), check (owner_id <> hidden_id));
create index story_hidden_from_hidden_idx on public.story_hidden_from (hidden_id);
alter table public.close_friends enable row level security;
alter table public.story_selected enable row level security;
alter table public.story_hidden_from enable row level security;
create policy cf_own on public.close_friends for select using (owner_id = auth.uid());
create policy sh_own2 on public.story_hidden_from for select using (owner_id = auth.uid());
revoke all on public.close_friends, public.story_selected, public.story_hidden_from from anon, authenticated;
grant select on public.close_friends, public.story_hidden_from to authenticated;

create or replace function public.story_visible(p_story uuid, p_viewer uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from stories st where st.id = p_story and p_viewer is not null and (
    st.author_id = p_viewer
    or (not is_blocked_pair(st.author_id, p_viewer)
        and not exists (select 1 from profiles pr where pr.id = st.author_id and pr.suspended)
        and not exists (select 1 from story_hidden_from h where h.owner_id = st.author_id and h.hidden_id = p_viewer)
        and (st.expires_at > now() or exists (select 1 from story_highlight_items hi where hi.story_id = st.id))
        and (case st.audience
          when 'close_friends' then exists (select 1 from close_friends c where c.owner_id = st.author_id and c.friend_id = p_viewer)
          when 'selected' then exists (select 1 from story_selected s where s.story_id = st.id and s.user_id = p_viewer)
          else can_see_private(st.author_id, p_viewer) and (st.audience = 'everyone'
             or (st.audience = 'followers' and (exists (select 1 from follows f where f.follower_id = p_viewer and f.followee_id = st.author_id) or are_friends(p_viewer, st.author_id)))
             or (st.audience = 'friends' and are_friends(p_viewer, st.author_id))) end)))) $$;

create or replace function public.set_close_friend(p_friend uuid, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_friend = auth.uid() then raise exception 'Geçersiz işlem.'; end if;
  if p_on then
    if is_blocked_pair(auth.uid(), p_friend) then raise exception 'Bu kullanıcı eklenemez.'; end if;
    if (select count(*) from close_friends where owner_id = auth.uid()) >= 500 then raise exception 'Yakın arkadaş listesi dolu (500).'; end if;
    insert into close_friends (owner_id, friend_id) values (auth.uid(), p_friend) on conflict do nothing;
  else delete from close_friends where owner_id = auth.uid() and friend_id = p_friend; end if;
end $$;
create or replace function public.my_close_friends() returns table (user_id uuid, username text, display_name text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select c.friend_id, p.username, p.display_name, p.avatar_url from close_friends c join profiles p on p.id = c.friend_id where c.owner_id = auth.uid() order by c.created_at desc $$;
create or replace function public.hide_stories_from(p_user uuid, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_user = auth.uid() then raise exception 'Geçersiz işlem.'; end if;
  if p_on then insert into story_hidden_from (owner_id, hidden_id) values (auth.uid(), p_user) on conflict do nothing;
  else delete from story_hidden_from where owner_id = auth.uid() and hidden_id = p_user; end if;
end $$;
create or replace function public.my_story_hidden() returns table (user_id uuid, username text, display_name text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select h.hidden_id, p.username, p.display_name, p.avatar_url from story_hidden_from h join profiles p on p.id = h.hidden_id where h.owner_id = auth.uid() order by h.created_at desc $$;

drop function public.create_story(text,text,text,text,uuid,text,text);
create or replace function public.create_story(p_kind text, p_body text, p_bg text, p_media text, p_ref uuid, p_place text, p_audience text, p_overlays jsonb default '[]', p_tags jsonb default '[]', p_selected uuid[] default '{}') returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sid uuid; v text := btrim(coalesce(p_body, '')); acc_new boolean; o jsonb; t jsonb; ov jsonb := '[]'; tg jsonb := '[]'; lbl text; u uuid; tid uuid;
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
  if coalesce(jsonb_typeof(p_overlays), 'array') <> 'array' or coalesce(jsonb_typeof(p_tags), 'array') <> 'array' then raise exception 'Geçersiz hikâye verisi.'; end if;
  for o in select * from jsonb_array_elements(coalesce(p_overlays, '[]')) loop
    lbl := btrim(coalesce(o->>'t', ''));
    if char_length(lbl) not between 1 and 100 then raise exception 'Yazı katmanı 1-100 karakter olmalı.'; end if;
    if not text_is_clean(lbl) then raise exception 'Metinde uygunsuz sözcük var.'; end if;
    if acc_new and lbl ~* '(https?://|www\.)' then raise exception 'Yeni hesaplar hikâyede bağlantı paylaşamaz.'; end if;
    ov := ov || jsonb_build_object('t', lbl, 'x', least(greatest(coalesce((o->>'x')::numeric, 0.5), 0), 1), 'y', least(greatest(coalesce((o->>'y')::numeric, 0.5), 0), 1),
      's', least(greatest(coalesce((o->>'s')::numeric, 0.06), 0.03), 0.15), 'c', case when (o->>'c') ~ '^#[0-9a-fA-F]{6}$' then o->>'c' else '#FFFFFF' end);
  end loop;
  for t in select * from jsonb_array_elements(coalesce(p_tags, '[]')) loop
    tid := (t->>'id')::uuid;
    if t->>'type' = 'user' then
      select username into lbl from profiles where id = tid and not suspended;
      if lbl is null or is_blocked_pair(me, tid) then raise exception 'Etiketlenen kullanıcı bulunamadı.'; end if;
      tg := tg || jsonb_build_object('type', 'user', 'id', tid, 'label', lbl);
    elsif t->>'type' = 'book' then
      select title into lbl from books where id = tid and visibility = 'published';
      if lbl is null then raise exception 'Etiketlenen kitap bulunamadı.'; end if;
      tg := tg || jsonb_build_object('type', 'book', 'id', tid, 'label', left(lbl, 60));
    else raise exception 'Geçersiz etiket.'; end if;
  end loop;
  if p_audience = 'selected' and coalesce(array_length(p_selected, 1), 0) not between 1 and 50 then raise exception '"Seçtiğim kişiler" için 1-50 kişi seç.'; end if;
  insert into stories (author_id, kind, body, bg, media_path, ref_id, place, audience, overlays, tags)
    values (me, p_kind, v, nullif(p_bg, ''), case when p_kind = 'image' then p_media end, case when p_kind in ('book','quote','post') then p_ref end, nullif(btrim(p_place), ''), p_audience, ov, tg) returning id into sid;
  if p_audience = 'selected' then
    insert into story_selected (story_id, user_id) select sid, x from unnest(p_selected) x where x <> me and exists (select 1 from profiles where id = x and not suspended) and not is_blocked_pair(me, x) on conflict do nothing;
  end if;
  for t in select * from jsonb_array_elements(tg) loop
    if t->>'type' = 'user' and (t->>'id')::uuid <> me then insert into notifications (user_id, actor_id, type, ref_id) values ((t->>'id')::uuid, me, 'mention', sid); end if;
  end loop;
  return sid;
end $$;

drop function public.author_stories(uuid);
create function public.author_stories(p_author uuid)
returns table (id uuid, kind text, body text, bg text, media_path text, ref_id uuid, place text, audience text, created_at timestamptz, expires_at timestamptz, seen boolean, my_reaction text, views bigint, reactions bigint, overlays jsonb, tags jsonb)
language sql stable security definer set search_path = public as $$
  select s.id, s.kind, s.body, s.bg, s.media_path, s.ref_id, s.place, s.audience, s.created_at, s.expires_at,
    exists (select 1 from story_views v where v.story_id = s.id and v.viewer_id = auth.uid()),
    (select emoji from story_reactions r where r.story_id = s.id and r.user_id = auth.uid()),
    case when s.author_id = auth.uid() then (select count(*) from story_views v where v.story_id = s.id) end,
    case when s.author_id = auth.uid() then (select count(*) from story_reactions r where r.story_id = s.id) end,
    s.overlays, s.tags
  from stories s where s.author_id = p_author and s.expires_at > now() and story_visible(s.id) order by s.created_at $$;
drop function public.highlight_stories(uuid);
create function public.highlight_stories(p_highlight uuid)
returns table (id uuid, kind text, body text, bg text, media_path text, ref_id uuid, place text, created_at timestamptz, overlays jsonb, tags jsonb)
language sql stable security definer set search_path = public as $$
  select s.id, s.kind, s.body, s.bg, s.media_path, s.ref_id, s.place, s.created_at, s.overlays, s.tags
  from story_highlight_items hi join stories s on s.id = hi.story_id where hi.highlight_id = p_highlight and story_visible(s.id) order by s.created_at $$;

-- Tepsi: hedeflenen kitle (yakın arkadaş / seçili kişiler) takip etmese de görür
create or replace function public.story_tray()
returns table (author_id uuid, username text, display_name text, avatar_url text, total integer, unseen integer, latest_at timestamptz, is_me boolean)
language sql stable security definer set search_path = public as $$
  select s.author_id, p.username, p.display_name, p.avatar_url, count(*)::int,
         (count(*) filter (where not exists (select 1 from story_views v where v.story_id = s.id and v.viewer_id = auth.uid())))::int,
         max(s.created_at), s.author_id = auth.uid()
  from stories s join profiles p on p.id = s.author_id
  where auth.uid() is not null and s.expires_at > now() and story_visible(s.id)
    and not exists (select 1 from muted_users mu where mu.muter_id = auth.uid() and mu.muted_id = s.author_id)
    and (s.author_id = auth.uid() or s.audience in ('close_friends','selected') or exists (select 1 from follows f where f.follower_id = auth.uid() and f.followee_id = s.author_id) or are_friends(auth.uid(), s.author_id))
  group by s.author_id, p.username, p.display_name, p.avatar_url
  order by (s.author_id = auth.uid()) desc, (count(*) filter (where not exists (select 1 from story_views v where v.story_id = s.id and v.viewer_id = auth.uid())) > 0) desc, max(s.created_at) desc limit 60 $$;

create or replace function public.reports_prepare() returns trigger language plpgsql security definer set search_path = public as $$
declare m record; g record; st stories%rowtype; pc record; un text;
begin
  if new.target_type = 'dm_message' then
    select * into m from messages where id = new.target_id;
    if not found or auth.uid() is distinct from new.reporter_id or new.reporter_id not in (m.sender_id, m.recipient_id) or m.sender_id = new.reporter_id then
      raise exception 'Bu mesajı bildiremezsin.'; end if;
    select username into un from profiles where id = m.sender_id;
    new.subject_user := m.sender_id;
    new.evidence := left('@' || un || ': ' || case when m.kind = 'text' then m.body else '[' || m.kind || '] ' || m.body end, 1000);
  elsif new.target_type = 'group_message' then
    select * into g from chat_group_messages where id = new.target_id;
    if not found or auth.uid() is distinct from new.reporter_id or not is_chat_member(g.group_id, new.reporter_id) or g.sender_id = new.reporter_id then
      raise exception 'Bu mesajı bildiremezsin.'; end if;
    select username into un from profiles where id = g.sender_id;
    new.subject_user := g.sender_id;
    new.evidence := left('@' || un || ': ' || case when g.kind in ('text','announcement') then g.body else '[' || g.kind || '] ' || g.body end, 1000);
  elsif new.target_type = 'story' then
    select * into st from stories where id = new.target_id;
    if not found or auth.uid() is distinct from new.reporter_id or st.author_id = new.reporter_id or not story_visible(new.target_id, new.reporter_id) then
      raise exception 'Bu hikâyeyi bildiremezsin.'; end if;
    select username into un from profiles where id = st.author_id;
    new.subject_user := st.author_id;
    new.evidence := left('@' || un || ' [' || st.kind || '] ' || st.body || ' ' || coalesce((select string_agg(o->>'t', ' ') from jsonb_array_elements(st.overlays) o), ''), 1000);
  elsif new.target_type = 'post_comment' then
    select * into pc from post_comments where id = new.target_id;
    if not found or auth.uid() is distinct from new.reporter_id or pc.user_id = new.reporter_id or is_blocked_pair(new.reporter_id, pc.user_id) then
      raise exception 'Bu yorumu bildiremezsin.'; end if;
    select username into un from profiles where id = pc.user_id;
    new.subject_user := pc.user_id;
    new.evidence := left('@' || un || ': ' || pc.body, 1000);
  elsif new.target_type in ('user','group_admin') then new.subject_user := new.target_id;
  elsif new.target_type = 'chat_group' then select owner_id into new.subject_user from chat_groups where id = new.target_id;
  end if;
  return new;
end $$;
create or replace function public.admin_reports(p_status text default 'open')
returns table (id uuid, target_type text, target_id uuid, reason text, status text, created_at timestamptz, reporter text, summary text, book_id uuid, owner_id uuid, owner_name text, same_target bigint, evidence text, subject_count bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_staff();
  return query
  select r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at, rp.username,
    case r.target_type when 'book' then b.title when 'chapter' then c.title when 'comment' then left(m.body, 200) when 'post' then left(po.body, 200) when 'quote' then left(q.body, 200)
      when 'chat_group' then cg.name when 'group_message' then left(coalesce(r.evidence, gm.body), 200) when 'dm_message' then left(r.evidence, 200) when 'story' then left(r.evidence, 200) when 'post_comment' then left(r.evidence, 200) else u.username end,
    case r.target_type when 'book' then b.id when 'chapter' then c.book_id when 'comment' then m.book_id when 'post' then po.book_id when 'quote' then q.book_id else null end,
    coalesce(r.subject_user, case r.target_type when 'book' then b.author_id when 'chapter' then cb.author_id when 'comment' then m.user_id when 'post' then po.author_id when 'quote' then q.user_id else u.id end),
    op.username,
    (select count(*) from reports x where x.target_type = r.target_type and x.target_id = r.target_id),
    r.evidence,
    (select count(distinct x.reporter_id) from reports x where r.subject_user is not null and x.subject_user = r.subject_user and x.created_at > now() - interval '30 days')
  from reports r
  join profiles rp on rp.id = r.reporter_id
  left join books b on r.target_type = 'book' and b.id = r.target_id
  left join book_chapters c on r.target_type = 'chapter' and c.id = r.target_id
  left join books cb on cb.id = c.book_id
  left join comments m on r.target_type = 'comment' and m.id = r.target_id
  left join posts po on r.target_type = 'post' and po.id = r.target_id
  left join quotes q on r.target_type = 'quote' and q.id = r.target_id
  left join chat_groups cg on r.target_type = 'chat_group' and cg.id = r.target_id
  left join chat_group_messages gm on r.target_type = 'group_message' and gm.id = r.target_id
  left join profiles u on r.target_type in ('user','group_admin') and u.id = r.target_id
  left join profiles op on op.id = coalesce(r.subject_user, case r.target_type when 'book' then b.author_id when 'chapter' then cb.author_id when 'comment' then m.user_id when 'post' then po.author_id when 'quote' then q.user_id else u.id end)
  where p_status = 'all' or r.status = p_status
  order by r.created_at desc limit 100;
end $$;
create or replace function public.admin_act(p_report uuid, p_action text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r reports%rowtype; gid uuid;
begin
  perform public.require_staff();
  if p_action not in ('dismiss','resolve','remove') then raise exception 'Geçersiz işlem.'; end if;
  select * into r from reports where id = p_report;
  if not found then raise exception 'Bildirim bulunamadı.'; end if;
  if p_action = 'remove' then
    if r.target_type = 'book' then update books set visibility = 'removed' where id = r.target_id;
    elsif r.target_type = 'chapter' then update book_chapters set status = 'draft' where id = r.target_id;
    elsif r.target_type = 'comment' then delete from comments where id = r.target_id;
    elsif r.target_type = 'post' then delete from posts where id = r.target_id;
    elsif r.target_type = 'quote' then delete from quotes where id = r.target_id;
    elsif r.target_type = 'group_message' then delete from chat_group_messages where id = r.target_id;
    elsif r.target_type = 'story' then delete from stories where id = r.target_id;
    elsif r.target_type = 'post_comment' then delete from post_comments where id = r.target_id;
    elsif r.target_type = 'chat_group' then
      update chat_groups set status = 'closed' where id = r.target_id and not official;
      if not found then raise exception 'Resmi oda kapatılamaz.'; end if;
    elsif r.target_type = 'group_admin' then -- yönetici yetkisini al (grup: delil alanındaki kimlik)
      if r.evidence ~ '^grup:[0-9a-f-]{36}$' then gid := substr(r.evidence, 6)::uuid;
        update chat_group_members set role = 'member' where group_id = gid and user_id = r.target_id and role in ('admin','moderator');
      else raise exception 'Grup bilgisi eksik; kullanıcıyı elle yönet.'; end if;
    elsif r.target_type = 'user' then
      if r.target_id = auth.uid() then raise exception 'Kendini askıya alamazsın.'; end if;
      if (select role from profiles where id = r.target_id) = 'admin' then raise exception 'Yönetici askıya alınamaz.'; end if;
      update profiles set suspended = true where id = r.target_id;
    end if;
  end if;
  update reports set status = case when p_action = 'dismiss' then 'dismissed' else 'resolved' end
   where target_type = r.target_type and target_id = r.target_id and status = 'open';
  perform public.admin_log_action('report_' || p_action, r.target_type, r.target_id, p_note);
end $$;

revoke execute on function public.set_close_friend(uuid,boolean), public.my_close_friends(), public.hide_stories_from(uuid,boolean), public.my_story_hidden(),
  public.create_story(text,text,text,text,uuid,text,text,jsonb,jsonb,uuid[]), public.author_stories(uuid), public.highlight_stories(uuid), public.story_tray(),
  public.admin_reports(text), public.admin_act(uuid,text,text) from public, anon;
grant execute on function public.set_close_friend(uuid,boolean), public.my_close_friends(), public.hide_stories_from(uuid,boolean), public.my_story_hidden(),
  public.create_story(text,text,text,text,uuid,text,text,jsonb,jsonb,uuid[]), public.author_stories(uuid), public.highlight_stories(uuid), public.story_tray(),
  public.admin_reports(text), public.admin_act(uuid,text,text) to authenticated;
