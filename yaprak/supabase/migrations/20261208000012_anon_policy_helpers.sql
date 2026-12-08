-- Düzeltme: books/book_chapters okuma politikaları ortak-yazar yardımcı fonksiyonlarını çağırır.
-- Politika ifadeleri çağıran rolün yetkisiyle çalışır; anon bu fonksiyonlara execute yetkisi olmadığı için
-- oturumsuz kitap okuma "permission denied for function is_collab" hatası veriyordu.
-- Bu fonksiyonlar yalnızca bool/uuid/sayı döndürür ve auth.uid() ile sınırlıdır; anon'a açmak güvenlidir.
grant execute on function public.book_owner(uuid), public.is_collab(uuid, uuid), public.can_edit_chapter(uuid, uuid), public.collab_count(uuid), public.is_collab_all(uuid, uuid) to anon, authenticated;
