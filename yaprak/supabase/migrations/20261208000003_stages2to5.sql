-- Aşama 2-5: okuyucu notları, zamanlama, okuma istatistikleri, rozetler, kulüpler, gizlilik, spam koruması

-- ===== Depolama: bölüm görselleri =====
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('chapter-images','chapter-images',true, 5242880, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
drop policy if exists st_read on storage.objects; drop policy if exists st_ins on storage.objects;
drop policy if exists st_upd on storage.objects; drop policy if exists st_del on storage.objects;
create policy st_read on storage.objects for select using (bucket_id in ('covers','avatars','chapter-images'));
create policy st_ins on storage.objects for insert to authenticated with check (bucket_id in ('covers','avatars','chapter-images') and (storage.foldername(name))[1] = auth.uid()::text);
create policy st_upd on storage.objects for update to authenticated using (bucket_id in ('covers','avatars','chapter-images') and (storage.foldername(name))[1] = auth.uid()::text);
create policy st_del on storage.objects for delete to authenticated using (bucket_id in ('covers','avatars','chapter-images') and (storage.foldername(name))[1] = auth.uid()::text);

-- ===== Profil gizliliği =====
alter table public.profiles add column is_private boolean not null default false;
alter table public.profiles add column weekly_goal_minutes int not null default 0 check (weekly_goal_minutes between 0 and 1680);
revoke select (bio) on public.profiles from anon, authenticated;
grant select (is_private) on public.profiles to anon, authenticated;

create or replace function public.get_profile(p_id uuid)
returns table (id uuid, username text, display_name text, bio text, avatar_url text, is_private boolean, followers bigint, following bigint, weekly_goal_minutes int)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name,
    case when not p.is_private or p.id = auth.uid() or exists (select 1 from follows f where f.follower_id = auth.uid() and f.followee_id = p.id) then p.bio end,
    p.avatar_url, p.is_private,
    (select count(*) from follows where followee_id = p.id), (select count(*) from follows where follower_id = p.id),
    case when p.id = auth.uid() then p.weekly_goal_minutes end
  from profiles p where p.id = p_id;
$$;
grant execute on function public.get_profile(uuid) to anon, authenticated;

-- Takipçi/takip listeleri: özel profilde yalnızca ilgili kişiler görür
drop policy if exists fol_read on public.follows;
create policy fol_read on public.follows for select using (
  follower_id = auth.uid() or followee_id = auth.uid()
  or exists (select 1 from profiles p where p.id = follows.followee_id and not p.is_private));

-- ===== Bildirim türleri =====
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in ('follow','book_like','comment','new_chapter','new_book','badge','goal','club'));
alter table public.notifications add column badge_key text;

