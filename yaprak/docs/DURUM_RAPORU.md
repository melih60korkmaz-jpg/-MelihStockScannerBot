# Yaprak — Kapsamlı Durum Raporu (2026-12-08)

Sınıflar: **T** = tamamlandı ve gerçek Supabase'de test edildi · **K** = kodlandı, gerçek ortamda (cihaz/servis) test edilmedi · **Y** = kısmen · **H** = geliştirilmedi.
"T", yalnızca veritabanı/yetki/iş kuralı katmanını kapsar; ekranların cihazda görsel doğrulaması hiçbir özellik için yapılmadı.

## Altyapı
- Supabase: Auth (e-posta+şifre), PostgreSQL, Storage (covers, avatars, chapter-images, chapter-audio), Realtime (messages, group_posts, posts yayında).
- 49 tablo, 128 politika, 89 fonksiyon, ~80 indeks; tüm tablolarda RLS açık; istemci rollerine yazma yetkisi yalnızca ilgili tablolarda; sütun düzeyi gizlilik (doğum tarihi, biyografi, davet kodu).
- API katmanı: `src/lib/api.ts` (çekirdek), `src/lib/api2.ts` (2.0). 46 rota, hepsi kayıtlı, kırık bağlantı yok (statik tarama).
- Testler (hepsi geçti): tsc 0 hata · birim 12/12 · yerel PG testleri (RLS+özellik+2.0) · yerel denetim temiz · gerçek Supabase: verify 11 kategori, e2e 55/55, verify2 35/35.

