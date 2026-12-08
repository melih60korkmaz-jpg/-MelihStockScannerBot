-- Yaprak 2.0 / m22: kitap önerisi gönderisi (okur, okumaya başladığı bir kitabı önerir; kendi kitabını öneremez; 18+ kitaplar önerilemez).
alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts add constraint posts_kind_check check (kind in ('post','announcement','discussion','quote','event','recommendation'));
drop policy if exists posts_ins on public.posts;
create policy posts_ins on public.posts for insert with check (
  author_id = auth.uid() and like_count = 0 and comment_count = 0
  and not exists (select 1 from profiles where id = auth.uid() and suspended)
  and (case kind
        when 'post' then book_id is null and quote_id is null
        when 'discussion' then exists (select 1 from books b where b.id = book_id and b.visibility = 'published')
        when 'recommendation' then exists (select 1 from books b where b.id = book_id and b.visibility = 'published' and not b.mature and b.author_id <> auth.uid())
                                   and exists (select 1 from reading_progress p where p.user_id = auth.uid() and p.book_id = posts.book_id)
        when 'quote' then exists (select 1 from quotes q where q.id = quote_id and q.user_id = auth.uid() and q.is_public)
        else exists (select 1 from books b where b.author_id = auth.uid() and b.visibility = 'published') and (book_id is null or exists (select 1 from books b where b.id = book_id and b.author_id = auth.uid()))
       end));
