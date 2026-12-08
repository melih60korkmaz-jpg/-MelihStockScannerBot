-- Yaprak 2.0 / Aşama 3: Yaprak Dünyası (bahçe), seçimli hikâyeler, karakter ansiklopedisi, kulüp geliştirmeleri

-- ===================== Bahçe =====================
create table public.garden_visits (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  visitor_id uuid not null references public.profiles(id) on delete cascade,
  day date not null default current_date,
  primary key (owner_id, visitor_id, day)
);
create index idx_gv_visitor on public.garden_visits(visitor_id);
alter table public.garden_visits enable row level security;
create policy gv_read on public.garden_visits for select using (owner_id = auth.uid());   -- yazma yalnızca visit_garden()

-- Bahçe gerçek veriden hesaplanır: ağaç aşaması = okunan bölüm / toplam bölüm
create or replace function public.garden(p_user uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); prof profiles%rowtype; allowed boolean; res jsonb; dom text;
begin
  if me is null then raise exception 'oturum gerekli'; end if;
  select * into prof from profiles where id = p_user; if not found then raise exception 'Kullanıcı bulunamadı'; end if;
  allowed := p_user = me or (prof.garden_public and not prof.suspended and not public.is_blocked_pair(me, p_user)
             and (not prof.is_private or exists (select 1 from follows where follower_id = me and followee_id = p_user)));
  if not allowed then return jsonb_build_object('hidden', true, 'username', prof.username, 'avatar_url', prof.avatar_url, 'owner', false); end if;
  select c.slug into dom from chapter_reads r join books b on b.id = r.book_id join book_categories c on c.id = b.category_id
    where r.user_id = p_user group by c.slug order by count(*) desc limit 1;
  return jsonb_build_object(
    'hidden', false, 'owner', p_user = me, 'username', prof.username, 'display_name', prof.display_name, 'avatar_url', prof.avatar_url,
    'theme', coalesce(dom, 'default'),
    'streak', public.reader_streak(p_user),
    'completed', (select count(*) from reading_progress where user_id = p_user and completed),
    'hours', (select coalesce(sum(seconds), 0) / 3600.0 from reading_days where user_id = p_user),
    'trees', (select coalesce(jsonb_agg(t order by (t->>'updated_at') desc), '[]'::jsonb) from (
        select jsonb_build_object('book_id', b.id, 'title', b.title, 'cover_url', b.cover_url,
          'category', c.slug, 'completed', rp.completed,
          'read', (select count(*) from chapter_reads r where r.user_id = p_user and r.book_id = b.id),
          'total', greatest(b.chapter_count, 1),
          'stage', case when rp.completed then 4
                        when (select count(*) from chapter_reads r where r.user_id = p_user and r.book_id = b.id)::numeric / greatest(b.chapter_count, 1) >= 0.66 then 3
                        when (select count(*) from chapter_reads r where r.user_id = p_user and r.book_id = b.id)::numeric / greatest(b.chapter_count, 1) >= 0.25 then 2 else 1 end,
          'favorite', exists (select 1 from shelf_books sb join reading_shelves s on s.id = sb.shelf_id where s.user_id = p_user and s.system_key = 'favorites' and sb.book_id = b.id),
          'updated_at', rp.updated_at) t
        from reading_progress rp join books b on b.id = rp.book_id left join book_categories c on c.id = b.category_id
        where rp.user_id = p_user and b.visibility = 'published' order by rp.updated_at desc limit 60) x),
    'author_trees', (select coalesce(jsonb_agg(jsonb_build_object('book_id', b.id, 'title', b.title, 'cover_url', b.cover_url, 'reads', b.read_count,
          'stage', case when b.read_count >= 1000 then 4 when b.read_count >= 100 then 3 when b.read_count >= 10 then 2 else 1 end) order by b.read_count desc), '[]'::jsonb)
        from books b where b.author_id = p_user and b.visibility = 'published'),
    'visits', case when p_user = me then (select count(*) from garden_visits where owner_id = me) end,
    'recent_visitors', case when p_user = me then (select coalesce(jsonb_agg(jsonb_build_object('username', u.username, 'day', v.day)), '[]'::jsonb)
        from (select * from garden_visits where owner_id = me order by day desc limit 5) v join profiles u on u.id = v.visitor_id) end);
