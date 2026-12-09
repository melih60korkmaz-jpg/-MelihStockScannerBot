-- Yaprak m62: Satır içi (herkese açık) yorumlar + kitap yorumu beğenisi.
-- anchor = {p: paragraf sırası (ipucu), q: seçilen metin (1..300), pre/suf: bağlam (<=60), s/e: paragraf içi konum (ipucu)}.
-- Çözümleme istemcide metin-alıntı eşleştirmesiyle yapılır; bölüm düzenlenince bulunamazsa "yetim" listelenir, silinmez.
alter table public.comments add column if not exists anchor jsonb;
alter table public.comments add column if not exists like_count int not null default 0;

create or replace function public.comments_anchor_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare pc uuid; pch uuid;
begin
  if new.parent_id is not null then
    select book_id, chapter_id into pc, pch from comments where id = new.parent_id;
    if pc is distinct from new.book_id or pch is distinct from new.chapter_id then
      raise exception 'Yanıt, ana yorumla aynı kitap ve bölümde olmalı' using errcode = '23514';
    end if;
  end if;
  if new.anchor is not null then
    if new.chapter_id is null or new.parent_id is not null then
      raise exception 'Satır içi yorum bir bölüme bağlı ana yorum olmalı' using errcode = '23514';
    end if;
    if jsonb_typeof(new.anchor) <> 'object'
       or jsonb_typeof(new.anchor->'q') is distinct from 'string'
       or char_length(new.anchor->>'q') not between 1 and 300
       or jsonb_typeof(new.anchor->'p') is distinct from 'number'
       or (new.anchor->>'p')::numeric < 0 or (new.anchor->>'p')::numeric > 100000
       or char_length(coalesce(new.anchor->>'pre','')) > 60
       or char_length(coalesce(new.anchor->>'suf','')) > 60
       or pg_column_size(new.anchor) > 1500 then
      raise exception 'Geçersiz yorum bağlantısı' using errcode = '23514';
    end if;
    if tg_op = 'UPDATE' and new.anchor is distinct from old.anchor then
      raise exception 'Yorum bağlantısı değiştirilemez' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists comments_anchor_guard on public.comments;
create trigger comments_anchor_guard before insert or update on public.comments
  for each row execute function public.comments_anchor_guard();

create table if not exists public.book_comment_likes (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
alter table public.book_comment_likes enable row level security;
grant select, insert, delete on public.book_comment_likes to authenticated;
create policy bcl_read on public.book_comment_likes for select using (
  user_id = auth.uid() or exists (select 1 from comments c where c.id = comment_id));
create policy bcl_ins on public.book_comment_likes for insert with check (
  user_id = auth.uid()
  and exists (select 1 from comments c where c.id = comment_id)
  and not exists (select 1 from profiles where id = auth.uid() and suspended));
create policy bcl_del on public.book_comment_likes for delete using (user_id = auth.uid());

create or replace function public.bcl_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update comments set like_count = like_count + 1 where id = new.comment_id;
  else update comments set like_count = greatest(like_count - 1, 0) where id = old.comment_id; end if;
  return null;
end $$;
drop trigger if exists bcl_count on public.book_comment_likes;
create trigger bcl_count after insert or delete on public.book_comment_likes for each row execute function public.bcl_count();

-- Bölümün satır içi yorumları (SECURITY INVOKER: com_read + engelleme + yaş kuralları aynen geçerli).
-- Spoiler/ulaşılmamış bölüm yorumlarının gövdesi sunucuda gizlenir.
create or replace function public.chapter_inline_comments(p_chapter uuid)
returns table (id uuid, user_id uuid, username text, body text, anchor jsonb, is_spoiler boolean, like_count int, liked boolean, reply_count bigint, created_at timestamptz, locked boolean)
language sql stable security invoker set search_path = public as $$
  with ch as (select c.id, c.book_id, c.position from book_chapters c where c.id = p_chapter),
  me as (
    select coalesce((select c2.position from reading_progress rp join book_chapters c2 on c2.id = rp.chapter_id where rp.user_id = auth.uid() and rp.book_id = ch.book_id), 0) as reached,
           coalesce((select rp.completed from reading_progress rp where rp.user_id = auth.uid() and rp.book_id = ch.book_id), false) as done,
           exists (select 1 from books b where b.id = ch.book_id and b.author_id = auth.uid()) as is_author,
           ch.position as pos
    from ch)
  select cm.id, cm.user_id, p.username,
         case when lk then null else cm.body end, cm.anchor, cm.is_spoiler, cm.like_count,
         exists (select 1 from book_comment_likes l where l.comment_id = cm.id and l.user_id = auth.uid()),
         (select count(*) from comments r where r.parent_id = cm.id),
         cm.created_at, lk
  from comments cm
  join profiles p on p.id = cm.user_id
  cross join me
  cross join lateral (select (not (me.is_author or cm.user_id = auth.uid() or me.done) and (me.pos > me.reached or cm.is_spoiler)) as lk) lx
  where cm.chapter_id = p_chapter and cm.parent_id is null and cm.anchor is not null
  order by cm.created_at desc limit 300
$$;
grant execute on function public.chapter_inline_comments(uuid) to authenticated;
revoke execute on function public.chapter_inline_comments(uuid) from anon, public;
create index if not exists bcl_user_idx on public.book_comment_likes(user_id);
create index if not exists comments_chapter_anchor_idx on public.comments(chapter_id, created_at desc) where anchor is not null;