-- ===== Spam koruması =====
create or replace function public.limit_comments() returns trigger language plpgsql as $$
begin
  if (select count(*) from comments where user_id = new.user_id and created_at > now() - interval '1 minute') >= 5 then
    raise exception 'Çok hızlı yorum yapıyorsun, birkaç saniye bekle.'; end if;
  if (select created_at from profiles where id = new.user_id) > now() - interval '1 day'
     and (select count(*) from comments where user_id = new.user_id and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Yeni hesaplar günde en fazla 30 yorum yapabilir.'; end if;
  return new;
end $$;
create trigger comments_limit before insert on public.comments for each row execute function public.limit_comments();
create or replace function public.limit_books() returns trigger language plpgsql as $$
begin
  if (select count(*) from books where author_id = new.author_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Bir saatte en fazla 5 kitap oluşturabilirsin.'; end if;
  return new;
end $$;
create trigger books_limit before insert on public.books for each row execute function public.limit_books();

-- ===== Bölüm zamanlama ve sıralama =====
alter table public.book_chapters drop constraint book_chapters_status_check;
alter table public.book_chapters add constraint book_chapters_status_check check (status in ('draft','scheduled','published'));
create or replace function public.chapter_before() returns trigger language plpgsql as $$
begin
  new.word_count := case when trim(new.content) = '' then 0 else array_length(regexp_split_to_array(trim(new.content), '\s+'), 1) end;
  if new.status = 'scheduled' and new.scheduled_at is null then raise exception 'Zamanlanmış bölüm için tarih gerekli.'; end if;
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  return new;
end $$;
create or replace function public.publish_due() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update book_chapters set status = 'published' where status = 'scheduled' and scheduled_at <= now();
  get diagnostics n = row_count; return n;
end $$;
grant execute on function public.publish_due() to anon, authenticated;
create or replace function public.move_chapter(p_chapter uuid, p_dir int) returns void language plpgsql as $$
declare c book_chapters%rowtype; o book_chapters%rowtype;
begin
  select * into c from book_chapters where id = p_chapter;
  if not found then return; end if;
  select * into o from book_chapters where book_id = c.book_id and position = c.position + sign(p_dir)::int;
  if not found then return; end if;
  update book_chapters set position = case id when c.id then o.position else c.position end where id in (c.id, o.id);
end $$;
grant execute on function public.move_chapter(uuid, int) to authenticated;
do $$ begin
  begin create extension if not exists pg_cron; perform cron.schedule('yaprak-publish-due', '* * * * *', 'select public.publish_due()');
  exception when others then raise notice 'pg_cron kurulamadı; zamanlanmış bölümler uygulama açıldığında yayımlanır (%).', sqlerrm; end;
end $$;

-- ===== Yer imi, vurgu, not =====
create table public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  chapter_id uuid not null references public.book_chapters(id) on delete cascade,
  para_index int not null check (para_index >= 0),
  label text check (char_length(label) <= 200),
  created_at timestamptz not null default now(),
  unique (user_id, chapter_id, para_index)
);
create table public.highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  chapter_id uuid not null references public.book_chapters(id) on delete cascade,
  para_index int not null check (para_index >= 0),
  quote text not null check (char_length(quote) between 1 and 2000),
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  unique (user_id, chapter_id, para_index)
);
alter table public.bookmarks enable row level security; alter table public.highlights enable row level security;
create policy bm_all on public.bookmarks for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from book_chapters c where c.id = chapter_id and c.book_id = bookmarks.book_id and c.status = 'published'));
create policy hl_all on public.highlights for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from book_chapters c where c.id = chapter_id and c.book_id = highlights.book_id and c.status = 'published'));

-- ===== Okuma süresi, seri, hedef =====
create table public.reading_days (
  user_id uuid references public.profiles(id) on delete cascade,
  day date not null default current_date,
  seconds int not null default 0 check (seconds >= 0),
  primary key (user_id, day)
);
alter table public.reading_days enable row level security;
create policy rd_read on public.reading_days for select using (user_id = auth.uid());

create or replace function public.reader_streak(p_user uuid) returns int language sql stable security definer set search_path = public as $$
  with d as (select day from reading_days where user_id = p_user and seconds >= 60 and day <= current_date),
  s as (select day, day - (row_number() over (order by day))::int as grp from d)
  select count(*)::int from s where grp = (select grp from s where day >= current_date - 1 order by day desc limit 1);
$$;

create or replace function public.log_reading(p_seconds int) returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); goal int; wk int; sec int := least(greatest(p_seconds, 0), 120);
begin
  if me is null or sec = 0 then return; end if;
  insert into reading_days(user_id, day, seconds) values (me, current_date, sec)
    on conflict (user_id, day) do update set seconds = least(reading_days.seconds + sec, 43200);
  select weekly_goal_minutes into goal from profiles where id = me;
  if goal > 0 then
    select coalesce(sum(seconds), 0) into wk from reading_days where user_id = me and day >= date_trunc('week', current_date)::date;
    if wk >= goal * 60 and not exists (select 1 from notifications where user_id = me and type = 'goal' and created_at >= date_trunc('week', now())) then
      insert into notifications(user_id, type) values (me, 'goal');
    end if;
  end if;
end $$;
grant execute on function public.log_reading(int) to authenticated;

