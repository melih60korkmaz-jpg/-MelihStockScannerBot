-- Yaprak 2.0 / Aşama 1: okuma hedefleri, seri, alıntılar, yıllık özet, yeni rozetler
-- Seri yalnızca gerçek okuma süresinden hesaplanır (reading_days.seconds >= 60); log_reading duvar saati ile sınırlandırıldı.

alter table public.profiles add column if not exists daily_goal_minutes int not null default 0 check (daily_goal_minutes between 0 and 1440);
alter table public.profiles add column if not exists monthly_book_goal int not null default 0 check (monthly_book_goal between 0 and 60);
alter table public.profiles add column if not exists notify_goals boolean not null default true;
alter table public.profiles add column if not exists garden_public boolean not null default true;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden'));
alter table public.notifications add column if not exists ref_id uuid;

-- ===== Seri yardımcıları (yalnızca içeriden çağrılır) =====
create or replace function public.longest_streak(p_user uuid, p_from date default null, p_to date default null) returns int
language sql stable security definer set search_path = public as $$
  with d as (select day from reading_days where user_id = p_user and seconds >= 60
             and (p_from is null or day >= p_from) and (p_to is null or day <= p_to)),
  s as (select day - (row_number() over (order by day))::int as grp from d)
  select coalesce(max(c), 0)::int from (select count(*) c from s group by grp) t;
$$;
revoke execute on function public.longest_streak(uuid, date, date) from public, anon, authenticated;
revoke execute on function public.reader_streak(uuid) from public, anon, authenticated;

-- Duvar saati sınırı: bir kullanıcı gerçekte geçen süreden fazla okuma süresi yazamaz.
create table if not exists public.reading_log_state (user_id uuid primary key references public.profiles(id) on delete cascade, last_at timestamptz not null default now());
alter table public.reading_log_state enable row level security;   -- politika yok: yalnızca RPC erişir

create or replace function public.log_reading(p_seconds int) returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); st reading_log_state%rowtype; elapsed int; sec int; prof profiles%rowtype; wk int; dy int;
begin
  if me is null then return; end if;
  select * into st from reading_log_state where user_id = me;
  elapsed := case when st.user_id is null then 30 else least(ceil(extract(epoch from (now() - st.last_at)))::int + 2, 120) end;
  sec := least(greatest(p_seconds, 0), 120, elapsed);
  insert into reading_log_state(user_id, last_at) values (me, now()) on conflict (user_id) do update set last_at = now();
  if sec <= 0 then return; end if;
  insert into reading_days(user_id, day, seconds) values (me, current_date, sec)
    on conflict (user_id, day) do update set seconds = least(reading_days.seconds + sec, 43200);
  select * into prof from profiles where id = me;
  if prof.notify_goals then
    if prof.weekly_goal_minutes > 0 then
      select coalesce(sum(seconds), 0) into wk from reading_days where user_id = me and day >= date_trunc('week', current_date)::date;
      if wk >= prof.weekly_goal_minutes * 60 and not exists (select 1 from notifications where user_id = me and type = 'goal' and created_at >= date_trunc('week', now())) then
        insert into notifications(user_id, type) values (me, 'goal');
      end if;
    end if;
    if prof.daily_goal_minutes > 0 then
      select seconds into dy from reading_days where user_id = me and day = current_date;
      if dy >= prof.daily_goal_minutes * 60 and not exists (select 1 from notifications where user_id = me and type = 'goal_day' and created_at >= current_date) then
        insert into notifications(user_id, type) values (me, 'goal_day');
      end if;
    end if;
  end if;
end $$;
grant execute on function public.log_reading(int) to authenticated;

-- ===== Okuma özeti (hedefler, seri, bu ay) =====
create or replace function public.reader_overview() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); p profiles%rowtype;
begin
  if me is null then raise exception 'oturum gerekli'; end if;
  select * into p from profiles where id = me;
  return jsonb_build_object(
    'streak', public.reader_streak(me),
    'longest_streak', public.longest_streak(me),
    'today_seconds', (select coalesce(sum(seconds), 0) from reading_days where user_id = me and day = current_date),
    'week_seconds', (select coalesce(sum(seconds), 0) from reading_days where user_id = me and day >= date_trunc('week', current_date)::date),
    'month_seconds', (select coalesce(sum(seconds), 0) from reading_days where user_id = me and day >= date_trunc('month', current_date)::date),
    'month_books', (select count(*) from reading_progress where user_id = me and completed and updated_at >= date_trunc('month', now())),
    'total_seconds', (select coalesce(sum(seconds), 0) from reading_days where user_id = me),
    'books_completed', (select count(*) from reading_progress where user_id = me and completed),
    'chapters_read', (select count(*) from chapter_reads where user_id = me),
    'daily_goal', p.daily_goal_minutes, 'weekly_goal', p.weekly_goal_minutes, 'monthly_goal', p.monthly_book_goal,
    'notify_goals', p.notify_goals, 'garden_public', p.garden_public);
