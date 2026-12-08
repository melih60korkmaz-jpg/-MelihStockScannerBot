-- m32: kaldırılan kitaplar için itiraz süreci
create table if not exists public.appeals (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  message text not null check (char_length(message) between 10 and 1000),
  status text not null default 'open' check (status in ('open','accepted','rejected')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 500),
  resolved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index if not exists appeals_one_open on public.appeals(book_id) where status = 'open';
create index if not exists appeals_author on public.appeals(author_id, created_at desc);
create index if not exists appeals_resolved_by on public.appeals(resolved_by);
alter table public.appeals enable row level security;
drop policy if exists appeals_sel on public.appeals;
create policy appeals_sel on public.appeals for select using (author_id = auth.uid() or public.is_staff());
revoke all on public.appeals from anon;
revoke insert, update, delete on public.appeals from authenticated;
grant select on public.appeals to authenticated;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden','beta_invite','beta_note','appeal_result'));

-- Yazar: kendi kaldırılan kitabı için itiraz eder (kitap başına en çok 3 itiraz, aynı anda 1 açık)
create or replace function public.create_appeal(p_book uuid, p_message text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); b record; new_id uuid;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  select id, author_id, visibility into b from books where id = p_book;
  if not found or b.author_id <> me then raise exception 'Bu kitap için itiraz edemezsin.'; end if;
  if b.visibility <> 'removed' then raise exception 'Yalnızca kaldırılmış kitaplara itiraz edilir.'; end if;
  if char_length(trim(p_message)) < 10 then raise exception 'İtiraz gerekçesi en az 10 karakter olmalı.'; end if;
  if exists (select 1 from appeals where book_id = p_book and status = 'open') then raise exception 'Bu kitap için zaten açık bir itirazın var.'; end if;
  if (select count(*) from appeals where book_id = p_book) >= 3 then raise exception 'Bu kitap için itiraz hakkın doldu.'; end if;
  insert into appeals(book_id, author_id, message) values (p_book, me, left(trim(p_message), 1000)) returning id into new_id;
  return new_id;
end $$;

create or replace function public.admin_appeals(p_status text default 'open')
returns table (id uuid, book_id uuid, title text, author text, message text, status text, admin_note text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin perform public.require_staff();
  return query select a.id, a.book_id, b.title, p.username, a.message, a.status, a.admin_note, a.created_at
    from appeals a join books b on b.id = a.book_id join profiles p on p.id = a.author_id
    where p_status = 'all' or a.status = p_status order by a.created_at desc limit 100; end $$;

create or replace function public.admin_resolve_appeal(p_appeal uuid, p_accept boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a record;
begin perform public.require_staff();
  select * into a from appeals where id = p_appeal for update;
  if not found or a.status <> 'open' then raise exception 'İtiraz bulunamadı veya zaten sonuçlandı.'; end if;
  update appeals set status = case when p_accept then 'accepted' else 'rejected' end, admin_note = left(p_note, 500), resolved_by = auth.uid(), resolved_at = now() where id = p_appeal;
  if p_accept then update books set visibility = 'draft' where id = a.book_id and visibility = 'removed'; end if;
  perform public.admin_log_action(case when p_accept then 'appeal_accepted' else 'appeal_rejected' end, 'book', a.book_id, p_note);
  insert into notifications(user_id, actor_id, type, book_id) values (a.author_id, auth.uid(), 'appeal_result', a.book_id);
end $$;

revoke execute on function public.create_appeal(uuid, text), public.admin_appeals(text), public.admin_resolve_appeal(uuid, boolean, text) from public, anon;
grant execute on function public.create_appeal(uuid, text), public.admin_appeals(text), public.admin_resolve_appeal(uuid, boolean, text) to authenticated;
