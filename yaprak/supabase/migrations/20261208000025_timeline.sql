-- Yaprak 2.0 / m25: Hikâye zaman çizelgesi (yalnızca kitabın sahibi görür/düzenler).
create table public.timeline_events (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  story_date text not null default '' check (char_length(story_date) <= 60),   -- kurgudaki tarih (serbest metin: "1. gün", "12 Mart 1890")
  day_index int not null default 0 check (day_index between -1000000 and 1000000), -- sıralama ve çelişki kontrolü için gün numarası
  start_min int check (start_min is null or start_min between 0 and 1439),         -- gün içinde başlangıç (dakika), isteğe bağlı
  end_min int check (end_min is null or end_min between 0 and 1439),
  place text not null default '' check (char_length(place) <= 120),
  character_ids uuid[] not null default '{}' check (cardinality(character_ids) <= 30),
  description text not null default '' check (char_length(description) <= 4000),
  after_id uuid references public.timeline_events(id) on delete set null,          -- "önceki olay" bağlantısı
  chapter_id uuid references public.book_chapters(id) on delete set null,
  created_at timestamptz not null default now(),
  check (after_id is null or after_id <> id)
);
create index idx_tl_book on public.timeline_events(book_id, day_index, start_min);
create index idx_tl_after on public.timeline_events(after_id) where after_id is not null;
create index idx_tl_chapter on public.timeline_events(chapter_id) where chapter_id is not null;
alter table public.timeline_events enable row level security;
create policy tl_sel on public.timeline_events for select using (public.book_owner(book_id) = auth.uid());
create policy tl_ins on public.timeline_events for insert with check (public.book_owner(book_id) = auth.uid());
create policy tl_upd on public.timeline_events for update using (public.book_owner(book_id) = auth.uid()) with check (public.book_owner(book_id) = auth.uid());
create policy tl_del on public.timeline_events for delete using (public.book_owner(book_id) = auth.uid());
revoke all on public.timeline_events from anon, authenticated;
grant select, insert, update, delete on public.timeline_events to authenticated;

-- Önceki olay ve bölüm aynı kitaptan olmalı
create or replace function public.timeline_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.after_id is not null and (select book_id from timeline_events where id = new.after_id) is distinct from new.book_id then
    raise exception 'Önceki olay başka bir kitaba ait.'; end if;
  if new.chapter_id is not null and (select book_id from book_chapters where id = new.chapter_id) is distinct from new.book_id then
    raise exception 'Bölüm başka bir kitaba ait.'; end if;
  return new;
end $$;
create trigger trg_timeline_guard before insert or update on public.timeline_events for each row execute function public.timeline_guard();
revoke execute on function public.timeline_guard() from public, anon, authenticated;
