-- Kitap açıklaması üst sınırı 4000 -> 5000 karakter
alter table public.books drop constraint if exists books_description_check;
alter table public.books add constraint books_description_check check (char_length(description) <= 5000);
