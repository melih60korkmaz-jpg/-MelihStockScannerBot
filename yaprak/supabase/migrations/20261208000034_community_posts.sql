-- m34: Topluluk gönderileri: görsel kovası, çoklu görsel, yoruma cevap, kaydetme, düzenleme izi, yazar etiketi, akış
-- Mevcut posts / post_comments / post_likes tabloları genişletilir; kopyası açılmaz.

-- 1) Görsel kovası (kamuya açık okuma; yazma yalnızca kendi klasörüne)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images','post-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];
drop policy if exists st_post_sel on storage.objects; drop policy if exists st_post_ins on storage.objects; drop policy if exists st_post_del on storage.objects;
create policy st_post_sel on storage.objects for select to authenticated using (bucket_id = 'post-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy st_post_ins on storage.objects for insert to authenticated with check (bucket_id = 'post-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy st_post_del on storage.objects for delete to authenticated using (bucket_id = 'post-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- 2) posts: düzenleme izi + etiketli yazar
alter table public.posts add column if not exists edited_at timestamptz;
alter table public.posts add column if not exists tagged_author_id uuid references public.profiles(id) on delete set null;
create index if not exists posts_tagged_idx on public.posts(tagged_author_id) where tagged_author_id is not null;
create index if not exists posts_created_idx on public.posts(created_at desc);

create or replace function public.post_edit_stamp() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.body is distinct from old.body then new.edited_at := now(); end if;
  if new.tagged_author_id is not null and (tg_op = 'INSERT' or new.tagged_author_id is distinct from old.tagged_author_id) then
    if new.tagged_author_id = new.author_id then raise exception 'Kendini etiketleyemezsin.'; end if;
    if public.is_blocked_pair(new.author_id, new.tagged_author_id) then raise exception 'Bu kullanıcıyı etiketleyemezsin.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists post_edit_stamp_trg on public.posts;
create trigger post_edit_stamp_trg before insert or update on public.posts for each row execute function public.post_edit_stamp();

-- 3) Gönderi görselleri (en çok 6; yalnızca gönderi sahibi, yalnızca kendi klasöründeki görsel)
create table if not exists public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  url text not null check (char_length(url) <= 500),
  position int not null default 0 check (position between 0 and 5),
  created_at timestamptz not null default now(),
  unique (post_id, position)
);
create index if not exists post_media_post on public.post_media(post_id, position);
alter table public.post_media enable row level security;
drop policy if exists pm_read on public.post_media; drop policy if exists pm_ins on public.post_media; drop policy if exists pm_del on public.post_media;
create policy pm_read on public.post_media for select using (exists (select 1 from public.posts p where p.id = post_id));
create policy pm_ins on public.post_media for insert with check (
  exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid())
  and position('/post-images/' || auth.uid()::text || '/' in url) > 0);
create policy pm_del on public.post_media for delete using (exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()) or public.is_staff());
revoke all on public.post_media from anon; revoke update on public.post_media from authenticated;
grant select, insert, delete on public.post_media to authenticated;

-- 4) Yoruma cevap (tek seviye)
alter table public.post_comments add column if not exists parent_id uuid references public.post_comments(id) on delete cascade;
create index if not exists post_comments_parent on public.post_comments(parent_id) where parent_id is not null;
create or replace function public.post_comment_parent_check() returns trigger language plpgsql set search_path = public as $$
begin
  if new.parent_id is not null and not exists (select 1 from post_comments c where c.id = new.parent_id and c.post_id = new.post_id and c.parent_id is null) then
    raise exception 'Yalnızca aynı gönderideki bir yoruma cevap verilebilir.';
  end if;
  return new;
end $$;
drop trigger if exists post_comment_parent_trg on public.post_comments;
create trigger post_comment_parent_trg before insert on public.post_comments for each row execute function public.post_comment_parent_check();

