-- FAZ 1 güvenlik: 18+ kitaplar için yaş kapısı ve hassas içerik uyarısı.
-- Kural: 18+ işaretli yayımlı kitabı yalnızca 18 yaşını doldurduğunu (kayıtta beyan ettiği doğum tarihine göre) belirten hesaplar,
-- kitabın yazarı ve yönetim ekibi görebilir. Doğum tarihi olmayan hesaplar ve oturumsuz kullanıcılar 18+ içerik GÖREMEZ (güvenli varsayılan).
-- Kitap, bölüm, arama, kitaplık, yorum gibi tüm erişim kitap okuma politikasından geçtiği için tek noktadan uygulanır.
create or replace function public.is_adult(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select birth_date <= (current_date - interval '18 years')::date from profiles where id = u), false)
$$;
grant execute on function public.is_adult(uuid) to anon, authenticated;

drop policy if exists books_read on public.books;
create policy books_read on public.books for select using (
  (visibility = 'published' and (not mature or (select public.is_adult(auth.uid()))))
  or author_id = auth.uid() or public.is_staff());

-- Doğum tarihi bir kez beyan edilir; sonradan değiştirilemez (yaş kapısını aşmak için oynanmasın). Yönetim ekibi düzeltebilir.
create or replace function public.birth_date_lock() returns trigger language plpgsql as $$
begin
  if old.birth_date is not null and new.birth_date is distinct from old.birth_date and not public.is_staff() then
    new.birth_date := old.birth_date;
  end if;
  return new;
end $$;
drop trigger if exists profiles_birth_lock on public.profiles;
create trigger profiles_birth_lock before update on public.profiles for each row execute function public.birth_date_lock();
revoke execute on function public.birth_date_lock() from public, anon, authenticated;

-- Doğum tarihi eksik eski hesaplar için tek seferlik beyan + durum sorgusu (doğum tarihini istemciye geri vermez).
create or replace function public.set_birth_date(p_date date) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'oturum gerekli'; end if;
  if p_date is null or p_date > current_date or p_date < date '1900-01-01' then raise exception 'Geçersiz doğum tarihi.'; end if;
  if p_date > (current_date - interval '13 years')::date then raise exception 'Yaprak için en az 13 yaşında olmalısınız.'; end if;
  update profiles set birth_date = p_date where id = auth.uid() and birth_date is null;
  if not found then raise exception 'Doğum tarihi zaten kayıtlı ve değiştirilemez.'; end if;
end $$;
create or replace function public.my_age_status() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('has_birth_date', birth_date is not null, 'adult', coalesce(birth_date <= (current_date - interval '18 years')::date, false)) from profiles where id = auth.uid()
$$;
grant execute on function public.set_birth_date(date), public.my_age_status() to authenticated;

-- Yazarın girdiği hassas içerik uyarısı (kitap sayfasında ve okumadan önce gösterilir).
alter table public.books add column if not exists content_warning text check (content_warning is null or char_length(content_warning) between 3 and 200);

-- Kitap listeleyen yetkili (definer) fonksiyonlar da aynı kuralı uygular.
create or replace function public.trending_books(p_days int default 7, p_limit int default 20)
returns setof public.books language sql stable security definer set search_path = public as $$
  select b.* from books b
  join (select book_id, count(*) c from chapter_reads where first_read_at > now() - make_interval(days => greatest(p_days,1)) group by book_id) r on r.book_id = b.id
  where b.visibility = 'published' and (not b.mature or b.author_id = auth.uid() or public.is_adult(auth.uid()))
  order by r.c desc, b.like_count desc limit least(p_limit, 50);
$$;

create or replace function public.audiobooks(p_limit int default 30) returns table (book_id uuid, title text, cover_url text, author text, author_id uuid, chapters bigint, seconds bigint)
language sql stable security definer set search_path = public as $$
  select b.id, b.title, b.cover_url, p.username, b.author_id, count(*), sum(a.duration_seconds)::bigint
  from chapter_audio a join book_chapters c on c.id = a.chapter_id and c.status = 'published' join books b on b.id = a.book_id and b.visibility = 'published' and (not b.mature or b.author_id = auth.uid() or public.is_adult(auth.uid()))
  join profiles p on p.id = b.author_id
  group by b.id, p.username order by max(a.created_at) desc limit least(p_limit, 100);
$$;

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
grant execute on function public.trending_books(int, int) to anon, authenticated;
grant execute on function public.audiobooks(int) to authenticated;
grant execute on function public.home_feed(int, timestamptz) to authenticated;
