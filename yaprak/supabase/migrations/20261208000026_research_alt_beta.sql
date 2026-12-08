-- Yaprak 2.0 / m26: Araştırma defteri, alternatif içerik (bonus), beta okuyucu sistemi.
-- Güvenlik ilkesi: yayımlanmamış bölüm politikalarına DOKUNULMAZ. Beta okuyucular taslağı yalnızca
-- süreli/yetkili RPC'lerle okur; tablolar yalnızca sahibine (ve kendi notuna) açıktır.

-- ===== Araştırma defteri (yalnızca sahibi) =====
create table public.research_notes (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  category text not null default 'Genel' check (char_length(category) between 1 and 40),
  title text not null check (char_length(title) between 1 and 160),
  body text not null default '' check (char_length(body) <= 20000),
  source_url text check (source_url is null or (char_length(source_url) <= 500 and source_url ~* '^https?://')),
  image_url text check (image_url is null or char_length(image_url) <= 500),
  character_ids uuid[] not null default '{}' check (cardinality(character_ids) <= 20),
  world_ids uuid[] not null default '{}' check (cardinality(world_ids) <= 20),
  chapter_ids uuid[] not null default '{}' check (cardinality(chapter_ids) <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_rn_book on public.research_notes(book_id, category, created_at desc);
alter table public.research_notes enable row level security;
create policy rn_sel on public.research_notes for select using (public.book_owner(book_id) = auth.uid());
create policy rn_ins on public.research_notes for insert with check (public.book_owner(book_id) = auth.uid());
create policy rn_upd on public.research_notes for update using (public.book_owner(book_id) = auth.uid()) with check (public.book_owner(book_id) = auth.uid());
create policy rn_del on public.research_notes for delete using (public.book_owner(book_id) = auth.uid());
revoke all on public.research_notes from anon, authenticated;
grant select, insert, update, delete on public.research_notes to authenticated;

-- ===== Alternatif içerik: alternatif bölüm/final, silinmiş sahne, ek bölüm (varsayılan özel; bonus olarak yayımlanabilir) =====
create table public.alt_content (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  kind text not null check (kind in ('alt_chapter','alt_ending','deleted_scene','extra_chapter','author_note')),
  title text not null check (char_length(title) between 1 and 160),
  content text not null default '' check (char_length(content) <= 200000),
  related_chapter_id uuid references public.book_chapters(id) on delete set null,
  is_bonus boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_alt_book on public.alt_content(book_id, kind, created_at desc);
create index idx_alt_chapter on public.alt_content(related_chapter_id) where related_chapter_id is not null;
alter table public.alt_content enable row level security;
create policy alt_owner on public.alt_content for all using (public.book_owner(book_id) = auth.uid()) with check (public.book_owner(book_id) = auth.uid());
-- Okurlar: yalnızca bonus işaretli ve yayımlanmış kitabın içeriğini görür
create policy alt_bonus_read on public.alt_content for select using (is_bonus and exists (select 1 from books b where b.id = book_id and b.visibility = 'published'));
revoke all on public.alt_content from anon, authenticated;
grant select on public.alt_content to anon;
grant select, insert, update, delete on public.alt_content to authenticated;
create or replace function public.alt_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.related_chapter_id is not null and (select book_id from book_chapters where id = new.related_chapter_id) is distinct from new.book_id then raise exception 'Bölüm başka bir kitaba ait.'; end if;
  if new.is_bonus and new.published_at is null then new.published_at := now(); end if;
  if not new.is_bonus then new.published_at := null; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger trg_alt_guard before insert or update on public.alt_content for each row execute function public.alt_guard();
revoke execute on function public.alt_guard() from public, anon, authenticated;

-- ===== Beta okuyucu =====
create table public.beta_invites (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  reader_id uuid not null references public.profiles(id) on delete cascade,
  scope text not null default 'all' check (scope in ('all','chapters')),
  chapter_ids uuid[] not null default '{}' check (cardinality(chapter_ids) <= 200),
  can_comment boolean not null default true,
  status text not null default 'invited' check (status in ('invited','accepted','declined','revoked')),
  expires_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now(),
  unique (book_id, reader_id)
);
create index idx_beta_reader on public.beta_invites(reader_id, status);
alter table public.beta_invites enable row level security;
create policy bi_sel on public.beta_invites for select using (public.book_owner(book_id) = auth.uid() or reader_id = auth.uid());
create policy bi_ins on public.beta_invites for insert with check (public.book_owner(book_id) = auth.uid() and reader_id <> auth.uid() and not public.is_blocked_pair(auth.uid(), reader_id) and status = 'invited');
create policy bi_upd on public.beta_invites for update using (public.book_owner(book_id) = auth.uid()) with check (public.book_owner(book_id) = auth.uid() and status in ('invited','revoked'));
create policy bi_del on public.beta_invites for delete using (public.book_owner(book_id) = auth.uid());
revoke all on public.beta_invites from anon, authenticated;
grant select, insert, update, delete on public.beta_invites to authenticated;
create or replace function public.beta_invite_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and (select count(*) from beta_invites where book_id = new.book_id and status in ('invited','accepted')) >= 20 then raise exception 'Bir kitap için en fazla 20 beta okuyucu davet edilebilir.'; end if;
  if new.expires_at > now() + interval '180 days' then raise exception 'Erişim süresi en fazla 180 gün olabilir.'; end if;
  return new;
end $$;
create trigger trg_beta_invite_guard before insert or update on public.beta_invites for each row execute function public.beta_invite_guard();
revoke execute on function public.beta_invite_guard() from public, anon, authenticated;

create table public.beta_notes (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  chapter_id uuid not null references public.book_chapters(id) on delete cascade,
  reader_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'comment' check (kind in ('comment','suggestion')),
  para_index int check (para_index is null or para_index between 0 and 100000),
  quote text not null default '' check (char_length(quote) <= 500),
  body text not null check (char_length(body) between 1 and 2000),
  suggested_text text check (suggested_text is null or char_length(suggested_text) <= 2000),
  status text not null default 'open' check (status in ('open','accepted','rejected')),
  created_at timestamptz not null default now()
);
create index idx_bn_chapter on public.beta_notes(chapter_id, created_at);
create index idx_bn_book on public.beta_notes(book_id, status);
create index idx_bn_reader on public.beta_notes(reader_id);
alter table public.beta_notes enable row level security;
create policy bn_sel on public.beta_notes for select using (public.book_owner(book_id) = auth.uid() or reader_id = auth.uid());
revoke all on public.beta_notes from anon, authenticated;
grant select on public.beta_notes to authenticated;   -- yazma yalnızca RPC ile

-- Erişim denetimi (tek merkez): kabul edilmiş, süresi dolmamış davet + bölüm kapsamda
create or replace function public.beta_can_read(p_chapter uuid, p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from book_chapters c join beta_invites i on i.book_id = c.book_id
    where c.id = p_chapter and i.reader_id = p_user and i.status = 'accepted' and i.expires_at > now()
      and (i.scope = 'all' or c.id = any (i.chapter_ids)))
$$;
revoke execute on function public.beta_can_read(uuid, uuid) from public, anon, authenticated;

create or replace function public.beta_answer(p_invite uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  update beta_invites set status = case when p_accept then 'accepted' else 'declined' end
   where id = p_invite and reader_id = auth.uid() and status = 'invited' and expires_at > now();
  if not found then raise exception 'Davet bulunamadı ya da süresi dolmuş.'; end if;
end $$;

create or replace function public.beta_my_invites() returns table (id uuid, book_id uuid, book_title text, cover_url text, author text, scope text, can_comment boolean, status text, expires_at timestamptz)
language sql stable security definer set search_path = public as $$
  select i.id, i.book_id, b.title, b.cover_url, p.username, i.scope, i.can_comment, i.status, i.expires_at
  from beta_invites i join books b on b.id = i.book_id join profiles p on p.id = b.author_id
  where i.reader_id = auth.uid() and i.status in ('invited','accepted') and i.expires_at > now() order by i.created_at desc
$$;

create or replace function public.beta_chapters(p_book uuid) returns table (id uuid, pos int, title text, word_count int)
language sql stable security definer set search_path = public as $$
  select c.id, c.position, c.title, c.word_count from book_chapters c
  where c.book_id = p_book and public.beta_can_read(c.id, auth.uid()) order by c.position
$$;

create or replace function public.beta_chapter(p_chapter uuid) returns table (id uuid, book_id uuid, book_title text, pos int, title text, content text, can_comment boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.beta_can_read(p_chapter, auth.uid()) then raise exception 'Bu bölüme erişimin yok.'; end if;
  return query select c.id, c.book_id, b.title, c.position, c.title, c.content, i.can_comment
    from book_chapters c join books b on b.id = c.book_id join beta_invites i on i.book_id = c.book_id and i.reader_id = auth.uid()
    where c.id = p_chapter;
end $$;

create or replace function public.beta_add_note(p_chapter uuid, p_kind text, p_para int, p_quote text, p_body text, p_suggested text) returns uuid
language plpgsql security definer set search_path = public as $$
declare b uuid; n uuid;
begin
  if not public.beta_can_read(p_chapter, auth.uid()) then raise exception 'Bu bölüme erişimin yok.'; end if;
  select c.book_id into b from book_chapters c where c.id = p_chapter;
  if not exists (select 1 from beta_invites where book_id = b and reader_id = auth.uid() and status = 'accepted' and can_comment) then raise exception 'Bu davette yorum yetkin yok.'; end if;
  if (select count(*) from beta_notes where chapter_id = p_chapter and reader_id = auth.uid()) >= 200 then raise exception 'Bu bölüm için not sınırına ulaştın.'; end if;
  insert into beta_notes(book_id, chapter_id, reader_id, kind, para_index, quote, body, suggested_text)
    values (b, p_chapter, auth.uid(), case when p_kind = 'suggestion' then 'suggestion' else 'comment' end, p_para, coalesce(left(p_quote, 500), ''), p_body,
            case when p_kind = 'suggestion' then nullif(left(p_suggested, 2000), '') end) returning id into n;
  return n;
end $$;

create or replace function public.beta_resolve(p_note uuid, p_status text) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('open','accepted','rejected') then raise exception 'Geçersiz durum.'; end if;
  update beta_notes n set status = p_status where n.id = p_note and public.book_owner(n.book_id) = auth.uid();
  if not found then raise exception 'Not bulunamadı.'; end if;
end $$;
grant execute on function public.beta_answer(uuid, boolean), public.beta_my_invites(), public.beta_chapters(uuid), public.beta_chapter(uuid), public.beta_add_note(uuid, text, int, text, text, text), public.beta_resolve(uuid, text) to authenticated;
revoke execute on function public.beta_answer(uuid, boolean), public.beta_my_invites(), public.beta_chapters(uuid), public.beta_chapter(uuid), public.beta_add_note(uuid, text, int, text, text, text), public.beta_resolve(uuid, text) from anon, public;
