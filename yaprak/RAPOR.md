# Yaprak — Aşama 1 Raporu

## 0. Başlangıç tespiti (önemli)
Bu depoda (`-MelihStockScannerBot`) **mevcut bir Yaprak projesi yoktur**. İçerik: Python hisse tarayıcı botu, "Müteahhit" oyunu (`muteahhit/`, `muteahhit-expo/`), Cafe/Seçim sayfaları. Supabase yapılandırması, tablo, ekran veya oturum kodu bulunamadı. İlk mesajdaki "Expo'da yeni proje oluşturmamız lazım" talimatı doğrultusunda `yaprak/` altında **yeni Expo projesi** açıldı. Mevcut Yaprak başka bir depodaysa o depo eklenip bu çalışma ona uyarlanmalıdır.

## 1–9. Mevcut durum raporu
1. **Mimari:** Expo SDK 58, React Native 0.88, expo-router, TypeScript (strict), Supabase (Auth + Postgres + Storage). Mevcut `muteahhit-expo` ile aynı SDK sürümü.
2. **Ekranlar:** giriş/kayıt, Ana Sayfa, Keşfet, Yaz, Kitaplığım, Profil, Kitap detay, Okuyucu, Kitap formu, Bölüm listesi, Bölüm editörü, Bildirimler, Yazar paneli, Herkese açık profil.
3. **Çalışan özellikler:** yalnızca derleme/tip/birim/veritabanı düzeyinde doğrulandı (aşağıda). **Cihazda veya gerçek Supabase projesiyle uçtan uca doğrulanmadı.**
4. **Gerçek veritabanına bağlı:** tüm ekranlar Supabase sorgusu kullanır; sahte veri, localStorage veya örnek dizi yok. `EXPO_PUBLIC_SUPABASE_*` tanımlı değilse uygulama "yapılandırılmadı" ekranı gösterir.
5. **Sahte/geçici veri:** yok. Kitap kartındaki "puan" henüz gösterilmiyor (puanlama sistemi yok; sütun var, boş).
6. **Şema:** `supabase/migrations/20261208000001_stage1_core.sql` — profiles, book_categories (+alt türler, tohum veri), books, book_tags, book_chapters, chapter_versions, book_likes, chapter_likes, follows, comments, chapter_reads, reading_progress, reading_shelves, shelf_books, notifications, reports, blocked_users + Storage kovaları (covers, avatars). **Henüz yok (sonraki aşamalar):** comment_likes, bookmarks, highlights, reading_notes, posts*, conversations/messages, reading_groups*, badges, author_statistics, purchases, token_transactions, author_earnings.
7. **Güvenlik:** tüm tablolarda RLS açık. Test sırasında bulunup düzeltilenler: yazarın kendi kitabının sayaçlarını değiştirebilmesi (tetikleyiciyle korunuyor), kaldırılmış kitabı yazarın yeniden yayımlayabilmesi, okuma sayacının istemciden sahtelenebilmesi (yalnızca `record_read` RPC). Açık eksikler: yorum/rapor hız sınırı yok, yeni hesap etkileşim sınırı yok, 18+ yaş kapısı kayıtta yaş sorgusu dışında uygulanmıyor, yönetici paneli yok, e-posta doğrulama Supabase ayarına bağlı.
8. **Mobil tasarım:** KeyboardAvoidingView ve güvenli alan kullanıldı, ancak **iPhone boyutlarında görsel test yapılmadı**.
9. **Öncelik listesi:** (1) Gerçek Supabase projesi bağla, migration uygula, 18 adımlık akışı uçtan uca doğrula; (2) cihazda/simülatörde ekran testi; (3) bulanık/yazım toleranslı arama (pg_trgm hazır, RPC yazılacak); (4) sayfa/gelişmiş okuma modları, yer imi/vurgu/not; (5) Aşama 2 (paylaşımlar, yorum beğenisi/yanıt, gerçek zamanlı bildirim); (6) moderasyon/yönetici paneli.

## Aşama 1 durumu
| Madde | Durum |
|---|---|
| Kayıt / giriş (Supabase Auth), 13 yaş sınırı | Kod hazır, canlı doğrulanmadı |
| Ana Sayfa (Sana Özel kurallı öneri, Takip, Trend, En Çok Okunan, Yeni, Yeni Bölümler, Tamamlanan, Devam Eden) | Kod hazır. Eksik: Editörün Seçtikleri, Yeni Yazarlar, kategoriye göre çoklu öneri |
| Keşfet (kategori/alt tür, sıralama, durum, arama, sayfalama) | Hazır; arama `ilike` (yazım toleransı yok); ücretsiz/ücretli ve bölüm sayısı filtresi yok |
| Kitap detay (kapak, beğen, takip, raf, yorum, sabitle, bildir, benzer) | Hazır; paylaşım derin bağlantısı yalnızca metin |
| Okuyucu (boyut, yazı tipi, aralık, kenar, 3 tema, ilerleme, süre, TTS, konum kaydı) | Hazır; sayfa modu, otomatik ilerleme, çevrimdışı, yer imi/vurgu/not **yok** |
| Yazar stüdyosu (kitap, kapak yükleme, bölüm, otomatik kayıt, sayaçlar, geri al/yinele, önizleme, sürüm geri yükleme, yayımla) | Hazır; kalın/italik biçimlendirme, bölüm içi görsel, zamanlama **yok** |
| Kitaplık (5 sistem rafı + özel raf, ilerleme çubuğu) | Hazır |
| Profil (avatar, ad, hakkımda, takipçi sayıları, engelleme/bildirme) | Hazır |
| Bildirimler (takip, beğeni, yorum, yeni bölüm/kitap) | Veritabanı tetikleyicileriyle üretilir; gerçek zamanlı değil (açılışta çekilir) |
| Yazar paneli (toplam/aralık okunma, takipçi, beğeni, yorum, rafa eklenme, kitap bazlı) | Hazır, gerçek kayıtlardan; günlük grafik ve tamamlama oranı yok |

## Test sonuçları
- `npm run typecheck`: temiz.
- `npm test`: 5/5 birim testi geçti (`tests/format.test.ts`).
- `scripts/db-test.sh`: **yerel PostgreSQL 16** üzerinde migration + RLS testleri geçti (profil/raf tetikleyicileri, yetkisiz düzenleme, sayaç koruması, okuma ilerlemesi, takip/beğeni/yorum bildirimleri, sürüm geçmişi, engelleme, Storage klasör kuralı). Supabase `auth`/`storage` şemaları **taklit** edildi; gerçek Supabase üzerinde çalıştırılmadı.
- `expo export --platform ios`: paketleme başarılı.
- **Yapılmadı:** 18 adımlık gerçek kullanıcı akışı, cihaz/simülatör testi, performans testi, çoklu cihaz testi.

## Kurulum
1. Supabase projesi oluştur, `supabase/migrations/*.sql` dosyalarını uygula (SQL editörü veya `supabase db push`).
2. `.env.example` → `.env`; URL ve anon anahtarını gir (service_role asla istemciye konmaz).
3. Auth > E-posta doğrulamasını isteğe göre ayarla. `npm install && npx expo start`.