## Özellik sınıflandırması
| Alan | Özellik | Sınıf |
|---|---|---|
| Hesap | Kayıt/giriş/çıkış, profil, avatar, hesap silme | T |
| Hesap | E-posta kodu ile doğrulama, şifre sıfırlama | K (Supabase şablonu + "Confirm email" ayarı bekliyor) |
| Okuma | Kitap/bölüm okuma, ilerleme, yer imi, vurgu, not, çevrimdışı | T (veri katmanı); K (arayüz) |
| Okuma | Seçimli hikâye yolu | T (kurallar); K (arayüz) |
| Kitaplık | Raflar (Okuyacaklarım/Okuyorum/Okuduklarım/Yarım/Favoriler), özel raf | T |
| Hedefler | Günlük/haftalık/aylık hedef, seri, takvim, yıllık özet | T (RPC'ler); K (ekranlar) |
| Rozet | Rozet kazanımı + kutlama | T (kazanım kuralları, yerel+gerçek); K (animasyon) |
| Öneri | Kurallı, nedenli öneri (kategori/etiket/takip/geçmiş) | T (birim); "benzer okuyucular" sinyali: H |
| Yazar | Kitap/bölüm CRUD, otomatik kayıt, sürüm geçmişi, zamanlı yayın, sıralama, yazar paneli | T (kurallar); K (arayüz) |
| Yazar | Ortak yazarlık (davet, atama, katkı) | T (kurallar); K (arayüz) |
| Yazar | Bölüm bazında performans raporu | Y (en çok okunan bölümler + tamamlama; bölüm başına ayrıntı yok) |
| Yazar | Geri alma (sürüm geri yükleme) | Y (sürümler listelenir; tek dokunuşla geri yükleme arayüzü sınırlı) |
| Sosyal | Takip, beğeni, yorum, engelle, mesaj | T (kurallar); mesajlar gerçek zamanlı: K |
| Sosyal | Gönderi/duyuru/tartışma/etkinlik, takip akışı, gönderi yorumu | T (kurallar); K (arayüz) |
| Sosyal | Yorumlara yanıt (parent_id veritabanında var) | H (arayüz yok) |
| Sosyal | Gönderi kaydetme, paylaşım sayacı, okuma hedefi gönderisi | H |
| Kulüp | Oluşturma, katılma, roller, etkinlik, plan, duyuru, ilerleme | T (kurallar); K (arayüz, gerçek zamanlı) |
| Dünya | Bahçe (okuma verisiyle hesaplanır), ziyaret, yazar bahçesi | T (RPC); K (çizim/animasyon) |
| Dünya | Özel ağaç türleri, başarı ödülleri | Y (tema/aşama var; ödül/tür yok) |
| Ses | Bölüm sesi (kayıt/yükleme/oynatma, ilerleme) | T (kurallar); K (kayıt, oynatma, depolama) |
| Yarışma | Yarışma, başvuru, oy, sonuç | T (kurallar, kullanıcı tarafı); yönetici akışı yalnızca yerel test |
| Arama | Kitap/yazar/etiket/kullanıcı, yazım toleransı, filtreler, sıralama | T |
| Arama | Karakter adıyla arama, yayın tarihi filtresi | H |
| Keşif | Trend, editör seçkisi, yeni yazarlar, tamamlananlar | T |
| Keşif | Birleşik kalite sıralaması (beğeni+tamamlanma+etkileşim) | H |
| Keşif | Kitap değerlendirmesi (puan), Haftanın kitabı/Ayın yazarı otomatik seçimi | H |
| Moderasyon | Şikâyet (kitap/bölüm/yorum/kullanıcı/gönderi/alıntı), yönetici paneli, kaldırma, askıya alma, roller | T |
| Moderasyon | 18+ bayrağı: yalnızca etiket | Y — **yaş kapısı ve içerik uyarısı yok** |
| Moderasyon | Telif bildirimi, itiraz sistemi | H |
| Ticari | Premium, jeton, ücretli bölüm, kazanç | H (bilerek ertelendi) |
| Yayın | Gizlilik/koşullar (taslak, hukuki inceleme gerekir), hesap silme | K / T |
| Yayın | Uygulama simgesi, açılış ekranı, destek sayfası, çökme takibi, App Store materyalleri, TestFlight | H |
| Bildirim | Uygulama içi bildirim | T; anlık (push) bildirim: H (EAS build + Apple Developer gerekir) |

## FAZ 1 bulguları
1. **Gerçek hata (düzeltildi, uygulandı):** oturumsuz kullanıcı kitap okuyamıyordu (migration 12).
2. **Performans (30 000 kitap, 30 000 okuma yük testi):**
   - Sıralama sorguları (popüler/beğenilen) indekssizdi → kısmi indeksler eklendi (0,19 ms). Yeni/kategori sorguları zaten indeksliydi.
   - Arama 345–430 ms'ydi (sıralı tarama) → tipik aramalar 20–50 ms. Ortak bir kelimenin 30 000 başlığın tamamında geçtiği en kötü durumda 220 ms (aday kümesi popülerliğe göre 500 ile sınırlı).
   - Sonuç kuralı değişikliği: başlık benzerliği artık yalnızca kelime benzerliği ≥ 0.4 ile aranır (bütün-başlık benzerliği ≥ 0.3 kuralı indeksle uyumsuz olduğu için kaldırıldı). Mevcut yazım hatası testleri geçiyor.
   - Trend sorgusu 32 ms. Başka yavaş sorgu bulunmadı.
   - Bu sayılar yerel PostgreSQL'de sentetik veriyle ölçüldü; Supabase sunucusundaki gerçek süre farklı olabilir. Migration 13 gerçek veritabanına henüz uygulanmadı.
3. **Güvenlik riski:** 18+ kitaplar yaşa bakılmadan herkese görünür (doğum tarihi saklanıyor ama kullanılmıyor). Yayın öncesi kapatılmalı.
4. Mevcut sistemi bozabilecek riskler: yeni `kind`/`ref_id` sütunlarını okuyan istemci eski veritabanında hata verir (migration 8–12 uygulanmadan yayımlanmamalı); "GRANT ... ON ALL TABLES" sütun gizliliğini açar, kullanılmamalı; yeni politikalarda kullanılan yardımcı fonksiyonlar anon'a açık olmalı (migration 12'deki hata).
5. Eksik yayın hazırlığı: `assets/` yok (simge/açılış ekranı), çökme/log takibi yok, yedekleme planı Supabase planına bağlı (kontrol edilmedi).

## Bilinen sınırlar
- Cihazda görsel test yapılmadı; animasyon performansı ölçülmedi.
- Ses kaydı/çalma, görsel yükleme, Realtime yalnızca cihazda doğrulanabilir.
- Push bildirim ve arka plan sesi Expo Go'da çalışmaz.
