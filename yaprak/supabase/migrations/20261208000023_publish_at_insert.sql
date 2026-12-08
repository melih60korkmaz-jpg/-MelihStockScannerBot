-- Yaprak 2.0 / m23: doğrudan yayımlı oluşturulan kitaplarda published_at boş kalıyordu (sıralamada en üste çıkıyor, takipçilere "yeni kitap" bildirimi gitmiyordu).
update public.books set published_at = coalesce(published_at, created_at) where visibility = 'published' and published_at is null;

create or replace function public.book_before_insert_pub() returns trigger language plpgsql as $$
begin
  if new.visibility = 'published' and new.published_at is null then new.published_at := now(); end if;
  return new;
end $$;
drop trigger if exists book_pub_at_ins on public.books;
create trigger book_pub_at_ins before insert on public.books for each row execute function public.book_before_insert_pub();

create or replace function public.book_after_insert_pub() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.visibility = 'published' then
    insert into notifications(user_id, actor_id, type, book_id)
      select follower_id, new.author_id, 'new_book', new.id from follows where followee_id = new.author_id;
  end if;
  return null;
end $$;
drop trigger if exists book_pub_notify_ins on public.books;
create trigger book_pub_notify_ins after insert on public.books for each row execute function public.book_after_insert_pub();
revoke execute on function public.book_before_insert_pub(), public.book_after_insert_pub() from public, anon, authenticated;