end $$;
grant execute on function public.reader_overview() to authenticated;

create or replace function public.reading_calendar(p_from date, p_to date) returns table (day date, seconds int)
language sql stable security definer set search_path = public as $$
  select r.day, r.seconds from reading_days r
  where r.user_id = auth.uid() and r.day between p_from and least(p_to, p_from + 400) order by r.day;
$$;
grant execute on function public.reading_calendar(date, date) to authenticated;

-- ===== Yıllık okuma özeti (tamamen gerçek veriden) =====
create or replace function public.annual_summary(p_year int) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); y0 timestamptz; y1 timestamptz;
begin
  if me is null then raise exception 'oturum gerekli'; end if;
  if p_year < 2020 or p_year > 2100 then raise exception 'Geçersiz yıl'; end if;
  y0 := make_timestamptz(p_year, 1, 1, 0, 0, 0, 'UTC'); y1 := make_timestamptz(p_year + 1, 1, 1, 0, 0, 0, 'UTC');
  return jsonb_build_object(
    'year', p_year,
    'books_completed', (select count(*) from reading_progress where user_id = me and completed and updated_at >= y0 and updated_at < y1),
    'books_started', (select count(distinct book_id) from chapter_reads where user_id = me and first_read_at >= y0 and first_read_at < y1),
    'chapters', (select count(*) from chapter_reads where user_id = me and first_read_at >= y0 and first_read_at < y1),
    'seconds', (select coalesce(sum(seconds), 0) from reading_days where user_id = me and day >= y0::date and day < y1::date),
    'longest_streak', public.longest_streak(me, y0::date, (y1::date - 1)),
    'top_category', (select jsonb_build_object('name', c.name, 'chapters', t.n) from (
        select b.category_id, count(*) n from chapter_reads r join books b on b.id = r.book_id
        where r.user_id = me and r.first_read_at >= y0 and r.first_read_at < y1 and b.category_id is not null group by 1 order by n desc limit 1) t
        join book_categories c on c.id = t.category_id),
    'top_author', (select jsonb_build_object('username', p.username, 'chapters', t.n) from (
        select b.author_id, count(*) n from chapter_reads r join books b on b.id = r.book_id
        where r.user_id = me and r.first_read_at >= y0 and r.first_read_at < y1 and b.author_id <> me group by 1 order by n desc limit 1) t
        join profiles p on p.id = t.author_id),
    'top_book', (select jsonb_build_object('id', b.id, 'title', b.title, 'chapters', t.n) from (
        select r.book_id, count(*) n from chapter_reads r where r.user_id = me and r.first_read_at >= y0 and r.first_read_at < y1 group by 1 order by n desc limit 1) t
        join books b on b.id = t.book_id),
    'favorite_book', (select jsonb_build_object('id', b.id, 'title', b.title) from shelf_books sb
        join reading_shelves s on s.id = sb.shelf_id and s.user_id = me and s.system_key = 'favorites'
        join books b on b.id = sb.book_id where sb.added_at >= y0 and sb.added_at < y1 order by sb.added_at desc limit 1),
    'monthly', (select jsonb_agg(jsonb_build_object('m', m, 'seconds', coalesce((select sum(seconds) from reading_days
        where user_id = me and day >= make_date(p_year, m, 1) and day < (make_date(p_year, m, 1) + interval '1 month')::date), 0)) order by m)
        from generate_series(1, 12) m));
end $$;
grant execute on function public.annual_summary(int) to authenticated;

