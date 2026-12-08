-- Yaprak 2.0 / m24: Çöp kutusu (silinen bölüm/kitap 30 gün geri getirilebilir) + yazma hedefleri ve günlük yazılan kelime kaydı.
-- Not: Mevcut okuma politikalarına dokunulmaz; silme işlemi aynen çalışır, kopya yalnızca sahibine ait çöp tablosuna yazılır.

create table public.trash_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('chapter','book')),
  title text not null default '',
  book_id uuid,
  book_title text not null default '',
  payload jsonb not null,
  deleted_at timestamptz not null default now()
);
create index idx_trash_owner on public.trash_items(owner_id, deleted_at desc);
alter table public.trash_items enable row level security;
create policy trash_sel on public.trash_items for select using (owner_id = auth.uid());
create policy trash_del on public.trash_items for delete using (owner_id = auth.uid());
revoke all on public.trash_items from anon, authenticated;
grant select, delete on public.trash_items to authenticated;

-- Bölüm silinince (kitap silinmiyorsa) çöpe kopyala
create or replace function public.trash_chapter() returns trigger language plpgsql security definer set search_path = public as $$
declare b record;
begin
  select author_id, title into b from books where id = old.book_id;
  if not found then return old; end if;                                    -- kitap de siliniyor: kitap kaydı toplu saklanır
  if not exists (select 1 from profiles where id = b.author_id) then return old; end if; -- hesap siliniyor
  insert into trash_items(owner_id, kind, title, book_id, book_title, payload)
    values (b.author_id, 'chapter', old.title, old.book_id, b.title, to_jsonb(old));
  return old;
end $$;
create trigger trg_trash_chapter after delete on public.book_chapters for each row execute function public.trash_chapter();

-- Kitap silinince bölümleri ve etiketleriyle birlikte çöpe kopyala
create or replace function public.trash_book() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = old.author_id) then return old; end if;
  insert into trash_items(owner_id, kind, title, book_id, book_title, payload)
    values (old.author_id, 'book', old.title, old.id, old.title, jsonb_build_object(
      'book', to_jsonb(old),
      'chapters', (select coalesce(jsonb_agg(to_jsonb(c) order by c.position), '[]'::jsonb) from book_chapters c where c.book_id = old.id),
      'tags', (select coalesce(jsonb_agg(t.tag), '[]'::jsonb) from book_tags t where t.book_id = old.id)));
  return old;
end $$;
create trigger trg_trash_book before delete on public.books for each row execute function public.trash_book();
revoke execute on function public.trash_chapter(), public.trash_book() from public, anon, authenticated;

-- 30 günden eski çöpü temizler (kullanıcı listeyi açtığında kendi kayıtları için çalışır)
create or replace function public.trash_list() returns setof public.trash_items language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  delete from trash_items where owner_id = auth.uid() and deleted_at < now() - interval '30 days';
  return query select * from trash_items where owner_id = auth.uid() order by deleted_at desc;
end $$;