create or replace function public.reader_stats() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'total_seconds', (select coalesce(sum(seconds), 0) from reading_days where user_id = auth.uid()),
    'books_completed', (select count(*) from reading_progress where user_id = auth.uid() and completed),
    'chapters_read', (select count(*) from chapter_reads where user_id = auth.uid()),
    'week_seconds', (select coalesce(sum(seconds), 0) from reading_days where user_id = auth.uid() and day >= date_trunc('week', current_date)::date),
    'streak', public.reader_streak(auth.uid()),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', g::date, 'seconds', coalesce(r.seconds, 0)) order by g), '[]'::jsonb)
              from generate_series(current_date - 13, current_date, interval '1 day') g
              left join reading_days r on r.user_id = auth.uid() and r.day = g::date));
$$;
grant execute on function public.reader_stats() to authenticated;

-- ===== Yazar istatistikleri =====
create or replace function public.author_stats(p_days int default 7) returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id),
  mybooks as (select b.* from books b, me where b.author_id = me.id),
  span as (select greatest(least(p_days, 365), 1) as n)
  select jsonb_build_object(
    'reads_in_range', (select count(*) from chapter_reads r where r.book_id in (select id from mybooks) and r.first_read_at >= current_date - (select n from span) + 1),
    'reads_today', (select count(*) from chapter_reads r where r.book_id in (select id from mybooks) and r.first_read_at >= current_date),
    'reads_week', (select count(*) from chapter_reads r where r.book_id in (select id from mybooks) and r.first_read_at >= current_date - 6),
    'reads_month', (select count(*) from chapter_reads r where r.book_id in (select id from mybooks) and r.first_read_at >= current_date - 29),
    'daily_reads', (select coalesce(jsonb_agg(jsonb_build_object('day', g::date, 'n', (select count(*) from chapter_reads r where r.book_id in (select id from mybooks) and r.first_read_at::date = g::date)) order by g), '[]'::jsonb)
                    from generate_series(current_date - ((select n from span) - 1), current_date, interval '1 day') g),
    'daily_followers', (select coalesce(jsonb_agg(jsonb_build_object('day', g::date, 'n', (select count(*) from follows f, me where f.followee_id = me.id and f.created_at::date = g::date)) order by g), '[]'::jsonb)
                    from generate_series(current_date - ((select n from span) - 1), current_date, interval '1 day') g),
    'followers', (select count(*) from follows f, me where f.followee_id = me.id),
    'likes', (select coalesce(sum(like_count), 0) from mybooks),
    'comments', (select coalesce(sum(comment_count), 0) from mybooks),
    'shelf_adds', (select count(*) from shelf_books s where s.book_id in (select id from mybooks)),
    'top_book', (select jsonb_build_object('id', id, 'title', title, 'reads', read_count) from mybooks order by read_count desc limit 1),
    'top_chapters', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select jsonb_build_object('id', c.id, 'title', c.title, 'book', b.title, 'reads', c.read_count) x
        from book_chapters c join mybooks b on b.id = c.book_id where c.status = 'published' order by c.read_count desc limit 5) t),
    'completion', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select jsonb_build_object('id', b.id, 'title', b.title,
          'readers', (select count(distinct user_id) from chapter_reads r where r.book_id = b.id),
          'completed', (select count(*) from reading_progress p where p.book_id = b.id and p.completed)) x
        from mybooks b) t));
$$;
grant execute on function public.author_stats(int) to authenticated;

