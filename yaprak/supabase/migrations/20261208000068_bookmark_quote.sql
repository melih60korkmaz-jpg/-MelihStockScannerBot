-- Yaprak m68: yer imi, bölüm düzenlense de doğru paragrafı bulabilsin diye paragrafın ilk metnini (quote) saklar.
alter table public.bookmarks add column if not exists quote text check (char_length(quote) <= 200);
