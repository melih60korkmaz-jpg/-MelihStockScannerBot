# Migrasyon geri alma notları
## 58 – yaş derecesi (age_rating, content_tags)
Eski davranışa dönmek için (sırayla):
1. `drop policy books_read on public.books; create policy books_read on public.books for select using ((visibility = 'published' and (not mature or (select public.is_adult(auth.uid())))) or author_id = auth.uid() or public.is_staff());`
2. Kitap listeleyen fonksiyonlarda `public.age_visible(b.age_rating, b.author_id)` ifadesini `not b.mature or b.author_id = auth.uid() or public.is_adult(auth.uid())` ile değiştir (20261208000014, 20, 22, 51 numaralı dosyalardaki tanımlar).
3. `drop trigger books_rating_sync_trg on public.books;`
4. Veri kaybı olmaması için sütunlar silinmez; `alter table public.books drop column age_rating, drop column content_tags;` yalnızca gerçekten gerekirse.
