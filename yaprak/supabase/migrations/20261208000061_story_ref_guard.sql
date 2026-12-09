-- Hikâyede paylaşılan kitap/gönderi gerçekten var ve paylaşana görünür olmalı; başlık metni olarak da kitabın gerçek adı saklanır.
-- Geri alma: drop trigger stories_ref_guard_trg on public.stories; drop function public.stories_ref_guard();
create or replace function public.stories_ref_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if new.kind = 'book' then
    select title into t from books b where b.id = new.ref_id and b.visibility = 'published' and public.age_visible(b.age_rating, b.author_id);
    if not found then raise exception 'Paylaşılacak kitap bulunamadı.'; end if;
    new.body := left(t, 300);
  elsif new.kind = 'post' then
    if not exists (select 1 from posts x where x.id = new.ref_id and x.status = 'published'
                   and (x.author_id = new.author_id or x.visibility = 'everyone')) then
      raise exception 'Paylaşılacak gönderi bulunamadı.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists stories_ref_guard_trg on public.stories;
create trigger stories_ref_guard_trg before insert on public.stories for each row execute function public.stories_ref_guard();
