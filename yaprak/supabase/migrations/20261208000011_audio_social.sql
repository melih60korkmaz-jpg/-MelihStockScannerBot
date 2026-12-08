-- Yaprak 2.0 / Aşama 4: sesli bölümler, topluluk gönderileri, ana sayfa akışı

-- ===================== Sesli bölümler =====================
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('chapter-audio','chapter-audio',true, 31457280, array['audio/mpeg','audio/mp4','audio/x-m4a','audio/aac','audio/wav','audio/webm']) on conflict (id) do nothing;
drop policy if exists st_read on storage.objects; drop policy if exists st_ins on storage.objects;
drop policy if exists st_upd on storage.objects; drop policy if exists st_del on storage.objects;
create policy st_read on storage.objects for select using (bucket_id in ('covers','avatars','chapter-images','chapter-audio'));
create policy st_ins on storage.objects for insert to authenticated with check (bucket_id in ('covers','avatars','chapter-images','chapter-audio') and (storage.foldername(name))[1] = auth.uid()::text);
create policy st_upd on storage.objects for update to authenticated using (bucket_id in ('covers','avatars','chapter-images','chapter-audio') and (storage.foldername(name))[1] = auth.uid()::text);
create policy st_del on storage.objects for delete to authenticated using (bucket_id in ('covers','avatars','chapter-images','chapter-audio') and (storage.foldername(name))[1] = auth.uid()::text);

create table public.chapter_audio (
  chapter_id uuid primary key references public.book_chapters(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  narrator_id uuid not null references public.profiles(id) on delete cascade,
  url text not null check (char_length(url) <= 600),
  duration_seconds int not null check (duration_seconds between 1 and 14400),
  size_bytes int check (size_bytes is null or size_bytes between 1 and 31457280),
  created_at timestamptz not null default now()
);
create table public.audio_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  chapter_id uuid not null references public.book_chapters(id) on delete cascade,
  position_seconds real not null default 0 check (position_seconds >= 0),
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, chapter_id)
);
create index idx_ca_book on public.chapter_audio(book_id);
create index idx_ca_narrator on public.chapter_audio(narrator_id);
create index idx_ap_chapter on public.audio_progress(chapter_id);
alter table public.chapter_audio enable row level security; alter table public.audio_progress enable row level security;
create policy aud_read on public.chapter_audio for select using (
  public.can_edit_chapter(chapter_id, auth.uid()) or public.book_owner(book_id) = auth.uid()
  or exists (select 1 from book_chapters c join books b on b.id = c.book_id where c.id = chapter_id and c.status = 'published' and b.visibility = 'published'));
create policy aud_ins on public.chapter_audio for insert with check (narrator_id = auth.uid() and public.can_edit_chapter(chapter_id, auth.uid())
  and exists (select 1 from book_chapters c where c.id = chapter_id and c.book_id = chapter_audio.book_id));
create policy aud_upd on public.chapter_audio for update using (narrator_id = auth.uid() or public.book_owner(book_id) = auth.uid())
  with check (narrator_id = auth.uid() or public.book_owner(book_id) = auth.uid());
create policy aud_del on public.chapter_audio for delete using (narrator_id = auth.uid() or public.book_owner(book_id) = auth.uid());
create policy aprog_all on public.audio_progress for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.audiobooks(p_limit int default 30) returns table (book_id uuid, title text, cover_url text, author text, author_id uuid, chapters bigint, seconds bigint)
language sql stable security definer set search_path = public as $$
  select b.id, b.title, b.cover_url, p.username, b.author_id, count(*), sum(a.duration_seconds)::bigint
  from chapter_audio a join book_chapters c on c.id = a.chapter_id and c.status = 'published' join books b on b.id = a.book_id and b.visibility = 'published'
  join profiles p on p.id = b.author_id
  group by b.id, p.username order by max(a.created_at) desc limit least(p_limit, 100);
$$;
grant execute on function public.audiobooks(int) to authenticated;

