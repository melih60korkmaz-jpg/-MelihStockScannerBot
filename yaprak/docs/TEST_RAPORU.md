# Yaprak — Test Raporu (2026-12-08)

Ortam: **gerçek Supabase projesi**, yalnızca anon anahtar ve her koşuda yeni açılan test kullanıcıları (service_role kullanılmadı).
Yerel: PostgreSQL 16 üzerinde migration + RLS testleri. iPhone/Expo Go üzerinde **otomatik test yoktur**; cihaz kontrolleri kullanıcı elindedir.

Son koşu sonuçları (gerçek DB): `verify.mjs` 11 kategori geçti · `e2e.mjs` 55/55 · `verify2.mjs` 84/84 · `scenarios.mjs` 53/53 · yerel `db-test.sh` + `audit.sql` temiz · `npm test` 15/15 · `tsc` temiz.

| Alan | Sonuç | Hangi test |
|---|---|---|
| Kayıt ve giriş (e-posta+şifre) | **Passed** | e2e 3 (profil tetikleyicisi, profil düzenleme), verify "Kullanıcı kayıt ve giriş" (8), verify2 (doğum tarihi metadata ile kayıt) |
| Kayıt doğrulama kodu / şifre sıfırlama | **Test edilemedi** | Supabase e-posta şablonu (`{{ .Token }}`) ve "Confirm email" ayarı yapılmadı |
| Kitap oluşturma (kapak dahil) | **Passed** | e2e 4–5b (kitap, kapak yükleme, başkasının klasörüne yüklemenin reddi), verify "Kitap oluşturma" (11) |
| Kitap yayımlama / taslak / yeni bölüm | **Passed** | e2e 6–9, A8–A10 (zamanlı yayın, bölüm sıralama), verify "Bölüm oluşturma" (11) |
| Kitap okuma | **Passed** | e2e 11, verify "Kitap okuma" (8) |
| Okuma ilerlemesi, yer imi, vurgu, yeni cihazdan devam | **Passed** | e2e 12, 18, A1–A3; scenarios B1–B4 (kitap tamamlanınca kitaplık/özet/bahçe güncellenir) |
| Yazı tipi/tema ayarının kalıcılığı | **Test edilemedi** | Cihazdaki AsyncStorage; otomatik test yok (kod incelemesi) |
| Arama (tam/eksik/yanlış yazım/Türkçe karaktersiz/büyük-küçük/yazar/sonuçsuz/sayfalama) | **Passed** | verify2 "arama:" 7 kontrol + yerel 70_search_test; 30 bin kitapla yerel süre 5–90 ms |
| Takip sistemi (takip, çıkma, sayı, mükerrer engeli, bildirim) | **Passed** | scenarios C4–C4e, e2e 14 |
| Beğeni ve yorum (mükerrer beğeni engeli, yanıt, sayaç) | **Passed** | scenarios C2–C3b, verify2 yorum yanıtları, e2e 13, 15 |
| Mesajlaşma (yetki, sahtecilik, okundu) | **Passed** | scenarios C6–C6f |
| Bildirimler (gerçek olaylarla oluşur, okundu, başkası göremez) | **Passed** | scenarios C3b, C4b, C5, C5b; e2e 16 |
| Kitaplık / raflar | **Passed** | e2e 10, verify "Arama ve kitaplık" (10) |
| Okuma kulüpleri (açık, davetli, özel) | **Passed** | scenarios C7, C8, S1–S1d; verify2 kulüp testleri |
| RLS güvenliği (taslak, başkasının kitabı/profili, mesaj, özel kulüp, anon, engelleme, 18+) | **Passed** | scenarios S1–S6f (engelleme S5–S5f), e2e S1–S4, verify "RLS güvenliği" (35), verify2 18+ kapısı (16) |
| Spam / hız sınırları | **Passed** | verify2 spam testleri (gönderi, mükerrer bildirim); saatlik rapor (15) ve takip (100) sınırları yalnızca yerelde |
| Eşzamanlı düzenleme çakışması | **Passed (sunucu)** | verify2 "çakışma" 3 kontrol; **arayüz akışı (uyarı penceresi) cihazda denenmedi** |
| Yazar stüdyosu yerel yedek / otomatik kayıt | **Test edilemedi** | Cihaz depolaması; otomatik test yok, yalnızca derleme ve tip denetimi |
| Yönetici paneli / moderasyon | **Yalnızca yerelde Passed** | Yerel 20_features_test; gerçek DB'de yönetici hesabı açılamıyor (service_role gerekir) |
| Sunucu performansı | **Ölçüldü** | `scripts/perf.mjs`: ortanca 134–283 ms (ağ gecikmesi ~185 ms dahil) |
| Mobil (iPhone) performansı | **Test edilemedi** | Cihaz yok; açılış süresi/akıcılık kullanıcı gözlemiyle |

## Bu turda bulunup düzeltilen gerçek hatalar
1. Engelleme politikaları engellenen kişiye görünmeyen listeyi sorguluyordu → engelleme takip/yorum/gönderi/beğenide işlemiyordu (migration 18).
2. Özel okuma kulübü oluşturulamıyordu (RLS, RETURNING) (migration 18).
3. Türkçe karakter ve yazım hatası aramada bulunmuyordu (migration 17).
4. Kaydedilmemiş bölüm metni bağlantı kopunca/uygulama kapanınca kaybolabiliyordu → yerel yedek + çakışma koruması.
5. Ham SQL hataları kullanıcıya gösteriliyordu → Türkçe iletiler.
6. Eski bir yerel test engelin işlemediği varsayımına dayanıyordu (düzeltildi).

## Bilinen eksikler / riskler
- E-posta şablonları ve "Confirm email" yapılmadı → kayıt kodu ve şifre sıfırlama gerçek ortamda doğrulanmadı.
- Anlık bildirim (push), çökme izleme (Sentry vb.) ve gerçek derleme yok (Apple Developer hesabı gerekir).
- Doğum tarihi beyana dayalıdır (kimlik doğrulaması yok).
- Test kullanıcıları service_role olmadan silinemediği için veritabanında birikir.
- Yasal metinler taslak; işletmeci adı ve iletişim e-postası girilmeli.
- Yaprak, yukarıdaki "Test edilemedi" satırları cihazda/hesapla doğrulanmadan **yayına hazır ilan edilmemelidir.**