-- ===== Rozetler =====
create table public.badges (key text primary key, kind text not null check (kind in ('reader','writer')), name text not null, description text not null, sort int not null default 0);
create table public.user_badges (user_id uuid references public.profiles(id) on delete cascade, badge_key text references public.badges(key), earned_at timestamptz not null default now(), primary key (user_id, badge_key));
alter table public.badges enable row level security; alter table public.user_badges enable row level security;
create policy badges_read on public.badges for select using (true);
create policy ub_read on public.user_badges for select using (user_id = auth.uid() or not exists (select 1 from profiles p where p.id = user_id and p.is_private));
insert into public.badges(key, kind, name, description, sort) values
 ('first_book','writer','İlk Kitabım','İlk kitabını yayımladın.',1),
 ('first_chapter','writer','İlk Bölümüm','İlk bölümünü yayımladın.',2),
 ('reads_100','writer','İlk 100 Okunma','Kitapların toplam 100 okunmaya ulaştı.',3),
 ('reads_1000','writer','1.000 Okunma','Kitapların toplam 1.000 okunmaya ulaştı.',4),
 ('reads_10000','writer','10.000 Okunma','Kitapların toplam 10.000 okunmaya ulaştı.',5),
 ('followers_100','writer','İlk 100 Takipçi','100 takipçiye ulaştın.',6),
 ('active_writer','writer','Aktif Yazar','Son 30 günde 10 bölüm yayımladın.',7),
 ('club_founder','writer','Okuma Kulübü Kurucusu','Bir okuma kulübü kurdun.',8),
 ('first_finish','reader','İlk Kitabı Bitirdim','İlk kitabını sonuna kadar okudun.',9),
 ('regular_reader','reader','Düzenli Okuyucu','7 gün üst üste okudun.',10),
 ('finished_10','reader','10 Kitap Tamamladı','10 kitabı bitirdin.',11);

create or replace function public.award_badges() returns setof text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k text; reads bigint;
begin
  if me is null then return; end if;
  select coalesce(sum(read_count), 0) into reads from books where author_id = me;
  for k in
    select key from (values
      ('first_book', exists (select 1 from books where author_id = me and visibility = 'published')),
      ('first_chapter', exists (select 1 from book_chapters c join books b on b.id = c.book_id where b.author_id = me and c.status = 'published')),
      ('reads_100', reads >= 100), ('reads_1000', reads >= 1000), ('reads_10000', reads >= 10000),
      ('followers_100', (select count(*) from follows where followee_id = me) >= 100),
      ('active_writer', (select count(*) from book_chapters c join books b on b.id = c.book_id where b.author_id = me and c.status = 'published' and c.published_at > now() - interval '30 days') >= 10),
      ('club_founder', exists (select 1 from reading_groups where owner_id = me)),
      ('first_finish', exists (select 1 from reading_progress where user_id = me and completed)),
      ('regular_reader', public.reader_streak(me) >= 7),
      ('finished_10', (select count(*) from reading_progress where user_id = me and completed) >= 10)
    ) v(key, ok) where ok
  loop
    insert into user_badges(user_id, badge_key) values (me, k) on conflict do nothing;
    if found then insert into notifications(user_id, type, badge_key) values (me, 'badge', k); return next k; end if;
  end loop;
end $$;
grant execute on function public.award_badges() to authenticated;