-- ===================== Topluluk gönderileri =====================
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'post' check (kind in ('post','announcement','discussion','quote','event')),
  body text not null check (char_length(body) between 1 and 1500),
  book_id uuid references public.books(id) on delete cascade,
  quote_id uuid references public.quotes(id) on delete cascade,
  event_at timestamptz,
  like_count int not null default 0,
  comment_count int not null default 0,
  created_at timestamptz not null default now(),
  check (kind <> 'event' or event_at is not null),
  check (kind <> 'discussion' or book_id is not null),
  check (kind <> 'quote' or quote_id is not null)
);
create table public.post_likes (post_id uuid not null references public.posts(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, primary key (post_id, user_id));
create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index idx_posts_author on public.posts(author_id, created_at desc);
create index idx_posts_book on public.posts(book_id, created_at desc);
create index idx_posts_quote on public.posts(quote_id);
create index idx_pl_user on public.post_likes(user_id);
create index idx_pc_post on public.post_comments(post_id, created_at);
create index idx_pc_user on public.post_comments(user_id);
alter table public.posts enable row level security; alter table public.post_likes enable row level security; alter table public.post_comments enable row level security;

create policy posts_read on public.posts for select using (
  not exists (select 1 from blocked_users x where (x.blocker_id = auth.uid() and x.blocked_id = posts.author_id) or (x.blocker_id = posts.author_id and x.blocked_id = auth.uid()))
  and (book_id is null or exists (select 1 from books b where b.id = posts.book_id and b.visibility = 'published') or author_id = auth.uid()));
create policy posts_ins on public.posts for insert with check (
  author_id = auth.uid() and like_count = 0 and comment_count = 0
  and not exists (select 1 from profiles where id = auth.uid() and suspended)
  and (case kind
        when 'post' then book_id is null and quote_id is null
        when 'discussion' then exists (select 1 from books b where b.id = book_id and b.visibility = 'published')
        when 'quote' then exists (select 1 from quotes q where q.id = quote_id and q.user_id = auth.uid() and q.is_public)
        else exists (select 1 from books b where b.author_id = auth.uid() and b.visibility = 'published') and (book_id is null or exists (select 1 from books b where b.id = book_id and b.author_id = auth.uid()))
       end));
create policy posts_upd on public.posts for update using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy posts_del on public.posts for delete using (author_id = auth.uid() or public.is_staff() or public.book_owner(book_id) = auth.uid());
create policy pl_read on public.post_likes for select using (user_id = auth.uid());
create policy pl_ins on public.post_likes for insert with check (user_id = auth.uid() and exists (select 1 from posts p where p.id = post_id));
create policy pl_del on public.post_likes for delete using (user_id = auth.uid());
create policy pc_read on public.post_comments for select using (exists (select 1 from posts p where p.id = post_id)
  and not exists (select 1 from blocked_users x where x.blocker_id = auth.uid() and x.blocked_id = post_comments.user_id));
create policy pc_ins on public.post_comments for insert with check (user_id = auth.uid() and exists (select 1 from posts p where p.id = post_id)
  and not exists (select 1 from profiles where id = auth.uid() and suspended));
create policy pc_del on public.post_comments for delete using (user_id = auth.uid() or public.is_staff() or exists (select 1 from posts p where p.id = post_id and p.author_id = auth.uid()));

create or replace function public.post_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if current_user in ('anon','authenticated') then
      new.like_count := old.like_count; new.comment_count := old.comment_count; new.author_id := old.author_id;
      new.kind := old.kind; new.book_id := old.book_id; new.quote_id := old.quote_id;
    end if;
    return new;
  end if;
  if (select count(*) from posts where author_id = new.author_id and created_at > now() - interval '1 day') >= 30 then raise exception 'Günlük paylaşım sınırına ulaştın.'; end if;
  new.body := btrim(new.body);
  if new.body = '' then raise exception 'Gönderi boş olamaz.'; end if;
  return new;
end $$;
create trigger post_guard_trg before insert or update on public.posts for each row execute function public.post_guard();
create or replace function public.post_counts() returns trigger language plpgsql security definer set search_path = public as $$
declare pid uuid := coalesce(new.post_id, old.post_id); owner uuid;
begin
  update posts set like_count = (select count(*) from post_likes where post_id = pid), comment_count = (select count(*) from post_comments where post_id = pid) where id = pid;
  if tg_op = 'INSERT' and tg_table_name = 'post_comments' then
    select author_id into owner from posts where id = pid;
    if owner <> new.user_id then insert into notifications(user_id, actor_id, type, ref_id) values (owner, new.user_id, 'post_comment', pid); end if;
  end if;
  return null;
end $$;
create trigger post_likes_cnt after insert or delete on public.post_likes for each row execute function public.post_counts();
create trigger post_comments_cnt after insert or delete on public.post_comments for each row execute function public.post_counts();
revoke execute on function public.post_guard(), public.post_counts() from public, anon, authenticated;

-- Ana sayfa akışı: takip edilen yazarların gönderileri + yeni yayımlanan bölümler (gerçek veri)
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
      and not public.is_blocked_pair(me, p.author_id) and (p.book_id is null or b.visibility = 'published')
    union all
    select 'chapter'::text, c.id, c.published_at, b.author_id, u.username, u.avatar_url, null::text, null::text, b.id, b.title, c.id, c.title, null::uuid, null::timestamptz,
           c.like_count, 0, false
    from book_chapters c join books b on b.id = c.book_id and b.visibility = 'published' join profiles u on u.id = b.author_id
    where c.status = 'published' and c.published_at > now() - interval '21 days'
      and exists (select 1 from follows f where f.follower_id = me and f.followee_id = b.author_id) and not public.is_blocked_pair(me, b.author_id)
  ) x(type, id, created_at, author_id, username, avatar_url, kind, body, book_id, book_title, chapter_id, chapter_title, quote_id, event_at, like_count, comment_count, liked)
  where p_before is null or x.created_at < p_before
  order by x.created_at desc limit least(greatest(p_limit, 1), 60);