end $$;
create or replace function public.visit_garden(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or p_user = me then return; end if;
  if (public.garden(p_user)->>'hidden')::boolean then return; end if;
  insert into garden_visits(owner_id, visitor_id) values (p_user, me) on conflict do nothing;
  if found and not exists (select 1 from notifications where user_id = p_user and actor_id = me and type = 'garden' and created_at > now() - interval '1 day') then
    insert into notifications(user_id, actor_id, type) values (p_user, me, 'garden');
  end if;
end $$;
grant execute on function public.garden(uuid), public.visit_garden(uuid) to authenticated;

-- ===================== Seçimli hikâyeler =====================
alter table public.books add column if not exists interactive boolean not null default false;
alter table public.book_chapters add column if not exists is_ending boolean not null default false;
create table public.story_choices (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  from_chapter_id uuid not null references public.book_chapters(id) on delete cascade,
  to_chapter_id uuid not null references public.book_chapters(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 120),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  check (from_chapter_id <> to_chapter_id)
);
create table public.reader_choices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  choice_id uuid not null references public.story_choices(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, choice_id)
);
create index idx_sc_book on public.story_choices(book_id);
create index idx_sc_from on public.story_choices(from_chapter_id);
create index idx_sc_to on public.story_choices(to_chapter_id);
create index idx_rc_choice on public.reader_choices(choice_id);
create index idx_rc_book on public.reader_choices(book_id);
alter table public.story_choices enable row level security; alter table public.reader_choices enable row level security;
create or replace function public.choice_count(c uuid) returns int language sql stable security definer set search_path = public as $$ select count(*)::int from story_choices where from_chapter_id = c $$;
revoke execute on function public.choice_count(uuid) from public, anon;
grant execute on function public.choice_count(uuid) to authenticated;
create policy sc_read on public.story_choices for select using (
  public.book_owner(book_id) = auth.uid() or public.is_collab(book_id, auth.uid())
  or (exists (select 1 from books b where b.id = book_id and b.visibility = 'published' and b.interactive)
      and exists (select 1 from book_chapters c where c.id = from_chapter_id and c.status = 'published')));
create policy sc_write on public.story_choices for all using (public.book_owner(book_id) = auth.uid())
  with check (public.book_owner(book_id) = auth.uid()
    and exists (select 1 from book_chapters c where c.id = from_chapter_id and c.book_id = story_choices.book_id)
    and exists (select 1 from book_chapters c where c.id = to_chapter_id and c.book_id = story_choices.book_id)
    and public.choice_count(from_chapter_id) < 6);
create policy rc_own on public.reader_choices for select using (user_id = auth.uid());
create policy rc_ins on public.reader_choices for insert with check (user_id = auth.uid()
  and exists (select 1 from story_choices s join books b on b.id = s.book_id where s.id = choice_id and s.book_id = reader_choices.book_id and b.visibility = 'published' and b.interactive));
create policy rc_del on public.reader_choices for delete using (user_id = auth.uid());

