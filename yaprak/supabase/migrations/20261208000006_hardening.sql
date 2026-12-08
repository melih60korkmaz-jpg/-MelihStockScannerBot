-- Aşama 1 gerçek-veritabanı denetiminin bulguları: indeksler + güvenlik/doğrulama düzeltmeleri. Yeniden çalıştırılabilir.

-- 1) Güvenlik açığı: kitap yazarı com_upd politikası sayesinde başkasının yorum METNİNİ değiştirebiliyordu.
--    Yazar yalnızca 'pinned' alanını değiştirebilir (moderatör/yönetici ve sistem hariç).
create or replace function public.protect_comments() returns trigger language plpgsql as $$
begin
  if current_user in ('anon','authenticated') and not public.is_staff() then
    new.body := old.body; new.user_id := old.user_id; new.book_id := old.book_id;
    new.chapter_id := old.chapter_id; new.parent_id := old.parent_id; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists comments_protect on public.comments;
create trigger comments_protect before update on public.comments for each row execute function public.protect_comments();
revoke execute on function public.protect_comments() from public, anon, authenticated;

-- 2) Yalnızca boşluktan oluşan yorum ve bölüm başlığı (yeni kayıtlar için; eski veriyi bozmaz)
do $$ begin
  alter table public.comments add constraint comments_body_not_blank check (btrim(body) <> '') not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.book_chapters add constraint chapters_title_not_blank check (btrim(title) <> '') not valid;
exception when duplicate_object then null; end $$;

-- 3) İndekssiz yabancı anahtarlar (silme/ilişki sorgularının hızı için)
create index if not exists idx_admin_actions_actor on public.admin_actions(actor_id);
create index if not exists idx_blocked_users_blocked on public.blocked_users(blocked_id);
create index if not exists idx_categories_parent on public.book_categories(parent_id);
create index if not exists idx_book_likes_user on public.book_likes(user_id);
create index if not exists idx_bookmarks_book on public.bookmarks(book_id);
create index if not exists idx_bookmarks_chapter on public.bookmarks(chapter_id);
create index if not exists idx_books_subcategory on public.books(subcategory_id);
create index if not exists idx_chapter_likes_user on public.chapter_likes(user_id);
create index if not exists idx_chapter_reads_book on public.chapter_reads(book_id);
create index if not exists idx_chapter_reads_user on public.chapter_reads(user_id);
create index if not exists idx_comments_chapter on public.comments(chapter_id);
create index if not exists idx_comments_parent on public.comments(parent_id);
create index if not exists idx_comments_user on public.comments(user_id);
create index if not exists idx_group_events_creator on public.group_events(created_by);
create index if not exists idx_group_events_group on public.group_events(group_id);
create index if not exists idx_group_members_user on public.group_members(user_id);
create index if not exists idx_group_posts_user on public.group_posts(user_id);
create index if not exists idx_highlights_book on public.highlights(book_id);
create index if not exists idx_highlights_chapter on public.highlights(chapter_id);
create index if not exists idx_notifications_actor on public.notifications(actor_id);
create index if not exists idx_notifications_book on public.notifications(book_id);
create index if not exists idx_notifications_chapter on public.notifications(chapter_id);
create index if not exists idx_groups_book on public.reading_groups(book_id);
create index if not exists idx_groups_owner on public.reading_groups(owner_id);
create index if not exists idx_progress_book on public.reading_progress(book_id);
create index if not exists idx_progress_chapter on public.reading_progress(chapter_id);
create index if not exists idx_reports_reporter on public.reports(reporter_id);
create index if not exists idx_shelf_books_book on public.shelf_books(book_id);
create index if not exists idx_user_badges_badge on public.user_badges(badge_key);