-- Geri getirme: kitap taslak olarak, bölüm taslak olarak ve kitabın sonuna döner (yayın bildirimi tekrar gitmesin diye)
create or replace function public.trash_restore(p_id uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare t trash_items; b books; c book_chapters; r jsonb; pos int; bid uuid;
begin
  select * into t from trash_items where id = p_id and owner_id = auth.uid();
  if not found then raise exception 'Çöp kaydı bulunamadı.'; end if;
  if t.kind = 'chapter' then
    if not exists (select 1 from books where id = t.book_id and author_id = auth.uid()) then raise exception 'Kitabı silinmiş; önce kitabı geri getir.'; end if;
    c := jsonb_populate_record(null::book_chapters, t.payload);
    select coalesce(max(position), 0) + 1 into pos from book_chapters where book_id = t.book_id;
    c.position := pos; c.status := 'draft'; c.scheduled_at := null; c.published_at := null;
    insert into book_chapters select (c).*;
    bid := t.book_id;
  else
    if exists (select 1 from books where id = t.book_id) then raise exception 'Bu kitap zaten mevcut.'; end if;
    b := jsonb_populate_record(null::books, t.payload->'book');
    b.visibility := 'draft';
    insert into books select (b).*;
    for r in select * from jsonb_array_elements(t.payload->'chapters') loop
      c := jsonb_populate_record(null::book_chapters, r);
      c.status := 'draft'; c.scheduled_at := null; c.published_at := null;
      insert into book_chapters select (c).*;
    end loop;
    insert into book_tags(book_id, tag) select t.book_id, jsonb_array_elements_text(t.payload->'tags') on conflict do nothing;
    bid := t.book_id;
  end if;
  delete from trash_items where id = p_id;
  return bid;
end $$;
grant execute on function public.trash_list(), public.trash_restore(uuid) to authenticated;
revoke execute on function public.trash_list(), public.trash_restore(uuid) from anon, public;

-- ===== Yazma hedefleri ve günlük yazılan kelime =====
create table public.writing_goals (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  daily_words int not null default 0 check (daily_words between 0 and 100000),
  weekly_words int not null default 0 check (weekly_words between 0 and 700000),
  monthly_words int not null default 0 check (monthly_words between 0 and 3000000),
  updated_at timestamptz not null default now()
);
alter table public.writing_goals enable row level security;
create policy wg_sel on public.writing_goals for select using (user_id = auth.uid());
create policy wg_ins on public.writing_goals for insert with check (user_id = auth.uid());
create policy wg_upd on public.writing_goals for update using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.writing_goals from anon, authenticated;
grant select, insert, update on public.writing_goals to authenticated;

create table public.writing_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  words int not null default 0 check (words >= 0),
  primary key (user_id, day)
);
alter table public.writing_days enable row level security;
create policy wd_sel on public.writing_days for select using (user_id = auth.uid());
revoke all on public.writing_days from anon, authenticated;
grant select on public.writing_days to authenticated;

-- İstemci, kaydettiği bölümde artan kelime sayısını bildirir (günlük üst sınır: sahte şişirmeyi sınırlar)
create or replace function public.log_writing(p_words int) returns int language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Europe/Istanbul')::date; total int;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli.'; end if;
  if p_words is null or p_words <= 0 then return 0; end if;
  insert into writing_days(user_id, day, words) values (auth.uid(), d, least(p_words, 20000))
    on conflict (user_id, day) do update set words = least(writing_days.words + least(p_words, 20000), 200000)
    returning words into total;
  return total;
end $$;
grant execute on function public.log_writing(int) to authenticated;
revoke execute on function public.log_writing(int) from anon, public;

-- Yazma özeti: bugün / bu hafta / bu ay / toplam, seri (ardışık gün) ve son 30 gün
create or replace function public.writing_overview() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d date := (now() at time zone 'Europe/Istanbul')::date; g writing_goals; streak int := 0; cur date;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli.'; end if;
  select * into g from writing_goals where user_id = auth.uid();
  cur := d;
  if not exists (select 1 from writing_days where user_id = auth.uid() and day = d and words > 0) then cur := d - 1; end if;
  while exists (select 1 from writing_days where user_id = auth.uid() and day = cur and words > 0) loop streak := streak + 1; cur := cur - 1; end loop;
  return jsonb_build_object(
    'today', coalesce((select words from writing_days where user_id = auth.uid() and day = d), 0),
    'week', coalesce((select sum(words) from writing_days where user_id = auth.uid() and day > d - 7 and day <= d), 0),
    'month', coalesce((select sum(words) from writing_days where user_id = auth.uid() and date_trunc('month', day) = date_trunc('month', d)), 0),
    'total', coalesce((select sum(words) from writing_days where user_id = auth.uid()), 0),
    'streak', streak,
    'daily_goal', coalesce(g.daily_words, 0), 'weekly_goal', coalesce(g.weekly_words, 0), 'monthly_goal', coalesce(g.monthly_words, 0),
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'words', words) order by day) from writing_days where user_id = auth.uid() and day > d - 30), '[]'::jsonb),
    'chapters_total', (select count(*) from book_chapters c join books b on b.id = c.book_id where b.author_id = auth.uid()),
    'chapters_published', (select count(*) from book_chapters c join books b on b.id = c.book_id where b.author_id = auth.uid() and c.status = 'published'),
    'books_ongoing', (select count(*) from books where author_id = auth.uid() and status = 'ongoing'),
    'books_completed', (select count(*) from books where author_id = auth.uid() and status = 'completed'));
end $$;
grant execute on function public.writing_overview() to authenticated;
revoke execute on function public.writing_overview() from anon, public;