-- 5) Kaydetme (yalnızca sahibine görünür)
create table if not exists public.post_saves (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index if not exists post_saves_post on public.post_saves(post_id);
alter table public.post_saves enable row level security;
drop policy if exists ps_sel on public.post_saves; drop policy if exists ps_ins on public.post_saves; drop policy if exists ps_del on public.post_saves;
create policy ps_sel on public.post_saves for select using (user_id = auth.uid());
create policy ps_ins on public.post_saves for insert with check (user_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_id));
create policy ps_del on public.post_saves for delete using (user_id = auth.uid());
revoke all on public.post_saves from anon; revoke update on public.post_saves from authenticated;
grant select, insert, delete on public.post_saves to authenticated;

-- 6) Görselli gönderi: gönderi + görseller tek işlemde (RLS ve spam sınırları geçerli)
create or replace function public.create_post_media(p_kind text, p_body text, p_book uuid, p_tagged uuid, p_urls text[]) returns uuid
language plpgsql set search_path = public as $$
declare pid uuid; i int;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  if p_kind not in ('post','announcement','recommendation','discussion') then raise exception 'Bu tür görselle paylaşılamaz.'; end if;
  if coalesce(array_length(p_urls, 1), 0) > 6 then raise exception 'En fazla 6 görsel ekleyebilirsin.'; end if;
  insert into posts(author_id, kind, body, book_id, tagged_author_id) values (auth.uid(), p_kind, p_body, p_book, p_tagged) returning id into pid;
  for i in 1 .. coalesce(array_length(p_urls, 1), 0) loop
    insert into post_media(post_id, url, position) values (pid, p_urls[i], i - 1);
  end loop;
  return pid;
end $$;

-- 7) Topluluk akışı: takip edilenler ve kendi gönderilerin öne çıkar (2 gün öncelik), sonra zamana göre
create or replace function public.community_feed(p_filter text default 'all', p_limit int default 20, p_before_rank double precision default null)
returns table (id uuid, created_at timestamptz, rank double precision, author_id uuid, username text, avatar_url text, kind text, body text, edited_at timestamptz,
  book_id uuid, book_title text, book_cover text, quote_id uuid, tagged_author_id uuid, tagged_username text, like_count int, comment_count int,
  liked boolean, saved boolean, followed boolean, media text[])
language plpgsql stable set search_path = public as $$
#variable_conflict use_column
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  return query
  select * from (
    select p.id, p.created_at,
           extract(epoch from p.created_at)::double precision + case when p.author_id = me or f.followee_id is not null then 172800 else 0 end as rank,
           p.author_id, u.username, u.avatar_url, p.kind, p.body, p.edited_at,
           p.book_id, b.title, b.cover_url, p.quote_id, p.tagged_author_id, t.username,
           p.like_count, p.comment_count,
           exists (select 1 from post_likes l where l.post_id = p.id and l.user_id = me),
           exists (select 1 from post_saves s where s.post_id = p.id and s.user_id = me),
           (f.followee_id is not null),
           coalesce((select array_agg(m.url order by m.position) from post_media m where m.post_id = p.id), '{}'::text[])
    from posts p
    join profiles u on u.id = p.author_id
    left join books b on b.id = p.book_id
    left join profiles t on t.id = p.tagged_author_id
    left join follows f on f.follower_id = me and f.followee_id = p.author_id
    where (p.book_id is null or b.id is not null or p.author_id = me)
      and (p_filter = 'all'
        or (p_filter = 'books' and p.kind in ('recommendation','discussion'))
        or (p_filter = 'quotes' and p.kind = 'quote')
        or (p_filter = 'authors' and p.kind in ('announcement','event'))
        or (p_filter = 'following' and (f.followee_id is not null or p.author_id = me)))
  ) x
  where p_before_rank is null or x.rank < p_before_rank
  order by x.rank desc
  limit least(greatest(coalesce(p_limit, 20), 1), 30);
end $$;
revoke execute on function public.create_post_media(text, text, uuid, uuid, text[]), public.community_feed(text, int, double precision) from public, anon;
grant execute on function public.create_post_media(text, text, uuid, uuid, text[]), public.community_feed(text, int, double precision) to authenticated;
