# Yaprak — Durum Raporu (Aşama 1–5)

## Test sonuçları (gerçek çıktılar)
- `npx tsc --noEmit`: hata yok.
- `npm test`: 9 birim testi geçti (markup, format, öneri puanlayıcı).
- Yerel PostgreSQL 16: `scripts/db-test.sh` — RLS ve özellik testleri, 1–3. migration, geçti.
- Gerçek Supabase: `scripts/e2e.mjs` — **55 geçti, 0 başarısız** (e2e) + **107/107** (verify.mjs, Aşama 1 doğrulaması) (kayıt, kitap/bölüm, okuma, beğeni, yorum, bildirim, güvenlik, yer imi/vurgu gizliliği, okuma istatistiği, rozet, özel profil, birth_date gizliliği, zamanlı yayın, bölüm sıralama, kulüp).

## Aşama özeti
1. Çekirdek: kimlik, kitap/bölüm, okuma, kitaplık, sosyal, bildirim, RLS, depolama.
2. Keşif ve okuyucu: arama (pg_trgm), filtreler, trend, editör seçkisi, okuyucu (kaydırma/sayfa, yazı ayarları, yer imi, vurgu, not, çevrimdışı), koyu tema.
3. Yazar: editör araçları, bölüm sıralama, zamanlı yayın, sürümler, yazar paneli.
4. Sosyal: özel profil, takip listeleri, engelle/bildir/yorum silme, rozetler, haftalık hedef, okuma kulüpleri, nedenli öneri.
5. Güvenlik: sütun düzeyi yetki, yükleme limitleri, yorum/kitap spam sınırı, okuma süresi sınırı.

## Bilinen eksikler (dürüst liste)
- Mesajlaşma var (6 sn yenileme, gerçek zamanlı değil). Ödeme/gelir (Aşama 5'in gelir kısmı) ve yönetici paneli yok; yalnızca editör seçkisi düğmesi var.
- Popüler aramalar etiketlerden türetiliyor; vurgu/yer imi paragraf düzeyinde; sayfa modu yaklaşık.
- Raflar: Okuyacaklarım/Okuyorum/Okuduklarım/Yarım Bıraktıklarım/Favorilerim.
- pg_cron kurulu değilse zamanlı bölümler uygulama açıldığında (Ana Sayfa) yayımlanır.
- Cihazda arayüz testi henüz kullanıcı tarafından yapılmadı.
- Yayın öncesi: Supabase'te "Confirm email" yeniden açılmalı.