create or replace function public.choice_stats(p_book uuid) returns table (choice_id uuid, label text, from_title text, to_title text, picks bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if public.book_owner(p_book) is distinct from auth.uid() then raise exception 'Yetkin yok.'; end if;
  return query select s.id, s.label, f.title, t.title, (select count(*) from reader_choices r where r.choice_id = s.id)
    from story_choices s join book_chapters f on f.id = s.from_chapter_id join book_chapters t on t.id = s.to_chapter_id where s.book_id = p_book order by f.position, s.sort;
end $$;
grant execute on function public.choice_stats(uuid) to authenticated;

-- ===================== Karakter ansiklopedisi =====================
create table public.book_characters (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  image_url text,
  age text check (char_length(age) <= 30),
  traits text check (char_length(traits) <= 300),
  backstory text check (char_length(backstory) <= 3000),
  role text check (char_length(role) <= 100),
  reveal_position int check (reveal_position is null or reveal_position >= 1),   -- N. bölüme ulaşan okur görür
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create table public.character_relations (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  a_id uuid not null references public.book_characters(id) on delete cascade,
  b_id uuid not null references public.book_characters(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  check (a_id <> b_id)
);
create index idx_bchar_book on public.book_characters(book_id, sort);
create index idx_crel_book on public.character_relations(book_id);
create index idx_crel_a on public.character_relations(a_id);
create index idx_crel_b on public.character_relations(b_id);
alter table public.book_characters enable row level security; alter table public.character_relations enable row level security;

create or replace function public.character_count(b uuid) returns int language sql stable security definer set search_path = public as $$ select count(*)::int from book_characters where book_id = b $$;
revoke execute on function public.character_count(uuid) from public, anon;
grant execute on function public.character_count(uuid) to authenticated;
create or replace function public.can_see_character(p_book uuid, p_reveal int) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from books b where b.id = p_book and b.visibility = 'published' or (b.id = p_book and b.author_id = auth.uid()))
     and (p_reveal is null or public.book_owner(p_book) = auth.uid() or public.is_collab(p_book, auth.uid())
          or exists (select 1 from chapter_reads r join book_chapters c on c.id = r.chapter_id where r.user_id = auth.uid() and r.book_id = p_book and c.position >= p_reveal)) $$;
create policy bch_read on public.book_characters for select using (public.can_see_character(book_id, reveal_position) or public.is_collab(book_id, auth.uid()));
create policy bch_write on public.book_characters for all using (public.book_owner(book_id) = auth.uid())
  with check (public.book_owner(book_id) = auth.uid() and public.character_count(book_id) < 60);
create policy crel_read on public.character_relations for select using (
  exists (select 1 from book_characters a where a.id = a_id and (public.can_see_character(a.book_id, a.reveal_position) or public.book_owner(a.book_id) = auth.uid()))
  and exists (select 1 from book_characters b where b.id = b_id and (public.can_see_character(b.book_id, b.reveal_position) or public.book_owner(b.book_id) = auth.uid())));
create policy crel_write on public.character_relations for all using (public.book_owner(book_id) = auth.uid())
  with check (public.book_owner(book_id) = auth.uid()
    and exists (select 1 from book_characters a where a.id = a_id and a.book_id = character_relations.book_id)
    and exists (select 1 from book_characters b where b.id = b_id and b.book_id = character_relations.book_id));
grant execute on function public.can_see_character(uuid, int) to authenticated, anon;

-- ===================== Okuma kulüpleri: tür, duyuru, haftalık plan, ilerleme =====================
alter table public.reading_groups add column if not exists kind text not null default 'public' check (kind in ('public','invite','private'));
update public.reading_groups set kind = case when is_public then 'public' else 'private' end;
create or replace function public.group_kind_sync() returns trigger language plpgsql as $$
begin
  -- Eski istemciler is_public gönderir; kind ile tutarlı tutulur
  if tg_op = 'INSERT' then
    if new.kind = 'public' and not new.is_public then new.kind := 'private'; end if;
  elsif new.kind is not distinct from old.kind and new.is_public is distinct from old.is_public then
    new.kind := case when not new.is_public then 'private' when old.kind = 'private' then 'public' else old.kind end;
  end if;
  new.is_public := new.kind <> 'private';
  return new;
end $$;
create trigger group_kind_sync_trg before insert or update of kind, is_public on public.reading_groups for each row execute function public.group_kind_sync();
revoke execute on function public.group_kind_sync() from public, anon, authenticated;
revoke select on public.reading_groups from authenticated, anon;
grant select (id, owner_id, name, description, is_public, kind, book_id, weekly_goal, member_count, created_at) on public.reading_groups to anon, authenticated;

create or replace function public.join_club(p_group uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'oturum gerekli'; end if;
  if not exists (select 1 from reading_groups where id = p_group and kind = 'public') then raise exception 'Bu kulübe yalnızca davet koduyla katılabilirsin.'; end if;
  insert into group_members(group_id, user_id) values (p_group, auth.uid()) on conflict do nothing;
end $$;

alter table public.group_posts add column if not exists kind text not null default 'post' check (kind in ('post','announcement'));
drop policy if exists gp_ins on public.group_posts;
create policy gp_ins on public.group_posts for insert with check (user_id = auth.uid() and public.is_group_member(group_id, auth.uid())
  and (kind = 'post' or public.is_group_admin(group_id, auth.uid())));
create or replace function public.club_announce() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'announcement' then
    insert into notifications(user_id, actor_id, type, ref_id) select m.user_id, new.user_id, 'club', new.group_id from group_members m where m.group_id = new.group_id and m.user_id <> new.user_id;
  end if;
  return null;
end $$;
create trigger club_announce_trg after insert on public.group_posts for each row execute function public.club_announce();
revoke execute on function public.club_announce() from public, anon, authenticated;

create table public.group_plan (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.reading_groups(id) on delete cascade,
  week_start date not null,
  title text not null check (char_length(title) between 2 and 100),
  chapter_from int check (chapter_from >= 1),
  chapter_to int check (chapter_to >= 1),
  note text check (char_length(note) <= 300),
  created_by uuid not null references public.profiles(id) on delete cascade,
  check (chapter_to is null or chapter_from is null or chapter_to >= chapter_from)
);
create index idx_gplan_group on public.group_plan(group_id, week_start);
create index idx_gplan_user on public.group_plan(created_by);
alter table public.group_plan enable row level security;
create policy gpl_read on public.group_plan for select using (public.is_group_member(group_id, auth.uid()) or exists (select 1 from reading_groups g where g.id = group_id and g.is_public));
create policy gpl_ins on public.group_plan for insert with check (created_by = auth.uid() and public.is_group_admin(group_id, auth.uid()));
create policy gpl_del on public.group_plan for delete using (public.is_group_admin(group_id, auth.uid()));

create or replace function public.club_progress(p_group uuid) returns table (user_id uuid, username text, avatar_url text, chapters_read bigint, chapters_total int, completed boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare bk uuid;
begin
  if not public.is_group_member(p_group, auth.uid()) then raise exception 'Yalnızca üyeler görebilir.'; end if;
  select book_id into bk from reading_groups where id = p_group;
  if bk is null then return; end if;
  return query select m.user_id, p.username, p.avatar_url,
    (select count(*) from chapter_reads r where r.user_id = m.user_id and r.book_id = bk),
    (select b.chapter_count from books b where b.id = bk),
    coalesce((select rp.completed from reading_progress rp where rp.user_id = m.user_id and rp.book_id = bk), false)
  from group_members m join profiles p on p.id = m.user_id where m.group_id = p_group order by 4 desc;
end $$;
grant execute on function public.club_progress(uuid) to authenticated;

-- Gerçek zamanlı: mesajlar ve kulüp gönderileri (RLS realtime'da da geçerli)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.messages; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.group_posts; exception when duplicate_object then null; end;
  end if;
end $$;
-- Yalnızca bu migration'ın tablolarına izin (sütun bazlı gizlilik yetkilerini ezmemek için 'all tables' kullanılmaz)
grant select, insert, update, delete on public.garden_visits, public.story_choices, public.reader_choices, public.book_characters, public.character_relations, public.group_plan to authenticated;
revoke insert, update, delete on public.garden_visits, public.story_choices, public.reader_choices, public.book_characters, public.character_relations, public.group_plan from anon;
