-- Kelime düzeyinde vurgu + yönetim paneli

-- ===== Vurgu aralıkları =====
alter table public.highlights add column start_char int, add column end_char int;
alter table public.highlights add constraint hl_range check ((start_char is null and end_char is null) or (start_char >= 0 and end_char > start_char));
alter table public.highlights drop constraint highlights_user_id_chapter_id_para_index_key;
create unique index highlights_whole_uq on public.highlights(user_id, chapter_id, para_index) where start_char is null;
create unique index highlights_range_uq on public.highlights(user_id, chapter_id, para_index, start_char, end_char) where start_char is not null;
create or replace function public.limit_highlights() returns trigger language plpgsql as $$
begin
  if (select count(*) from highlights where user_id = new.user_id and chapter_id = new.chapter_id) >= 300 then
    raise exception 'Bir bölümde en fazla 300 vurgu yapabilirsin.'; end if;
  return new;
end $$;
create trigger highlights_limit before insert on public.highlights for each row execute function public.limit_highlights();
revoke execute on function public.limit_highlights() from public, anon, authenticated;

-- ===== Yönetim paneli =====
create table public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null, target_type text, target_id uuid, note text,
  created_at timestamptz not null default now()
);
alter table public.admin_actions enable row level security;
create policy aa_read on public.admin_actions for select using (public.is_staff());
grant select on public.admin_actions to authenticated;

create or replace function public.require_staff() returns void language plpgsql stable security definer set search_path = public as $$
begin if not public.is_staff() then raise exception 'Bu işlem için yetkin yok.'; end if; end $$;

create or replace function public.admin_overview() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_staff();
  return jsonb_build_object(
    'users', (select count(*) from profiles), 'suspended', (select count(*) from profiles where suspended),
    'books', (select count(*) from books where visibility = 'published'), 'removed_books', (select count(*) from books where visibility = 'removed'),
    'chapters', (select count(*) from book_chapters where status = 'published'), 'comments', (select count(*) from comments),
    'open_reports', (select count(*) from reports where status = 'open'), 'picks', (select count(*) from editor_picks));
end $$;