end $$;
grant execute on function public.home_feed(int, timestamptz) to authenticated;

-- ===================== Yönetim: yeni içerik türleri bildirilebilir =====================
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in ('book','chapter','comment','user','post','quote'));
create or replace function public.admin_reports(p_status text default 'open')
returns table (id uuid, target_type text, target_id uuid, reason text, status text, created_at timestamptz, reporter text, summary text, book_id uuid, owner_id uuid, owner_name text, same_target bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_staff();
  return query
  select r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at, rp.username,
    case r.target_type when 'book' then b.title when 'chapter' then c.title when 'comment' then left(m.body, 200) when 'post' then left(po.body, 200) when 'quote' then left(q.body, 200) else u.username end,
    case r.target_type when 'book' then b.id when 'chapter' then c.book_id when 'comment' then m.book_id when 'post' then po.book_id when 'quote' then q.book_id else null end,
    case r.target_type when 'book' then b.author_id when 'chapter' then cb.author_id when 'comment' then m.user_id when 'post' then po.author_id when 'quote' then q.user_id else u.id end,
    op.username,
    (select count(*) from reports x where x.target_type = r.target_type and x.target_id = r.target_id)
  from reports r
  join profiles rp on rp.id = r.reporter_id
  left join books b on r.target_type = 'book' and b.id = r.target_id
  left join book_chapters c on r.target_type = 'chapter' and c.id = r.target_id
  left join books cb on cb.id = c.book_id
  left join comments m on r.target_type = 'comment' and m.id = r.target_id
  left join posts po on r.target_type = 'post' and po.id = r.target_id
  left join quotes q on r.target_type = 'quote' and q.id = r.target_id
  left join profiles u on r.target_type = 'user' and u.id = r.target_id
  left join profiles op on op.id = case r.target_type when 'book' then b.author_id when 'chapter' then cb.author_id when 'comment' then m.user_id when 'post' then po.author_id when 'quote' then q.user_id else u.id end
  where p_status = 'all' or r.status = p_status
  order by r.created_at desc limit 100;
end $$;
create or replace function public.admin_act(p_report uuid, p_action text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r reports%rowtype;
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

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.posts; exception when duplicate_object then null; end;
  end if;
end $$;
-- Yalnızca bu migration'ın tablolarına izin (sütun bazlı gizlilik yetkilerini ezmemek için 'all tables' kullanılmaz)
grant select, insert, update, delete on public.chapter_audio, public.audio_progress, public.posts, public.post_likes, public.post_comments to authenticated;
revoke insert, update, delete on public.chapter_audio, public.audio_progress, public.posts, public.post_likes, public.post_comments from anon;
