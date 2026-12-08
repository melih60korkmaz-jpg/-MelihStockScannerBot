-- Kitap puanlama (1-5 yıldız). Yazma yalnızca rate_book RPC'si ile; ortalama sunucuda hesaplanır.
alter table public.books add column if not exists rating_count int not null default 0;

create table if not exists public.book_ratings (
  book_id uuid not null references public.books(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (book_id, user_id)
);
create index if not exists book_ratings_user_idx on public.book_ratings(user_id);
alter table public.book_ratings enable row level security;
-- Bireysel puanı yalnızca sahibi (ve moderatör) görür; herkese yalnızca ortalama açıktır.
create policy br_read on public.book_ratings for select using (user_id = auth.uid() or public.is_staff());
create policy br_del on public.book_ratings for delete using (user_id = auth.uid());
-- insert/update politikası yok: yazma yalnızca rate_book üzerinden.
revoke all on public.book_ratings from anon;
grant select, delete on public.book_ratings to authenticated;
revoke insert, update on public.book_ratings from authenticated;

create or replace function public.recalc_book_rating() returns trigger language plpgsql security definer set search_path = public as $$
declare b uuid := coalesce(new.book_id, old.book_id);
begin
  update books set rating_count = (select count(*) from book_ratings where book_id = b),
                   rating_avg = (select round(avg(stars)::numeric, 2) from book_ratings where book_id = b)
   where id = b;
  return null;
end $$;
drop trigger if exists book_ratings_recalc on public.book_ratings;
create trigger book_ratings_recalc after insert or update or delete on public.book_ratings for each row execute function public.recalc_book_rating();

create or replace function public.protect_books() returns trigger language plpgsql as $$
begin
  if current_user in ('anon','authenticated') then
    new.read_count := old.read_count; new.like_count := old.like_count;
    new.chapter_count := old.chapter_count; new.comment_count := old.comment_count;
    new.rating_avg := old.rating_avg; new.rating_count := old.rating_count; new.author_id := old.author_id;
    if old.visibility = 'removed' and not public.is_staff() then new.visibility := 'removed'; end if;
  end if;
  return new;
end $$;

-- Puan ver / güncelle. Kendi (veya ortak yazarı olduğun) kitabı puanlayamazsın; kitabı en az başlamış olmalısın.
create or replace function public.rate_book(p_book uuid, p_stars int) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); b record;
begin
  if me is null then raise exception 'Giriş gerekli'; end if;
  if p_stars is null or p_stars < 1 or p_stars > 5 then raise exception 'Puan 1-5 arasında olmalı'; end if;
  select author_id, visibility, mature into b from books where id = p_book;
  if not found or b.visibility <> 'published' then raise exception 'Kitap bulunamadı'; end if;
  if b.mature and not public.is_adult(me) then raise exception 'Kitap bulunamadı'; end if;
  if b.author_id = me or public.is_collab(p_book, me) then raise exception 'Kendi kitabını puanlayamazsın'; end if;
  if not exists (select 1 from reading_progress where user_id = me and book_id = p_book) then
    raise exception 'Puan vermek için kitabı okumaya başlamalısın';
  end if;
  insert into book_ratings(book_id, user_id, stars) values (p_book, me, p_stars)
  on conflict (book_id, user_id) do update set stars = excluded.stars, updated_at = now();
end $$;
revoke all on function public.rate_book(uuid, int) from public, anon;
grant execute on function public.rate_book(uuid, int) to authenticated;