create or replace function public.admin_reports(p_status text default 'open')
returns table (id uuid, target_type text, target_id uuid, reason text, status text, created_at timestamptz, reporter text, summary text, book_id uuid, owner_id uuid, owner_name text, same_target bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_staff();
  return query
  select r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at, rp.username,
    case r.target_type when 'book' then b.title when 'chapter' then c.title when 'comment' then left(m.body, 200) else u.username end,
    case r.target_type when 'book' then b.id when 'chapter' then c.book_id when 'comment' then m.book_id else null end,
    case r.target_type when 'book' then b.author_id when 'chapter' then cb.author_id when 'comment' then m.user_id else u.id end,
    op.username,
    (select count(*) from reports x where x.target_type = r.target_type and x.target_id = r.target_id)
  from reports r
  join profiles rp on rp.id = r.reporter_id
  left join books b on r.target_type = 'book' and b.id = r.target_id
  left join book_chapters c on r.target_type = 'chapter' and c.id = r.target_id
  left join books cb on cb.id = c.book_id
  left join comments m on r.target_type = 'comment' and m.id = r.target_id
  left join profiles u on r.target_type = 'user' and u.id = r.target_id
  left join profiles op on op.id = case r.target_type when 'book' then b.author_id when 'chapter' then cb.author_id when 'comment' then m.user_id else u.id end
  where p_status = 'all' or r.status = p_status
  order by r.created_at desc limit 100;
end $$;

create or replace function public.admin_log_action(p_action text, p_type text, p_target uuid, p_note text) returns void
language sql security definer set search_path = public as $$
  insert into admin_actions(actor_id, action, target_type, target_id, note) values (auth.uid(), p_action, p_type, p_target, left(p_note, 300)); $$;
revoke execute on function public.admin_log_action(text, text, uuid, text) from public, anon, authenticated;

create or replace function public.admin_act(p_report uuid, p_action text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r reports%rowtype; owner uuid;
begin
  perform public.require_staff();
  if p_action not in ('dismiss','resolve','remove') then raise exception 'Geçersiz işlem.'; end if;
  select * into r from reports where id = p_report;
  if not found then raise exception 'Bildirim bulunamadı.'; end if;
  if p_action = 'remove' then
    if r.target_type = 'book' then update books set visibility = 'removed' where id = r.target_id;
    elsif r.target_type = 'chapter' then update book_chapters set status = 'draft' where id = r.target_id;
    elsif r.target_type = 'comment' then delete from comments where id = r.target_id;
    elsif r.target_type = 'user' then
      select role into owner from profiles where id = r.target_id;
      if r.target_id = auth.uid() then raise exception 'Kendini askıya alamazsın.'; end if;
      if (select role from profiles where id = r.target_id) = 'admin' then raise exception 'Yönetici askıya alınamaz.'; end if;
      update profiles set suspended = true where id = r.target_id;
    end if;
  end if;
  update reports set status = case when p_action = 'dismiss' then 'dismissed' else 'resolved' end
   where target_type = r.target_type and target_id = r.target_id and status = 'open';
  perform public.admin_log_action('report_' || p_action, r.target_type, r.target_id, p_note);
end $$;

create or replace function public.admin_removed_books() returns table (id uuid, title text, author text)
language plpgsql stable security definer set search_path = public as $$
begin perform public.require_staff();
  return query select b.id, b.title, p.username from books b join profiles p on p.id = b.author_id where b.visibility = 'removed' order by b.updated_at desc limit 50; end $$;
create or replace function public.admin_restore_book(p_book uuid) returns void language plpgsql security definer set search_path = public as $$
begin perform public.require_staff();
  update books set visibility = 'draft' where id = p_book and visibility = 'removed';
  perform public.admin_log_action('restore_book', 'book', p_book, 'Kitap taslak olarak geri yüklendi'); end $$;

create or replace function public.admin_find_user(p_q text) returns table (id uuid, username text, display_name text, role text, suspended boolean, created_at timestamptz, books bigint)
language plpgsql stable security definer set search_path = public as $$
begin perform public.require_staff();
  return query select p.id, p.username, p.display_name, p.role, p.suspended, p.created_at, (select count(*) from books b where b.author_id = p.id)
    from profiles p where p.username ilike '%' || replace(replace(btrim(p_q), '%', ''), '_', '\_') || '%' order by p.username limit 20; end $$;

create or replace function public.admin_set_suspended(p_user uuid, p_on boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare tr text;
begin
  perform public.require_staff();
  if p_user = auth.uid() then raise exception 'Kendi hesabını askıya alamazsın.'; end if;
  select role into tr from profiles where id = p_user;
  if tr = 'admin' then raise exception 'Yönetici hesabı askıya alınamaz.'; end if;
  if tr = 'moderator' and (select role from profiles where id = auth.uid()) <> 'admin' then raise exception 'Moderatörü yalnızca yönetici askıya alabilir.'; end if;
  update profiles set suspended = p_on where id = p_user;
  perform public.admin_log_action(case when p_on then 'suspend_user' else 'unsuspend_user' end, 'user', p_user, p_note);
end $$;

create or replace function public.admin_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and role = 'admin' and not suspended) then raise exception 'Yalnızca yönetici rol atayabilir.'; end if;
  if p_role not in ('user','moderator','admin') then raise exception 'Geçersiz rol.'; end if;
  if p_user = auth.uid() then raise exception 'Kendi rolünü değiştiremezsin.'; end if;
  update profiles set role = p_role where id = p_user;
  perform public.admin_log_action('set_role_' || p_role, 'user', p_user, null);
end $$;

create or replace function public.admin_log() returns table (id uuid, actor text, action text, target_type text, target_id uuid, note text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin perform public.require_staff();
  return query select a.id, p.username, a.action, a.target_type, a.target_id, a.note, a.created_at from admin_actions a left join profiles p on p.id = a.actor_id order by a.created_at desc limit 50; end $$;

revoke execute on function public.require_staff(), public.admin_overview(), public.admin_reports(text), public.admin_act(uuid, text, text), public.admin_removed_books(),
  public.admin_restore_book(uuid), public.admin_find_user(text), public.admin_set_suspended(uuid, boolean, text), public.admin_set_role(uuid, text), public.admin_log() from public, anon;
grant execute on function public.admin_overview(), public.admin_reports(text), public.admin_act(uuid, text, text), public.admin_removed_books(),
  public.admin_restore_book(uuid), public.admin_find_user(text), public.admin_set_suspended(uuid, boolean, text), public.admin_set_role(uuid, text), public.admin_log() to authenticated;
