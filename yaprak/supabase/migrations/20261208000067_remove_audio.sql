-- Yaprak m67: Sesli içerik ürün kapsamından çıkarıldı. Üretimde tablolar ve kova boştu (0 satır / 0 dosya) — veri kaybı yok.
-- 'chapter-audio' kovası boş bırakıldı (Supabase SQL ile depolama kaydı silinemez; panelden kaldırılabilir). Geri alma: 20261208000011_audio_social.sql içindeki chapter_audio/audio_progress/kova bölümleri ve 20261208000014_age_gate.sql içindeki audiobooks() yeniden çalıştırılır.
drop function if exists public.audiobooks(int);
drop table if exists public.audio_progress cascade;
drop table if exists public.chapter_audio cascade;