-- ===== Okuma kulüpleri =====
create table public.reading_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 3 and 60),
  description text not null default '' check (char_length(description) <= 1000),
  is_public boolean not null default true,
  invite_code text not null default substr(md5(random()::text || clock_timestamp()::text), 1, 8) unique,
  book_id uuid references public.books(id) on delete set null,
  weekly_goal text check (char_length(weekly_goal) <= 100),
  member_count int not null default 0,
  created_at timestamptz not null default now()
);
create table public.group_members (
  group_id uuid references public.reading_groups(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create table public.group_events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.reading_groups(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 100),
  description text default '' check (char_length(description) <= 500),
  starts_at timestamptz not null,
  created_by uuid not null references public.profiles(id) on delete cascade
);
create table public.group_posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.reading_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index group_posts_idx on public.group_posts(group_id, created_at desc);
alter table public.reading_groups enable row level security; alter table public.group_members enable row level security;
alter table public.group_events enable row level security; alter table public.group_posts enable row level security;

create or replace function public.is_group_member(g uuid, u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = u); $$;
create or replace function public.is_group_admin(g uuid, u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = u and role in ('owner','admin')); $$;

create policy g_read on public.reading_groups for select using (is_public or public.is_group_member(id, auth.uid()));
create policy g_ins on public.reading_groups for insert with check (owner_id = auth.uid() and member_count = 0
  and (select count(*) from reading_groups where owner_id = auth.uid()) < 10);
create policy g_upd on public.reading_groups for update using (public.is_group_admin(id, auth.uid())) with check (public.is_group_admin(id, auth.uid()));
create policy g_del on public.reading_groups for delete using (owner_id = auth.uid());
create policy gm_read on public.group_members for select using (public.is_group_member(group_id, auth.uid()) or exists (select 1 from reading_groups g where g.id = group_id and g.is_public));
create policy gm_leave on public.group_members for delete using ((user_id = auth.uid() and role <> 'owner') or (public.is_group_admin(group_id, auth.uid()) and role = 'member'));
create policy ge_read on public.group_events for select using (public.is_group_member(group_id, auth.uid()) or exists (select 1 from reading_groups g where g.id = group_id and g.is_public));
create policy ge_ins on public.group_events for insert with check (created_by = auth.uid() and public.is_group_admin(group_id, auth.uid()));
create policy ge_del on public.group_events for delete using (public.is_group_admin(group_id, auth.uid()));
create policy gp_read on public.group_posts for select using (public.is_group_member(group_id, auth.uid()));
create policy gp_ins on public.group_posts for insert with check (user_id = auth.uid() and public.is_group_member(group_id, auth.uid()));
create policy gp_del on public.group_posts for delete using (user_id = auth.uid() or public.is_group_admin(group_id, auth.uid()));
revoke select on public.reading_groups from anon, authenticated;
grant select (id, owner_id, name, description, is_public, book_id, weekly_goal, member_count, created_at) on public.reading_groups to anon, authenticated;

create or replace function public.group_after_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into group_members(group_id, user_id, role) values (new.id, new.owner_id, 'owner'); return null; end $$;
create trigger group_owner_member after insert on public.reading_groups for each row execute function public.group_after_insert();
create or replace function public.group_count() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update reading_groups set member_count = (select count(*) from group_members where group_id = coalesce(new.group_id, old.group_id)) where id = coalesce(new.group_id, old.group_id);
  return null;
end $$;
create trigger group_members_count after insert or delete on public.group_members for each row execute function public.group_count();

create or replace function public.join_club(p_group uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'oturum gerekli'; end if;
  if not exists (select 1 from reading_groups where id = p_group and is_public) then raise exception 'Bu kulüp davetle katılımlıdır.'; end if;
  insert into group_members(group_id, user_id) values (p_group, auth.uid()) on conflict do nothing;
end $$;
create or replace function public.join_club_by_code(p_code text) returns uuid language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'oturum gerekli'; end if;
  select id into g from reading_groups where invite_code = lower(trim(p_code));
  if g is null then raise exception 'Davet kodu geçersiz.'; end if;
  insert into group_members(group_id, user_id) values (g, auth.uid()) on conflict do nothing;
  return g;
end $$;
create or replace function public.club_invite_code(p_group uuid) returns text language sql stable security definer set search_path = public as $$
  select invite_code from reading_groups where id = p_group and public.is_group_admin(id, auth.uid()); $$;
create or replace function public.set_member_role(p_group uuid, p_user uuid, p_role text) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_role not in ('admin','member') then raise exception 'geçersiz rol'; end if;
  if not exists (select 1 from reading_groups where id = p_group and owner_id = auth.uid()) then raise exception 'Yalnızca kulüp sahibi yönetici atayabilir.'; end if;
  update group_members set role = p_role where group_id = p_group and user_id = p_user and role <> 'owner';
end $$;
grant execute on function public.join_club(uuid), public.join_club_by_code(text), public.club_invite_code(uuid), public.set_member_role(uuid, uuid, text) to authenticated;

-- ===== İzinler =====
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.badges, public.user_badges to anon;
revoke select on public.profiles from authenticated, anon;
grant select (id, username, display_name, avatar_url, role, suspended, created_at, is_private) on public.profiles to anon, authenticated;
revoke select on public.reading_groups from authenticated, anon;
grant select (id, owner_id, name, description, is_public, book_id, weekly_goal, member_count, created_at) on public.reading_groups to anon, authenticated;
revoke execute on function public.group_after_insert(), public.group_count(), public.limit_comments(), public.limit_books() from public, anon, authenticated;
