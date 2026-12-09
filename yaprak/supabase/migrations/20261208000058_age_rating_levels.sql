-- Çok kademeli yaş derecesi (Genel / 13+ / 16+ / 18+) ve içerik uyarısı etiketleri.
-- Erişim kuralı sunucuda: books_read politikası ve kitap listeleyen yetkili fonksiyonlar age_visible() kullanır.
-- Geri alma: 20261208000058_age_rating_levels.down.sql (aynı klasörün altındaki "down" notunu görün; docs/GERI_ALMA.md).

alter table public.books add column if not exists age_rating text not null default 'all' check (age_rating in ('all','13','16','18'));
alter table public.books add column if not exists content_tags text[] not null default '{}'
  check (cardinality(content_tags) <= 8 and content_tags <@ array['siddet','cinsel_icerik','kufur','madde_kullanimi','intihar_kendine_zarar','istismar','korku_unsurlari','savas_travma']::text[]);
update public.books set age_rating = '18' where mature and age_rating = 'all';

-- mature (eski 18+ anahtarı) ile age_rating tutarlı kalır: eski istemci mature'ı değiştirirse derece ona uyar.
create or replace function public.books_rating_sync() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.mature is distinct from old.mature and new.age_rating is not distinct from old.age_rating then
    new.age_rating := case when new.mature then '18' when old.age_rating = '18' then 'all' else old.age_rating end;
  end if;
  if tg_op = 'INSERT' and new.mature and new.age_rating = 'all' then new.age_rating := '18'; end if; -- eski istemci mature=true ile ekler
  new.mature := (new.age_rating = '18');
  return new;
end $$;
drop trigger if exists books_rating_sync_trg on public.books;
create trigger books_rating_sync_trg before insert or update on public.books for each row execute function public.books_rating_sync();

-- Kullanıcının beyan edilen doğum tarihinden yaşı; bilinmiyorsa null (güvenli varsayılan: derecelendirilmiş içerik görünmez).
create or replace function public.user_age(u uuid) returns int language sql stable security definer set search_path = public as $$
  select date_part('year', age(current_date, birth_date))::int from profiles where id = u
$$;
create or replace function public.age_visible(p_rating text, p_author uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(p_rating, 'all') = 'all'
      or p_author = auth.uid()
      or public.is_staff()
      or coalesce(public.user_age(auth.uid()) >= p_rating::int, false)
$$;
grant execute on function public.user_age(uuid), public.age_visible(text, uuid) to anon, authenticated;

drop policy if exists books_read on public.books;
create policy books_read on public.books for select using (
  (visibility = 'published' and public.age_visible(age_rating, author_id))
  or author_id = auth.uid() or public.is_staff());

-- Kitap listeleyen yetkili fonksiyonlardaki eski "18+" koşulunu yeni kurala çevir (tek tek elle yazmak yerine tanımları yeniden üretir).
do $$ declare r record; d text; n int := 0; begin
  for r in select p.oid, pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.prokind = 'f'
             and pg_get_functiondef(p.oid) like '%not b.mature or b.author_id = auth.uid() or public.is_adult(auth.uid())%' loop
    d := replace(r.def, 'not b.mature or b.author_id = auth.uid() or public.is_adult(auth.uid())', 'public.age_visible(b.age_rating, b.author_id)');
    execute d; n := n + 1;
  end loop;
  raise notice 'age_visible uygulanan fonksiyon sayısı: %', n;
end $$;

create or replace function public.rate_book(p_book uuid, p_stars int) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); b record;
begin
  if me is null then raise exception 'Giriş gerekli'; end if;
  if p_stars is null or p_stars < 1 or p_stars > 5 then raise exception 'Puan 1-5 arasında olmalı'; end if;
  select author_id, visibility, age_rating into b from books where id = p_book;
  if not found or b.visibility <> 'published' then raise exception 'Kitap bulunamadı'; end if;
  if not public.age_visible(b.age_rating, b.author_id) then raise exception 'Kitap bulunamadı'; end if;
  if b.author_id = me or public.is_collab(p_book, me) then raise exception 'Kendi kitabını puanlayamazsın'; end if;
  if not exists (select 1 from reading_progress where user_id = me and book_id = p_book) then
    raise exception 'Puan vermek için kitabı okumaya başlamalısın';
  end if;
  insert into book_ratings(book_id, user_id, stars) values (p_book, me, p_stars)
  on conflict (book_id, user_id) do update set stars = excluded.stars, updated_at = now();
end $$;