-- ===== Alıntılar =====
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  chapter_id uuid not null references public.book_chapters(id) on delete cascade,
  body text not null check (char_length(body) between 3 and 300),
  style jsonb not null default '{}'::jsonb check (pg_column_size(style) < 500),
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);
create index idx_quotes_user on public.quotes(user_id, created_at desc);
create index idx_quotes_book on public.quotes(book_id, created_at desc);
create index idx_quotes_chapter on public.quotes(chapter_id);
alter table public.quotes enable row level security;
create policy q_read on public.quotes for select using (
  user_id = auth.uid() or (is_public and exists (select 1 from books b where b.id = book_id and b.visibility = 'published')
    and not exists (select 1 from blocked_users x where (x.blocker_id = auth.uid() and x.blocked_id = quotes.user_id) or (x.blocker_id = quotes.user_id and x.blocked_id = auth.uid()))));
create policy q_ins on public.quotes for insert with check (user_id = auth.uid()
  and exists (select 1 from book_chapters c join books b on b.id = c.book_id where c.id = chapter_id and c.book_id = quotes.book_id and c.status = 'published' and b.visibility = 'published')
  and not exists (select 1 from profiles where id = auth.uid() and suspended));
create policy q_upd on public.quotes for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy q_del on public.quotes for delete using (user_id = auth.uid() or public.is_staff());

-- Telif ve bütünlük: alıntı bölüm metninde aynen geçmeli (biçim işaretleri hariç), günlük/kitap başına sınır
create or replace function public.quote_check() returns trigger language plpgsql security definer set search_path = public as $$
declare txt text; norm_body text;
begin
  if tg_op = 'UPDATE' then
    if new.body is distinct from old.body or new.chapter_id <> old.chapter_id or new.book_id <> old.book_id then raise exception 'Alıntı metni sonradan değiştirilemez.'; end if;
    return new;
  end if;
  select content into txt from book_chapters where id = new.chapter_id;
  txt := lower(regexp_replace(regexp_replace(regexp_replace(coalesce(txt, ''), '!\[\]\([^)]*\)', ' ', 'g'), '(^|\n)(# |> )', '\1', 'g'), '[*_]', '', 'g'));
  txt := regexp_replace(txt, '\s+', ' ', 'g');
  norm_body := lower(regexp_replace(regexp_replace(new.body, '[*_]', '', 'g'), '\s+', ' ', 'g'));
  norm_body := btrim(norm_body);
  if position(norm_body in txt) = 0 then raise exception 'Alıntı, bölüm metninde aynen yer almalı.'; end if;
  if (select count(*) from quotes where user_id = new.user_id and book_id = new.book_id) >= 25 then raise exception 'Bir kitaptan en fazla 25 alıntı paylaşabilirsin.'; end if;
  if (select count(*) from quotes where user_id = new.user_id and created_at > now() - interval '1 day') >= 40 then raise exception 'Günlük alıntı sınırına ulaştın.'; end if;
  new.body := btrim(new.body);
  return new;
end $$;
create trigger quotes_check before insert or update on public.quotes for each row execute function public.quote_check();
revoke execute on function public.quote_check() from public, anon, authenticated;

-- ===== Rozetler =====
insert into public.badges(key, kind, name, description, sort) values
 ('streak_3','reader','3 Gün Seri','3 gün üst üste okudun.',20),
 ('streak_30','reader','30 Gün Seri','30 gün üst üste okudun.',21),
 ('streak_100','reader','100 Gün Seri','100 gün üst üste okudun.',22),
 ('streak_365','reader','365 Gün Seri','Bir yıl boyunca her gün okudun.',23),
 ('read_10h','reader','10 Saat Okudun','Toplam 10 saat okuma süresine ulaştın.',24),
 ('read_100h','reader','100 Saat Okudun','Toplam 100 saat okuma süresine ulaştın.',25),
 ('chapters_100','reader','100 Bölüm','100 farklı bölüm okudun.',26),
 ('first_quote','reader','İlk Alıntı','İlk alıntını paylaştın.',27),
 ('academy_grad','writer','Akademi Mezunu','Yazar Akademisi’ndeki tüm dersleri tamamladın.',28),
 ('co_author','writer','Ortak Yazar','Bir kitabın ortak yazarı oldun.',29),
 ('contest_entry','writer','Yarışmacı','Bir yarışmaya katıldın.',30)
on conflict (key) do nothing;

grant select, insert, update, delete on public.quotes to authenticated;
revoke insert, update, delete on public.quotes, public.reading_log_state from anon;
