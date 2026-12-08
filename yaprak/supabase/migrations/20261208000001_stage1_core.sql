-- Yaprak — Aşama 1 çekirdek şema. Sıfırdan kurulum içindir (mevcut şema bulunamadı).
create extension if not exists pg_trgm;

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text,
  bio text default '' check (char_length(bio) <= 500),
  avatar_url text,
  birth_date date,
  role text not null default 'user' check (role in ('user','moderator','admin')),
  suspended boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- kategoriler / etiketler ----------
create table public.book_categories (
  id serial primary key,
  parent_id int references public.book_categories(id) on delete cascade,
  slug text not null unique,
  name text not null,
  sort int not null default 0
);

create table public.books (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '' check (char_length(description) <= 4000),
  cover_url text,
  category_id int references public.book_categories(id),
  subcategory_id int references public.book_categories(id),
  status text not null default 'ongoing' check (status in ('ongoing','completed')),
  visibility text not null default 'draft' check (visibility in ('draft','published','removed')),
  mature boolean not null default false,
  is_free boolean not null default true,
  read_count int not null default 0,
  like_count int not null default 0,
  chapter_count int not null default 0,
  comment_count int not null default 0,
  rating_avg numeric(3,2),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index books_author_idx on public.books(author_id);
create index books_pub_idx on public.books(visibility, published_at desc);
create index books_cat_idx on public.books(category_id);
create index books_title_trgm on public.books using gin (title gin_trgm_ops);

create table public.book_tags (
  book_id uuid not null references public.books(id) on delete cascade,
  tag text not null check (char_length(tag) between 1 and 30),
  primary key (book_id, tag)
);

create table public.book_chapters (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  position int not null,
  title text not null default 'Başlıksız bölüm' check (char_length(title) <= 160),
  content text not null default '',
  word_count int not null default 0,
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  scheduled_at timestamptz,
  read_count int not null default 0,
  like_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (book_id, position) deferrable initially deferred
);
create index chapters_book_idx on public.book_chapters(book_id, position);

create table public.chapter_versions (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.book_chapters(id) on delete cascade,
  title text not null,
  content text not null,
  created_at timestamptz not null default now()
);
create index chapter_versions_idx on public.chapter_versions(chapter_id, created_at desc);

-- ---------- etkileşim ----------
create table public.book_likes (
  book_id uuid references public.books(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (book_id, user_id)
);
create table public.chapter_likes (
  chapter_id uuid references public.book_chapters(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (chapter_id, user_id)
);
create table public.follows (
  follower_id uuid references public.profiles(id) on delete cascade,
  followee_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows(followee_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  chapter_id uuid references public.book_chapters(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create index comments_book_idx on public.comments(book_id, created_at desc);

-- ---------- okuma ----------
create table public.reading_progress (
  user_id uuid references public.profiles(id) on delete cascade,
  book_id uuid references public.books(id) on delete cascade,
  chapter_id uuid references public.book_chapters(id) on delete set null,
  scroll_offset real not null default 0,
  percent real not null default 0,
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

create table public.chapter_reads (   -- istatistik için tekil okuma kaydı
  chapter_id uuid references public.book_chapters(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  first_read_at timestamptz not null default now(),
  primary key (chapter_id, user_id)
);

create table public.reading_shelves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  system_key text check (system_key in ('want','reading','read','dropped','favorites')),
  created_at timestamptz not null default now(),
  unique (user_id, system_key)
);
create table public.shelf_books (
  shelf_id uuid references public.reading_shelves(id) on delete cascade,
  book_id uuid references public.books(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (shelf_id, book_id)
);

-- ---------- bildirim / moderasyon ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete cascade,
  type text not null check (type in ('follow','book_like','comment','new_chapter','new_book')),
  book_id uuid references public.books(id) on delete cascade,
  chapter_id uuid references public.book_chapters(id) on delete cascade,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notif_user_idx on public.notifications(user_id, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('book','chapter','comment','user')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now()
);
create table public.blocked_users (
  blocker_id uuid references public.profiles(id) on delete cascade,
  blocked_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- ---------- yardımcılar ----------
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('admin','moderator') and not suspended);
$$;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
-- İstemci rolleri sayaçları ve moderasyon durumunu değiştiremez (invoker yetkisiyle çalışır)
create or replace function public.protect_books() returns trigger language plpgsql as $$
begin
  if current_user in ('anon','authenticated') then
    new.read_count := old.read_count; new.like_count := old.like_count;
    new.chapter_count := old.chapter_count; new.comment_count := old.comment_count;
    new.rating_avg := old.rating_avg; new.author_id := old.author_id;
    if old.visibility = 'removed' and not public.is_staff() then new.visibility := 'removed'; end if;
  end if;
  return new;
end $$;
create trigger books_protect before update on public.books for each row execute function public.protect_books();
create or replace function public.protect_chapters() returns trigger language plpgsql as $$
begin
  if current_user in ('anon','authenticated') then
    new.read_count := old.read_count; new.like_count := old.like_count; new.book_id := old.book_id;
  end if;
  return new;
end $$;
create trigger chapters_protect before update on public.book_chapters for each row execute function public.protect_chapters();
create trigger books_touch before update on public.books for each row execute function public.touch_updated_at();
create trigger chapters_touch before update on public.book_chapters for each row execute function public.touch_updated_at();

-- Kullanıcı kaydı -> profil + sistem rafları
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare uname text; sid uuid;
begin
  uname := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1)), '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(uname) < 3 then uname := 'okur' || substr(new.id::text,1,6); end if;
  if exists (select 1 from profiles where username = uname) then uname := left(uname,17) || substr(new.id::text,1,6); end if;
  insert into profiles(id, username, display_name, birth_date)
  values (new.id, uname, coalesce(new.raw_user_meta_data->>'display_name', uname),
          nullif(new.raw_user_meta_data->>'birth_date','')::date);
  insert into reading_shelves(user_id, name, system_key) values
    (new.id,'Okumak İstiyorum','want'),(new.id,'Okuyorum','reading'),(new.id,'Okudum','read'),
    (new.id,'Yarım Bıraktım','dropped'),(new.id,'Favorilerim','favorites');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Sayaçlar (istemci sayaçları doğrudan değiştiremez)
create or replace function public.bump_book_likes() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if tg_op = 'INSERT' then
    update books set like_count = like_count + 1 where id = new.book_id returning author_id into owner;
    if owner <> new.user_id then insert into notifications(user_id, actor_id, type, book_id) values (owner, new.user_id, 'book_like', new.book_id); end if;
  else update books set like_count = greatest(like_count - 1, 0) where id = old.book_id; end if;
  return null;
end $$;
create trigger book_likes_cnt after insert or delete on public.book_likes for each row execute function public.bump_book_likes();

create or replace function public.bump_chapter_likes() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update book_chapters set like_count = like_count + 1 where id = new.chapter_id;
  else update book_chapters set like_count = greatest(like_count - 1, 0) where id = old.chapter_id; end if;
  return null;
end $$;
create trigger chapter_likes_cnt after insert or delete on public.chapter_likes for each row execute function public.bump_chapter_likes();

create or replace function public.on_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into notifications(user_id, actor_id, type) values (new.followee_id, new.follower_id, 'follow');
  return null;
end $$;
create trigger follow_notify after insert on public.follows for each row execute function public.on_follow();

create or replace function public.on_comment() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  update books set comment_count = comment_count + 1 where id = new.book_id returning author_id into owner;
  if owner <> new.user_id then insert into notifications(user_id, actor_id, type, book_id, chapter_id) values (owner, new.user_id, 'comment', new.book_id, new.chapter_id); end if;
  return null;
end $$;
create trigger comment_cnt after insert on public.comments for each row execute function public.on_comment();

-- Bölüm sayısı, kelime sayısı, yayım zamanı ve takipçi bildirimleri
create or replace function public.chapter_before() returns trigger language plpgsql as $$
begin
  new.word_count := coalesce(array_length(regexp_split_to_array(trim(new.content), '\s+'),1),0) * (case when trim(new.content)='' then 0 else 1 end);
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  return new;
end $$;
create trigger chapter_before_trg before insert or update on public.book_chapters for each row execute function public.chapter_before();

create or replace function public.chapter_after() returns trigger language plpgsql security definer set search_path = public as $$
declare b books%rowtype; was_pub boolean;
begin
  select * into b from books where id = coalesce(new.book_id, old.book_id);
  update books set chapter_count = (select count(*) from book_chapters where book_id = b.id and status='published') where id = b.id;
  if tg_op <> 'DELETE' then
    was_pub := (tg_op = 'UPDATE' and old.status = 'published');
    if new.status = 'published' and not was_pub and b.visibility = 'published' then
      insert into notifications(user_id, actor_id, type, book_id, chapter_id)
        select follower_id, b.author_id, 'new_chapter', b.id, new.id from follows where followee_id = b.author_id;
    end if;
    if tg_op = 'UPDATE' and new.content is distinct from old.content and old.content <> '' then
      insert into chapter_versions(chapter_id, title, content) values (new.id, old.title, old.content);
    end if;
  end if;
  return null;
end $$;
create trigger chapter_after_trg after insert or update or delete on public.book_chapters for each row execute function public.chapter_after();

-- Kitap ilk kez yayımlanınca takipçilere bildirim
create or replace function public.book_published() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.visibility = 'published' and old.visibility <> 'published' then
    update books set published_at = coalesce(published_at, now()) where id = new.id and published_at is null;
    insert into notifications(user_id, actor_id, type, book_id)
      select follower_id, new.author_id, 'new_book', new.id from follows where followee_id = new.author_id;
  end if;
  return null;
end $$;
create trigger book_published_trg after update on public.books for each row execute function public.book_published();

-- Okuma kaydı (RPC): ilerleme + tekil okuma sayacı
create or replace function public.record_read(p_chapter uuid, p_percent real, p_offset real)
returns void language plpgsql security definer set search_path = public as $$
declare ch book_chapters%rowtype; ins int;
begin
  if auth.uid() is null then raise exception 'oturum gerekli'; end if;
  select * into ch from book_chapters where id = p_chapter and status = 'published';
  if not found then raise exception 'bölüm bulunamadı'; end if;
  insert into chapter_reads(chapter_id, user_id, book_id) values (p_chapter, auth.uid(), ch.book_id) on conflict do nothing;
  get diagnostics ins = row_count;
  if ins > 0 then
    update book_chapters set read_count = read_count + 1 where id = p_chapter;
    update books set read_count = read_count + 1 where id = ch.book_id;
  end if;
  insert into reading_progress(user_id, book_id, chapter_id, scroll_offset, percent, completed, updated_at)
  values (auth.uid(), ch.book_id, p_chapter, p_offset, p_percent, p_percent >= 0.98 and ch.position = (select max(position) from book_chapters where book_id = ch.book_id and status='published'), now())
  on conflict (user_id, book_id) do update set chapter_id = excluded.chapter_id, scroll_offset = excluded.scroll_offset,
    percent = excluded.percent, completed = excluded.completed, updated_at = now();
end $$;
revoke all on function public.record_read(uuid, real, real) from public;
grant execute on function public.record_read(uuid, real, real) to authenticated;

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.book_categories enable row level security;
alter table public.books enable row level security;
alter table public.book_tags enable row level security;
alter table public.book_chapters enable row level security;
alter table public.chapter_versions enable row level security;
alter table public.book_likes enable row level security;
alter table public.chapter_likes enable row level security;
alter table public.follows enable row level security;
alter table public.comments enable row level security;
alter table public.reading_progress enable row level security;
alter table public.chapter_reads enable row level security;
alter table public.reading_shelves enable row level security;
alter table public.shelf_books enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.blocked_users enable row level security;

create policy cat_read on public.book_categories for select using (true);

create policy prof_read on public.profiles for select using (true);
create policy prof_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid() and role = (select role from profiles where id = auth.uid()) and suspended = (select suspended from profiles where id = auth.uid()));

create policy books_read on public.books for select using (visibility = 'published' or author_id = auth.uid() or public.is_staff());
create policy books_ins on public.books for insert with check (author_id = auth.uid() and visibility in ('draft','published') and read_count = 0 and like_count = 0 and chapter_count = 0 and comment_count = 0
  and not exists (select 1 from profiles where id = auth.uid() and suspended));
create policy books_upd on public.books for update using (author_id = auth.uid() or public.is_staff())
  with check ((author_id = auth.uid() and visibility in ('draft','published')) or public.is_staff());
create policy books_del on public.books for delete using (author_id = auth.uid());

create policy tags_read on public.book_tags for select using (exists (select 1 from books b where b.id = book_id and (b.visibility='published' or b.author_id = auth.uid())));
create policy tags_write on public.book_tags for all using (exists (select 1 from books b where b.id = book_id and b.author_id = auth.uid()))
  with check (exists (select 1 from books b where b.id = book_id and b.author_id = auth.uid()));

create policy ch_read on public.book_chapters for select using (
  exists (select 1 from books b where b.id = book_id and b.author_id = auth.uid())
  or (status = 'published' and exists (select 1 from books b where b.id = book_id and b.visibility = 'published')) or public.is_staff());
create policy ch_write on public.book_chapters for all using (exists (select 1 from books b where b.id = book_id and b.author_id = auth.uid()))
  with check (exists (select 1 from books b where b.id = book_id and b.author_id = auth.uid()));

create policy chv_read on public.chapter_versions for select using (exists (select 1 from book_chapters c join books b on b.id = c.book_id where c.id = chapter_id and b.author_id = auth.uid()));

create policy bl_read on public.book_likes for select using (user_id = auth.uid());
create policy bl_ins on public.book_likes for insert with check (user_id = auth.uid() and exists (select 1 from books where id = book_id and visibility = 'published'));
create policy bl_del on public.book_likes for delete using (user_id = auth.uid());
create policy cl_read on public.chapter_likes for select using (user_id = auth.uid());
create policy cl_ins on public.chapter_likes for insert with check (user_id = auth.uid());
create policy cl_del on public.chapter_likes for delete using (user_id = auth.uid());

create policy fol_read on public.follows for select using (true);
create policy fol_ins on public.follows for insert with check (follower_id = auth.uid()
  and not exists (select 1 from blocked_users where blocker_id = followee_id and blocked_id = auth.uid()));
create policy fol_del on public.follows for delete using (follower_id = auth.uid());

create policy com_read on public.comments for select using (
  exists (select 1 from books b where b.id = book_id and (b.visibility='published' or b.author_id = auth.uid()))
  and not exists (select 1 from blocked_users x where x.blocker_id = auth.uid() and x.blocked_id = comments.user_id));
create policy com_ins on public.comments for insert with check (user_id = auth.uid() and pinned = false
  and exists (select 1 from books b where b.id = book_id and b.visibility='published')
  and not exists (select 1 from profiles where id = auth.uid() and suspended));
create policy com_upd on public.comments for update using (exists (select 1 from books b where b.id = book_id and b.author_id = auth.uid()))
  with check (exists (select 1 from books b where b.id = book_id and b.author_id = auth.uid()));  -- yazar sabitler
create policy com_del on public.comments for delete using (user_id = auth.uid() or public.is_staff()
  or exists (select 1 from books b where b.id = book_id and b.author_id = auth.uid()));

create policy rp_all on public.reading_progress for select using (user_id = auth.uid());
-- yazma yalnızca record_read RPC ile
create policy cr_read on public.chapter_reads for select using (user_id = auth.uid() or exists (select 1 from books b where b.id = book_id and b.author_id = auth.uid()));

create policy shelf_read_own on public.reading_shelves for select using (user_id = auth.uid());
create policy shelf_ins on public.reading_shelves for insert with check (user_id = auth.uid() and system_key is null);
create policy shelf_upd on public.reading_shelves for update using (user_id = auth.uid() and system_key is null) with check (user_id = auth.uid() and system_key is null);
create policy shelf_del on public.reading_shelves for delete using (user_id = auth.uid() and system_key is null);
create policy sb_all on public.shelf_books for all using (exists (select 1 from reading_shelves s where s.id = shelf_id and s.user_id = auth.uid()))
  with check (exists (select 1 from reading_shelves s where s.id = shelf_id and s.user_id = auth.uid()));

create policy n_read on public.notifications for select using (user_id = auth.uid());
create policy n_upd on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy rep_ins on public.reports for insert with check (reporter_id = auth.uid());
create policy rep_read on public.reports for select using (reporter_id = auth.uid() or public.is_staff());
create policy rep_upd on public.reports for update using (public.is_staff());

create policy blk_all on public.blocked_users for all using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- ---------- Storage ----------
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values
  ('covers','covers',true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('avatars','avatars',true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy st_read on storage.objects for select using (bucket_id in ('covers','avatars'));
create policy st_ins on storage.objects for insert to authenticated with check (bucket_id in ('covers','avatars') and (storage.foldername(name))[1] = auth.uid()::text);
create policy st_upd on storage.objects for update to authenticated using (bucket_id in ('covers','avatars') and (storage.foldername(name))[1] = auth.uid()::text);
create policy st_del on storage.objects for delete to authenticated using (bucket_id in ('covers','avatars') and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Kategori tohumu ----------
insert into public.book_categories(slug,name,sort) values
 ('roman','Roman',1),('ask','Aşk',2),('genclik','Gençlik',3),('fantastik','Fantastik',4),('bilim-kurgu','Bilim kurgu',5),
 ('polisiye','Polisiye',6),('gizem','Gizem',7),('gerilim','Gerilim',8),('korku','Korku',9),('dram','Dram',10),
 ('tarih','Tarih',11),('macera','Macera',12),('siir','Şiir',13),('deneme','Deneme',14),('cocuk','Çocuk',15),('akademik','Akademik',16);
insert into public.book_categories(parent_id,slug,name,sort)
 select id, s.slug, s.name, s.n from public.book_categories p join (values
  ('fantastik','epik-fantastik','Epik fantastik',1),('fantastik','karanlik-fantastik','Karanlık fantastik',2),('fantastik','mitolojik-fantastik','Mitolojik fantastik',3),
  ('ask','romantik-komedi','Romantik komedi',1),('ask','tarihi-ask','Tarihî aşk',2),
  ('bilim-kurgu','uzay-operasi','Uzay operası',1),('bilim-kurgu','distopya','Distopya',2),
  ('gerilim','psikolojik-gerilim','Psikolojik gerilim',1)) as s(parent,slug,name,n) on p.slug = s.parent and p.parent_id is null;

-- ---------- API izinleri (RLS asıl kapıdır; anon yalnızca okuma) ----------
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.record_read(uuid, real, real) to authenticated;
revoke execute on function public.handle_new_user(), public.bump_book_likes(), public.bump_chapter_likes(),
  public.on_follow(), public.on_comment(), public.chapter_after(), public.book_published() from public, anon, authenticated;
