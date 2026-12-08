-- Yaprak 2.0 / m19: Yazar ekosistemi çekirdeği — seriler, hikâye planı, dünya, karakter alanları, bölüm açıklaması/yazım süresi, profil kapağı.

-- ===== Kitap: uzun tanıtım, dil, seri =====
create table public.book_series (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  cover_url text,
  created_at timestamptz not null default now()
);
create index idx_series_author on public.book_series(author_id);
alter table public.books
  add column long_description text not null default '' check (char_length(long_description) <= 10000),
  add column language text not null default 'tr' check (language ~ '^[a-z]{2}$'),
  add column series_id uuid references public.book_series(id) on delete set null,
  add column series_order int check (series_order is null or series_order between 1 and 99);
create index idx_books_series on public.books(series_id, series_order) where series_id is not null;

create or replace function public.series_owner(s uuid) returns uuid language sql stable security definer set search_path = public as $$ select author_id from book_series where id = s $$;
create or replace function public.series_count(u uuid) returns int language sql stable security definer set search_path = public as $$ select count(*)::int from book_series where author_id = u $$;
grant execute on function public.series_owner(uuid), public.series_count(uuid) to authenticated, anon;

-- Seri yalnızca sahibine ait kitaplara bağlanabilir
create or replace function public.book_series_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.series_id is not null and (select author_id from book_series where id = new.series_id) is distinct from new.author_id then
    raise exception 'Seri başka bir yazara ait.';
  end if;
  if new.series_id is null then new.series_order := null; end if;
  return new;
end $$;
create trigger trg_book_series_guard before insert or update of series_id, series_order on public.books for each row execute function public.book_series_guard();
revoke execute on function public.book_series_guard() from public, anon, authenticated;

alter table public.book_series enable row level security;
-- Okur: en az bir yayımlanmış kitabı olan seriyi görür; yazar kendi serisini her zaman
create or replace function public.series_visible(s uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from book_series x where x.id = s and x.author_id = auth.uid())
      or exists (select 1 from books b where b.series_id = s and b.visibility = 'published') $$;
grant execute on function public.series_visible(uuid) to authenticated, anon;
create policy ser_read on public.book_series for select using (public.series_visible(id) and not public.is_blocked_pair(author_id, auth.uid()) or author_id = auth.uid());
create policy ser_ins on public.book_series for insert with check (author_id = auth.uid() and public.series_count(auth.uid()) < 30);
create policy ser_upd on public.book_series for update using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy ser_del on public.book_series for delete using (author_id = auth.uid());

-- ===== Bölüm: açıklama, yazım süresi =====
alter table public.book_chapters
  add column summary text not null default '' check (char_length(summary) <= 500),
  add column writing_seconds int not null default 0 check (writing_seconds >= 0);

-- ===== Hikâye planı (isteğe bağlı, yalnızca yazar) =====
create table public.book_plans (
  book_id uuid primary key references public.books(id) on delete cascade,
  premise text not null default '' check (char_length(premise) <= 1000),
  summary text not null default '' check (char_length(summary) <= 3000),
  conflict text not null default '' check (char_length(conflict) <= 1500),
  time_setting text not null default '' check (char_length(time_setting) <= 300),
  place_setting text not null default '' check (char_length(place_setting) <= 300),
  beginning text not null default '' check (char_length(beginning) <= 3000),
  development text not null default '' check (char_length(development) <= 3000),
  turning_points text not null default '' check (char_length(turning_points) <= 3000),
  ending text not null default '' check (char_length(ending) <= 3000),
  chapter_plan text not null default '' check (char_length(chapter_plan) <= 6000),
  updated_at timestamptz not null default now()
);
alter table public.book_plans enable row level security;
create policy plan_all on public.book_plans for all using (public.book_owner(book_id) = auth.uid()) with check (public.book_owner(book_id) = auth.uid());
create trigger trg_plan_touch before update on public.book_plans for each row execute function public.touch_updated_at();

-- ===== Dünya / mekân oluşturucu =====
create table public.world_entries (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  kind text not null check (kind in ('city','country','region','place','event','rule','culture','object')),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 4000),
  image_url text,
  is_public boolean not null default false,        -- yazar yayımlamadıkça okura görünmez
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index idx_world_book on public.world_entries(book_id, kind, sort);
create or replace function public.world_count(b uuid) returns int language sql stable security definer set search_path = public as $$ select count(*)::int from world_entries where book_id = b $$;
revoke execute on function public.world_count(uuid) from public, anon; grant execute on function public.world_count(uuid) to authenticated;
create or replace function public.world_public_ok(b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from books x where x.id = b and x.visibility = 'published') $$;
grant execute on function public.world_public_ok(uuid) to authenticated, anon;
alter table public.world_entries enable row level security;
create policy world_read on public.world_entries for select using ((is_public and public.world_public_ok(book_id)) or public.book_owner(book_id) = auth.uid() or public.is_collab(book_id, auth.uid()));
create policy world_write on public.world_entries for all using (public.book_owner(book_id) = auth.uid())
  with check (public.book_owner(book_id) = auth.uid() and public.world_count(book_id) < 300);

-- ===== Karakter: yeni alanlar; sır/korku yalnızca yazarın özel tablosunda =====
alter table public.book_characters
  add column appearance text check (char_length(appearance) <= 500),
  add column personality text check (char_length(personality) <= 500),
  add column goals text check (char_length(goals) <= 500);
create table public.character_private (
  character_id uuid primary key references public.book_characters(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  fears text not null default '' check (char_length(fears) <= 500),
  secrets text not null default '' check (char_length(secrets) <= 2000)
);
alter table public.character_private enable row level security;
create policy cpriv_all on public.character_private for all using (public.book_owner(book_id) = auth.uid())
  with check (public.book_owner(book_id) = auth.uid() and exists (select 1 from book_characters c where c.id = character_id and c.book_id = character_private.book_id));

-- ===== Profil: kapak görseli ve vurgu rengi =====
alter table public.profiles
  add column cover_url text,
  add column accent text check (accent is null or accent in ('green','teal','plum','amber','slate'));

grant select on public.book_series, public.world_entries to anon;
grant select, insert, update, delete on public.book_series, public.book_plans, public.world_entries, public.character_private to authenticated;
revoke all on public.book_plans, public.character_private from anon;
create index idx_cpriv_book on public.character_private(book_id);
