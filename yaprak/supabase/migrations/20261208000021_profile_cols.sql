-- Yaprak 2.0 / m21: profiles tablosunda sütun düzeyi SELECT yetkisi var; yeni herkese açık sütunlar (kapak, vurgu rengi) okunabilmeli.
grant select (cover_url, accent) on public.profiles to anon, authenticated;
