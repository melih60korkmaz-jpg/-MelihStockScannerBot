# Yaprak — Test Raporu (2026-12-08)

Ortam: **gerçek Supabase projesi** (+ uygulamanın WEB derlemesi, Chromium/Playwright ile gerçek arayüz testleri; `scripts/ui_test*.mjs`, önkoşul `npx expo export --platform web --output-dir /tmp/webout`), yalnızca anon anahtar ve her koşuda yeni açılan test kullanıcıları (service_role kullanılmadı).
Yerel: PostgreSQL 16 üzerinde migration + RLS testleri. Arayüz testleri react-native-web üzerinde koşar: ekran akışı, kayıt/okuma/yazma, veri kalıcılığı gerçektir; ancak iOS'a özgü davranış (dokunuş hissi, klavye, uygulama arka plana alma, Alert pencereleri, performans) **iPhone'da ayrıca doğrulanmadı**.

Son koşu sonuçları (gerçek DB): `verify.mjs` 11 kategori geçti · `e2e.mjs` 55/55 · `verify2.mjs` 84/84 · `scenarios.mjs` 53/53 · yerel `db-test.sh` + `audit.sql` temiz · `npm test` 15/15 · `tsc` temiz · arayüz testleri (web): `ui_test` 12/12 (yazar stüdyosu), `ui_test2` 15/15 (okuyucu+arama), `ui_test3` 14/14 (okuyucu senaryosu, arayüzden kayıttan itibaren), `ui_test4` 13/13 (yazar senaryosu, arayüzden kayıttan itibaren).

| Alan | Sonuç | Hangi test |
|---|---|---|
| Kayıt ve giriş (e-posta+şifre) | **Passed** | e2e 3 (profil tetikleyicisi, profil düzenleme), verify "Kullanıcı kayıt ve giriş" (8), verify2 (doğum tarihi metadata ile kayıt) |
| Kayıt doğrulama kodu / şifre sıfırlama | **Passed (iPhone, Expo Go, gerçek e-posta)** | Gmail SMTP + `{{ .Token }}` şablonları. Kayıt kodu geldi ve girişle sonuçlandı; şifre sıfırlama kodu geldi, şifre güncellendi, yeni şifreyle giriş yapıldı. İlk denemede SMTP şifresi boşluklu girildiği için "Error sending recovery email" alındı, boşluksuz şifreyle çözüldü. Spam klasörü ve Gmail günlük limiti riski sürüyor |
| Kitap oluşturma (kapak dahil) | **Passed** | e2e 4–5b (kitap, kapak yükleme, başkasının klasörüne yüklemenin reddi), verify "Kitap oluşturma" (11) |
| Kitap yayımlama / taslak / yeni bölüm | **Passed** | e2e 6–9, A8–A10 (zamanlı yayın, bölüm sıralama), verify "Bölüm oluşturma" (11) |
| Kitap okuma (bölüm sırası, geçişler) | **Passed** | e2e 11, verify "Kitap okuma" (8), ui_test2 R1–R5 (Sonraki/Önceki, kaldığı yerden devam) |
| Okuma ilerlemesi, yer imi, vurgu, yeni cihazdan devam | **Passed** | e2e 12, 18, A1–A3; scenarios B1–B4 (kitap tamamlanınca kitaplık/özet/bahçe güncellenir) |
| Yazı tipi/tema ayarının kalıcılığı | **Passed (web)** | ui_test2 R6–R7b: A+ ve Koyu tema seçilir, sayfa yeniden açılınca korunur |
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
| Yazar stüdyosu: otomatik kayıt, çevrimdışı yedek, çakışma | **Passed (web)** | ui_test U1–U7: "Kaydedildi" göstergesi, sunucuda metin, çevrimdışı yedek + "tekrar denenecek", kapanınca yedek durur, çakışmada başka cihazın metni ezilmez. **Alert (geri yükle/çakışma) pencereleri web'de çizilmediği için görülmedi.** |
| Senaryo A arayüzden (kayıt → kitap → bölüm → yayın → yeni bölüm) | **Passed (web)** | ui_test4 A1–A8 |
| Senaryo B arayüzden (kayıt → arama → kitap → takip/kitaplık/beğeni/yorum → yeniden açılış) | **Passed (web)** | ui_test3 B1–B10 |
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

## Arayüz testlerinde bulunup düzeltilenler
7. Yeni açılan bölümün okuma ilerlemesi 20 sn sonra kaydediliyordu; hemen kapatılırsa "kaldığı yer" eski bölümde kalıyordu → açılışta 1,5 sn içinde kaydediliyor.
8. Profilde kaldırılan "Sesli kitaplar" satırı hâlâ duruyordu (açılmayan sayfaya gidiyordu) → kaldırıldı.
9. Profil satırlarının yerleşimi (ok işareti alt satıra düşüyordu, web'de) → iç içe düzenle sağlamlaştırıldı.

## Bilinen eksikler / riskler
- E-posta doğrulaması Gmail SMTP ile çalışıyor; yayından önce kendi alan adıyla özel SMTP (ör. Resend) gerekir. "Confirm email" açık olduğu için yeni kullanıcı açan otomatik gerçek-DB betikleri (verify, e2e, writer vb.) artık oturum alamaz; yeniden koşmak için geçici olarak kapatmak gerekir.
- Anlık bildirim (push), çökme izleme (Sentry vb.) ve gerçek derleme yok (Apple Developer hesabı gerekir).
- Doğum tarihi beyana dayalıdır (kimlik doğrulaması yok).
- Test kullanıcıları service_role olmadan silinemediği için veritabanında birikir.
- Yasal metinler taslak; işletmeci adı ve iletişim e-postası girilmeli.
- Yaprak, yukarıdaki "Test edilemedi" satırları cihazda/hesapla doğrulanmadan **yayına hazır ilan edilmemelidir.**

## Yazar ekosistemi (m19–m21)
| Test | Ortam | Sonuç |
|---|---|---|
| RLS: seri/plan/dünya/karakter-sır/profil (90_writer_test), keşif/analitik (95_discovery_test) | yerel PG16 | **Passed** |
| Şema denetimi (audit.sql), tsc, npm test (15) | yerel | **Passed** |
| scripts/writer.mjs W1–W11 (32 kontrol) | gerçek Supabase | **Passed 32/32** (ilk koşuda 2 fail: profil kapak/vurgu sütun yetkisi → m21) |
| Gerileme: verify (11 kategori), e2e 55, verify2 84, scenarios 53 | gerçek Supabase | **Passed** |
| Arayüz ui_test5 (plan, dünya, karakter+sır, seri, kitap sayfası, açıklama, yazım süresi, profil, panel) | web derlemesi + gerçek DB | **Passed 19/19** |
| Arayüz ui_test 1–4 (gerileme) | web + gerçek DB | **Passed 54/54** |
| Bulunan ve düzeltilen: yazım süresi son yazıdan sonra biriken saniyeler kaydedilmiyordu | ui_test5 | düzeltildi |
| iPhone cihaz testi (dokunuş, klavye, Alert pencereleri, performans) | — | **Yapılmadı** |

## m22–m23 (kitap önerisi, yayın tarihi)
| Test | Ortam | Sonuç |
|---|---|---|
| writer.mjs (W1–W13, 38 kontrol) | gerçek Supabase | **Passed 38/38** |
| verify (11 kategori), e2e 55, verify2 84, scenarios 53 | gerçek Supabase | **Passed** |
| ui_test 1–5 (73 kontrol) | web + gerçek DB | **Passed** |
| Bulunan hata: doğrudan yayımlı kitapta published_at boş, "yeni kitap" bildirimi yok (verify yakaladı) | — | m23 ile düzeltildi |

## Kitabı yedekle / dışa aktar (istemci, DB değişikliği yok)
| Test | Ortam | Sonuç |
|---|---|---|
| buildManuscript birim testleri (sıra, taslak etiketi, CRLF, boş başlık) | npm test (18/18) | **Passed** |
| tsc | yerel | **Passed** |
| Paylaşım penceresi ve gerçek kitapla dışa aktarma | iPhone | **Henüz denenmedi** (Confirm email açık olduğundan otomatik arayüz testi yeni hesap açamıyor) |

## YAPRAK 2.0 — Aşama 1 (m24: çöp kutusu, yazma hedefleri, Yazar Merkezi)
| Test | Ortam | Sonuç |
|---|---|---|
| 96_trash_test: bölüm/kitap silme → çöpe düşer; geri getirme (taslak, sona eklenir, metin/etiket korunur); başkası göremez/geri getiremez/ekleyemez; 30 gün sonra temizlenir | yerel PG16 | **Passed** |
| 96_trash_test: yazma hedefi RLS, log_writing (birikim, negatif yok sayılır), writing_overview (bugün/seri/hedef), başkasının verisi görünmez | yerel PG16 | **Passed** |
| Tüm yerel testler + audit.sql (RLS, FK indeksi, search_path) | yerel PG16 | **Temiz** |
| tsc, npm test | yerel | **Passed** |
| Gerçek Supabase üzerinde m24 | — | **Bekliyor** (kullanıcı SQL parçasını çalıştırmalı) |
| iPhone: Yazar Merkezi, çöp kutusu, hedefler, editör "Kaydet" | — | **Denenmedi** |

Sınırlar: Kitap geri getirilirken yorum/beğeni/istatistik geri gelmez; bölüm sürüm geçmişi de geri gelmez. Yazılan kelime sayısı kayıt başladığı andan itibarendir.

## YAPRAK 2.0 — Aşama 2–3 (m25 zaman çizelgesi, m26 araştırma/alternatif/beta)
| Test | Ortam | Sonuç |
|---|---|---|
| 97_timeline_test: yalnızca sahip; başka kitaba bağlantı, geçersiz saat reddi; anon erişimi yok | yerel PG16 | **Passed** |
| tests/timeline.test.ts: çelişki tespiti (aynı saat/farklı mekân, saat yoksa yumuşak uyarı, sıra uyumsuzluğu), saat ayrıştırma | npm test (25/25) | **Passed** |
| 98_beta_test: taslak/araştırma/alt içerik başkasına kapalı; beta okur kabulden önce okuyamaz, yalnızca kapsamdaki bölümü okur, tablo politikası kapalı kalır; süre dolunca/iptalde erişim biter; yabancı hiçbir şey göremez; okur notu doğrudan ekleyemez/karar veremez; yazar karar verir; okur yalnızca bonus içeriği görür | yerel PG16 | **Passed** |
| Tüm yerel testler + audit.sql | yerel PG16 | **Temiz** |
| tsc | yerel | **Passed** |
| Gerçek Supabase üzerinde m24–m26 uygulandı (Management API, tek sorgu) | gerçek Supabase | **Passed**: 8 tablo, 10 fonksiyon, RLS kapalı tablo 0 |
| 96/97/98 RLS testleri gerçek veritabanında (işlem içinde, sonunda geri alındı) | gerçek Supabase | **Passed**, kalıcı test verisi yok |
| Gerçek DB denetimi: indekssiz FK, search_path'siz SECURITY DEFINER | gerçek Supabase | **Temiz** |
| Arayüz (iPhone/web): zaman çizelgesi, ilişki haritası, bölüm panosu, araştırma, alternatif içerik, beta | — | **Denenmedi** (Confirm email açık: otomatik arayüz testleri yeni hesap açamıyor) |

Bilinen sınırlar: Kartlarda sürükle-bırak yerine ↑↓ düğmeleri var. Seri için ortak karakter/mekân/zaman çizelgesi ve seri okuma sırası sayfası henüz yok. Beta davetinde bildirim gönderilmiyor (davetler Yazar sekmesindeki "Beta davetlerim"de görünür).

Not (bilgi): Gerçek Supabase'de `anon` rolünün birçok tabloda tablo düzeyinde INSERT/UPDATE/DELETE yetkisi var (Supabase varsayılanı). Tüm tablolarda RLS açık ve politikalar `auth.uid()` ister; önceki RLS testleri (anon yazamaz) geçti. Sıkılaştırma için bu yetkiler ileride toplu geri alınabilir.

## YAPRAK 2.0 — Aşama 4 (m27: spoiler kontrollü yorumlar, portfolyo)
| Test | Ortam | Sonuç |
|---|---|---|
| 99_spoiler_test: ulaşılmayan bölümün yorumu ve spoiler işaretli yorum sunucuda gizlenir (gövde null); "tümünü göster" açar; kitabı bitiren/yazar her şeyi görür; hiç okumayan hepsini kilitli görür; anon çağıramaz; seçili alıntı sınırı (en çok 3) | yerel PG16 | **Passed** |
| m27 gerçek Supabase'e uygulandı + 99 testi gerçek DB'de (işlem içinde, geri alındı) | gerçek Supabase | **Passed** |
| Yerel tüm testler + audit.sql, tsc, npm test (25) | yerel | **Temiz / Passed** |
| Arayüz (iPhone/web): spoiler işareti ve gizleme, Bölüm yorumları bölümü, profil alıntıları, profil paylaşımı | — | **Denenmedi** |

Not: Spoiler gizleme yalnızca "Bölüm yorumları" RPC'si üzerinden sunucuda zorlanır; kitap sayfasındaki genel yorum ve okuyucu penceresinde spoiler işaretli yorumlar arayüzde gizlenir (veri API'den doğrudan okunursa açık görünür). Yazar yeni bölüm yayımlayınca takipçi bildirimi daha önce de çalışıyordu (new_chapter).

## Aşama 5 — Dışa aktarma ve yayın hazırlığı

| Test | Sonuç | Kanıt |
|---|---|---|
| Birim testleri (ZIP/CRC32, EPUB, DOCX, PDF-HTML, manuscript, timeline) | 32/32 geçti | `npm test` |
| `tsc --noEmit` | temiz | |
| EPUB: zip bütünlüğü, XML iyi-biçimlilik, pandoc ile okuma | Geçti | unzip -t, xmllint, pandoc |
| DOCX: python-docx ile açma, LibreOffice → PDF (99 sayfa, 210 bin karakterlik bölüm dahil) | Geçti | gerçek DB'den kitap, 27 ms üretim |
| PDF-HTML → PDF görsel kontrol (kapak, künye, içindekiler, kalın/italik, alıntı, ayraç) | Geçti | Playwright + pdftotext |
| Gerçek REST: `books→profiles` gömme | HTTP 200 (belirsiz gömme düzeltildi) | `profiles!books_author_id_fkey` |

**Yapılmadı / doğrulanmadı:** katı EPUB doğrulayıcı (epubcheck kurulamadı); expo-print PDF, paylaşım ve dosya yazma iPhone'da denenmedi; yeni arayüzler iPhone'da denenmedi; push bildirimleri.
Not: Bu rapor "yayına hazır" anlamına gelmez.

## Güvenlik taraması (m28)
- Gerçek DB: tüm public tablolarda RLS açık (0 kapalı); SECURITY DEFINER fonksiyonlarda search_path eksiği yok; indekssiz FK yok.
- Bulgu: `anon` rolünde 51 tabloda yazma yetkisi vardı (RLS koruyordu). m28 ile kaldırıldı; yazan RPC'ler (record_read, join_club, set_birth_date vb.) anon'dan alındı.
- Doğrulama (gerçek REST): anon okuma 200; anon yazma → 42501 izin yok; anon RPC → erişilemez. Yerel suite + audit temiz.
- Doğrulanmadı: giriş yapmış kullanıcıyla uçtan uca iPhone akışı (yetkiler `authenticated`te duruyor; yerel testler geçti).

## Görsel kimlik yenileme — Aşama 1 (jetonlar, tipografi, logo, ikonlar)
- Merkezi jetonlar `src/lib/theme.ts` (açık/koyu palet, tipografi ölçeği, süreler); ikon sistemi `src/components/Icon.tsx` (Lucide, dosya başına içe aktarma); logo `src/components/Logo.tsx` + açılış animasyonu `IntroSplash.tsx`; fontlar Fraunces (başlık/kitap adı) + Lora (yalnız okuyucu).
- Doğrulama: `tsc` temiz, `npm test` 32/32; web dışa aktarımıyla giriş ekranı açık ve koyu temada gerçek render alındı (yeni palet, Fraunces, logo görüldü).
- Yapılmadı: ekranlardaki dekoratif emojilerin (≈150 yer) ikonlara çevrilmesi (Aşama 2–5); kontrast ölçümü; iPhone/iPad testi. Uygulama ikonu/splash dosyaları yenilendi ama OTA ile değil, yalnızca yeni derlemede görünür.

## Görsel kimlik — Aşama 2 (alt gezinme, ana sayfa, kitap kartları, keşfet)
- Yeni `TabBar` (yuvarlatılmış, kayan gösterge, "Yaz" vurgulu), yeni `BookCard` (durum rozeti, kategori etiketi, sıralı giriş animasyonu, 0.97 basma), ana sayfa kısayolları ikona çevrildi, kategori karoları tema uyumlu.
- Doğrulama: `tsc` temiz, `npm test` 32/32. Web derlemesinde açık/koyu tema ekran görüntüsü alındı. DİKKAT: bu görüntülerde veriler gerçek değil; Supabase istekleri test düzeneğinde örnek verilerle taklit edildi (yalnızca görünüm denemesi). Gerçek hesapla iPhone testi yapılmadı.
- Yapılmadı: kalan emojiler (yazar merkezi, kitap detayı, okuyucu vb.), uzun basma vurgusu, iPad.

## Görsel kimlik — Aşama 3 (kitap detayı, okuyucu, kitaplık)
- Kitap detayı ve okuyucudaki emojiler/semboller ikon bileşenlerine (`IText`, `CheckRow`, ikonlu okuyucu düğmeleri) çevrildi; yer imi paragrafta blush renkli dolu ikon; beğeni pudra pembesi; kitaplıkta liste/raf (3 sütun) görünümü, tamamlanan kitapta adaçayı ilerleme çubuğu.
- Doğrulama: `tsc` temiz, `npm test` 32/32; kitap detayı ve kitaplık web derlemesinde (örnek veriyle taklit, gerçek veri değil) açık temada çizilip görüldü. Okuyucu ekranı çizilmedi (bölüm verisi taklidi yapılmadı) — yalnızca derleme/tsc ile denetlendi.
- Yapılmadı: okuyucuda dokununca kontrol gizleme/gösterme, sayfa çevirme efekti, tamamlama başarı animasyonu (Aşama 6), iPhone/iPad testi.

## Görsel kimlik — Aşama 4 (Yazar Merkezi, editör, profil)
- Yazar Merkezi kutucukları, kitap araçları (Button `icon` özelliği), sıralama okları, editör araç çubuğu (geri al/yinele ikonlu), profil rozetleri, hedefler ve diğer yazar ekranlarındaki emoji/semboller ikonlara veya düz metne çevrildi.
- Editörde yeni `SaveStatus`: Kaydediliyor / Kaydedildi / Kaydedilmedi / Kaydedilemedi göstergesi doğrudan gerçek kayıt durumundan (`state`, `dirty`, `saved`) beslenir; sahte animasyon yok.
- Doğrulama: `tsc` temiz, `npm test` 32/32; Yazar sekmesi web derlemesinde örnek veriyle (taklit, gerçek değil) çizilip görüldü. Editör, profil ve alt ekranlar çizilip görülmedi, yalnızca tsc/derleme.
- Yapılmadı: bölüm sıralama/yeni bölüm animasyonları, kalan emojiler (bildirim, mesaj, kulüp, gönderi vb. — Aşama 5), iPhone/iPad testi.

## Görsel kimlik — Aşama 5 (bildirimler, mesajlar, diğer ekranlar)
- Kalan tüm arayüz emojileri ve ✓/✕/→/★/☑ sembolleri ikonlara veya düz Türkçe metne çevrildi (bildirimler, gönderiler, kulüpler, akademi, yarışmalar, bahçe, rozet kutlaması, arama temizleme/kapat düğmeleri, yönetici). Tarama: `app/` ve `src/` .tsx dosyalarında arayüze ait emoji kalmadı (yalnızca kod yorumu). Kullanıcı içerikleri (kitap adı/açıklama/hikâye) dokunulmadı.
- Mesaj balonları kısa solma girişiyle gelir. Okunmamış bildirim zaten tint zemin + nokta ile gösteriliyordu.
- Doğrulama: `tsc` temiz, `npm test` 32/32. Bu aşamadaki ekranlar çizilip görülmedi (yalnızca tsc ve dışa aktarma derlemesi).
- Yapılmadı: Aşama 6 (animasyonların tamamlanması), Aşama 7 (koyu tema tam tarama, erişilebilirlik ölçümü, iPhone/iPad).

## Görsel kimlik — Aşama 6 (animasyonlar)
- Beğeni: iyimser güncelleme + pudra pembesi yayılma efekti + sönme; takip: renk/metin geçişi; yer imi (kitaplığa ekle): ikon dolu duruma geçer. Üçü de gerçek işlem başarısız olursa eski duruma döner ve uyarı gösterir (`useOptimistic`).
- Okuyucu: paragrafa dokununca üst kontroller gizlenir/görünür, ilerleme çubuğu yumuşak ilerler (`SmoothBar`), tema değişiminde arka plan geçişi (`useColorFade`), son bölümün sonunda (≥%97) adaçayı tamamlama işareti.
- Yazar stüdyosu: bölüm sıralamasında düzen animasyonu (`animateLayout`; gerçek taşıma başarılı olduktan sonra). Hareketi azalt açıkken animasyonlar atlanır.
- Doğrulama (web derlemesi, taklit sunucu — gerçek veri değil): beğeni dokununca anında "Beğenildi · 81" (başarılı yazma); yazma 500 hatası döndürülünce arayüz "Beğen · 80"e geri döndü. Not: web'de Alert görünmez, uyarı metni doğrulanmadı. `tsc` temiz, `npm test` 32/32.
- Yapılmadı: sayfa çevirme efekti, yeni bölüm ekleme animasyonu, kitaplık kategori geçişi animasyonu, 60 FPS ölçümü (cihazda ölçülmedi), iPhone/iPad.

## Görsel kimlik — Aşama 7 (kontrast, erişilebilirlik, iPad)
- Kontrast: `tests/contrast.test.ts` açık ve koyu temada 16 metin/zemin çiftini WCAG AA (≥4.5) için ölçer (ink, sub, brand, onBrand, sageText, danger, blushText vb.); başta bir çift (pudra pembesi metin, 2.41) başarısızdı, `blushText` jetonu eklenerek düzeltildi. 34/34 test geçti. Not: pudra pembesi yalnızca ikon/dolgu için (metin değil).
- Uygulama içi "Animasyonları azalt" anahtarı (Profil) + sistem "Hareketi azalt"; tüm animasyonlar `useReduceMotion` ile ikisine uyar.
- iPad: `supportsTablet: true`, `requireFullScreen`; içerik 780 px'e ortalanır. Web'de 1024x1366 koyu tema ekran görüntüsü alındı (örnek veri, taklit sunucu). Gerçek iPad/iPhone cihaz testi yapılmadı.
- Koyu tema: ana sayfa, keşfet, kitap detayı, giriş ekranı çizilip görüldü. Profil ekranı taklit sunucuyla çizilemedi (hata durumu görüldü).

## Yaprak 2.0 kalanlar (seri dünyası, sürükle-bırak, beta bildirimleri)
- Seri dünyası ekranı (`write/seriesworld`): serideki kitapların karakter/mekân/olayları tek ekranda, aynı adla geçenler ortak işaretli. Birleştirme mantığı `tests/seriesworld.test.ts` ile test edildi (2/2). Kitaplar arası zaman çelişkisi denetimi YOK (her kitabın olay günleri kendi içinde).
- Bölüm panosunda sürükle-bırak tutacağı (PanResponder): sıra hesabı `tests/drag.test.ts` ile test edildi (4/4); gerçek dokunmatik sürükleme cihazda DENENMEDİ (taşıma gerçek `move_chapter` RPC'siyle, hata olursa liste yeniden yüklenir).
- m29: beta daveti okura, beta notu yazara uygulama içi bildirim (tetikleyici). Yerel suite temiz; gerçek DB'ye uygulandı, test 98 `begin/rollback` içinde geçti, artık satır yok.
- Bildirim türleri uygulamada: beta_invite → /beta, beta_note → yazarın beta ekranı.

## Push bildirimleri (m30, m31)

| Test | Sonuç |
|---|---|
| Yerel PG16 paketi (`scripts/db-test.sh`, pg_net taklidiyle `99b_push_test.sql`) | Geçti: geçersiz jeton reddi, doğrudan insert yasağı, başkasının jetonunu görememe, `push_send` istemciden çağrılamaz, takip → push metni, jetonsuz kullanıcıya push yok, `push_test`, jeton silme |
| Gerçek DB: `push_send` → pg_net → Expo Push API | Geçti: HTTP 200; sahte jeton Expo tarafından `DeviceNotRegistered` ile reddedildi (hat çalışıyor). Geçici satır silindi, `push_tokens` boş |
| tsc, 72 birim testi | Geçti |
| **Gerçek iPhone'a teslim** | **DOĞRULANMADI.** Expo Go'da Profil → "Anlık bildirimler"i aç, "Deneme bildirimi gönder"e bas. Üretim (App Store) push'u için Apple Developer hesabı/APNs anahtarı gerekir. |

## İtiraz süreci (m32) — "Okuma Bahçem 2.0" prompt'u 15. madde

Kontrolde bulunan eksik: kaldırılan kitaplar için itiraz süreci yoktu. Eklendi: `appeals` tablosu, `create_appeal`, `admin_appeals`, `admin_resolve_appeal`, yazar ekranında itiraz paneli, yönetici "İtirazlar" sekmesi, `appeal_result` bildirimi.

| Test | Sonuç |
|---|---|
| Yerel PG16 `99c_appeal_test.sql`: yayındaki kitaba itiraz yok; yazar kaldırılmış kitabı geri açamaz; başkası itiraz edemez/doğrudan insert yok; kısa gerekçe ve ikinci açık itiraz reddi; başkası itirazı görmez; normal kullanıcı yönetici RPC'lerini çağıramaz; moderatör reddi (kitap kaldırılmış kalır) ve kabulü (kitap taslak olur); yazara bildirim; işlem günlüğü | Geçti |
| `scripts/audit.sql` | RLS kapalı tablo yok, anon yazma yetkisi yok, search_path'siz SECURITY DEFINER yok |
| Gerçek DB: m32 uygulandı; RLS açık, anon erişemez, yetkiler doğru | Doğrulandı (yapı/yetki). Gerçek hesapla davranış testi yapılmadı: üretim DB'sine test hesabı eklemek izin sistemince engelleniyor. |
| Cihazda itiraz formu ve yönetici sekmesi | **DOĞRULANMADI** |

## Kayıtta Koşul + Gizlilik onayı (m33)

| Test | Sonuç |
|---|---|
| Yerel PG16 `99d_terms_test.sql`: sürüm kaydı; zaman damgasını sunucu verir (istemcinin sahte tarihi yok sayılır); onaysız kayıtta boş; istemci sütunu okuyamaz; istemci güncelleyemez (kilit tetikleyicisi); normal profil güncellemesi bozulmadı | Geçti |
| `scripts/audit.sql` | Temiz |
| Gerçek DB: m33 uygulandı, sütun yetkisi yok, kilit tetikleyicisi var | Doğrulandı (yapı/yetki) |
| Web (örnek auth yanıtlarıyla): onay kutusu işaretsizken düğme pasif, tıklamada kayıt isteği GİTMİYOR; işaretliyken istek `terms_version: 2026-12` ile gidiyor; bağlantılar koşullar sayfasını açıyor | Geçti |
| **Bilinen sınır:** onay zorunluluğu uygulamada uygulanıyor. Sunucu, onaysız kaydı reddetmiyor (Supabase API'sine doğrudan istek atan biri onaysız hesap açabilir; kaydı boş kalır). Mevcut 2 hesapta onay kaydı yok. | — |
| Telefonda kayıt akışı | **DOĞRULANMADI** |

## Sosyal güncelleme — Aşama 1: Topluluk gönderileri (m34)

Kapsam: görsel kovası (`post-images`), çoklu görselli gönderi (en çok 6), yoruma cevap (tek seviye), kaydetme, düzenleme izi ("düzenlendi"), yazar etiketi, Topluluk akışı (Keşfet içinde sekme; takip edilenler 2 gün öncelikli, tür filtreleri, sayfalama).

| Test | Sonuç |
|---|---|
| Yerel PG16 `99e_community_test.sql`: kendi klasörüne yükleme / başkasının klasörüne yükleme reddi; başkasının klasöründeki görsel URL'i reddi; 7 görsel reddi; kendini etiketleme reddi; uygunsuz tür reddi; düzenleme izi; başkası gönderiyi düzenleyemez ve görseli silemez; cevap tek seviye, ikinci seviye reddi, yorum sayısı; kaydedilenleri yalnızca sahibi görür ve başkası adına kaydedilemez; akış önceliği (takip edilen önde), filtreler, sayfalama imleci; engellenen kullanıcının gönderisi akışta yok; anon akışı çağıramaz; gönderi silinince görseller silinir | Geçti |
| `scripts/audit.sql` | Temiz |
| Gerçek DB: m34 uygulandı; kova açık, tablolar RLS'li, anon akışı çağıramaz | Doğrulandı (yapı/yetki) |
| Birim testi `nestComments` (2 test), toplam 74 | Geçti |
| Web (örnek akış verisiyle; iPhone 390 px ve iPad 1024 px, açık/koyu): Topluluk sekmesi, filtre çipleri, kart, görsel kaydırma noktaları, etiketli yazar, beğeni durumu | Görsel kontrol yapıldı |
| **Cihazda fotoğraf seçme/yükleme, tam ekran görüntüleyici, yorum cevabı, düzenleme, kaydetme** | **DOĞRULANMADI** (yalnızca iPhone'da test edilebilir) |
| Bildirimler (cevap/etiket), profil sekmeleri, hikâye/alıntı/günlük entegrasyonu | Sonraki aşamalar |

**Not (navigasyon):** Topluluk, kullanıcı isteğiyle Keşfet içinden çıkarılıp alt çubukta ayrı sekme oldu (Ana Sayfa, Keşfet, Topluluk, Yaz, Kitaplığım, Profil). Web'de 360/390/1024 px genişliklerinde açık/koyu temada kontrol edildi: 6 sekme sığıyor, etiketler kesilmiyor. Cihazda doğrulanmadı.

## Sohbet Aşama 1 — mesaj istekleri, gizlilik, DM zenginleştirme (m35)

| Test | Sonuç |
|---|---|
| Yerel PG16 `99f_dm_test.sql`: tanımadık kişiye ilk mesaj "istek" olur, ikinci mesaj engellenir; alıcıda ana kutuda değil istekte görünür; kabul sonrası iki yönlü yazışma; reddedilen gönderen tekrar yazamaz; takip edilen kişiden gelen mesaj doğrudan kabul; "Kimse" ve "Takip ettiklerim" ayarları yeni sohbeti engeller; engel her iki yönde mesajı engeller ve konuşmayı listeden kaldırır; yanıt/kitap paylaşımı/arşiv/sessize alma; yeni mesaj arşivden çıkarır; okundu bilgisi varsayılan gizli, ikisi de açınca görünür; çevrimiçi durum gizli; özel görsel kovası: yalnızca kendi klasörüne yükleme, alıcı görür, üçüncü kişi göremez; doğrudan INSERT ve `read_at` okuma reddi | Geçti |
| Gerçek DB: m35 uygulandı; `messages` için authenticated'da INSERT ve `read_at` SELECT yok (yetki sorgusuyla doğrulandı) | Geçti |
| `tsc`, 74 birim testi, web paketleme | Geçti |

Sınırlar (dürüst): ekranlar cihazda denenmedi (fotoğraf yükleme, uzun basma menüsü, imzalı URL ile görsel); "Arkadaşlarım" ayarı Aşama 2'ye kadar kimseyi geçirmez; engellenen kişinin yeni hesapla dönmesi cihaz/IP bağı olmadan teknik olarak ayırt edilemez — yeni hesaplara günlük sınır, art arda ret sınırı ve bağlantı/görsel kısıtı uygulanır. Eski sürüm uygulama kopyaları doğrudan mesaj yazamaz (güncelleme gerekir).

## Sohbet Aşama 2 — arkadaşlık (m36)

| Test | Sonuç |
|---|---|
| Yerel PG16 `99g_friend_test.sql`: istek gönderme, tekrar/kendine istek reddi, istek sahibi kendi isteğini kabul edemez, kabul → arkadaş; "yalnızca arkadaşlar" ayarlı kişiye arkadaş doğrudan yazar, arkadaş olmayan yazamaz; ret sonrası 30 gün bekleme; "arkadaşlık isteği alma" kapalıyken istek reddi; engel arkadaşlığı düşürür | Geçti |
| Gerçek DB: m36 uygulandı (fonksiyonlar mevcut); `tsc`, 74 birim testi | Geçti |

Sınırlar: ekranlar cihazda denenmedi; arkadaşlık isteği için bildirim henüz yok (Aşama 5'te bildirim tercihleriyle gelecek).

## Sohbet Aşama 3 — grup sohbetleri (m37, m38)

| Test | Sonuç |
|---|---|
| Yerel PG16 `99h_group_test.sql`: yeni hesap grup kuramaz; kısa ad reddi; keşifte açık+onaylı görünür, davetli görünmez; açık gruba katılım, onaylı grupta istek, davetli gruba doğrudan katılım reddi; üye olmayan yazamaz ve mesajları göremez; aynı mesaj tekrarı reddi; duyuruyu yalnızca yönetici yapar, sabitleme; katılma isteğini yönetici kabul eder; üye yönetim işlemi yapamaz; tek kullanımlık davet bağlantısı ikinci kişide ve uydurma kodda reddedilir; "davet kabul etmem" ayarı davet göndermeyi engeller; reddedilen davet tekrar gönderilemez; susturulan üye yazamaz; çıkarılan üye tekrar katılamaz ve eski mesajları göremez; kapalı gruba yazılamaz | Geçti |
| Gerçek DB: m37 ve m38 uygulandı (fonksiyonlar mevcut); `tsc`, 74 birim testi, web paketleme | Geçti |

Sınırlar: ekranlar cihazda denenmedi (özellikle uzun basma menüleri, fotoğraf, davet kodu paylaşımı); grup fotoğrafı yükleme arayüzü yok (alan hazır); davet bağlantısı derin bağlantı değil, kod olarak paylaşılır; grup mesajı bildirimi ve sessize alma bildirim davranışı Aşama 5'te bağlanacak; şikâyetler `reports` tablosuna delil kopyasıyla yazılır, yönetici panelinde görünümü Aşama 6'da.

## Sohbet Aşama 4 — Topluluk odaları ve yöneticiyle iletişim (m39)

Karar değişikliği (kullanıcı isteği): odalar yönetici onayı beklemeden kullanıcılarca kurulur; sorun olursa yöneticiye ulaşılabilir.

| Test | Sonuç |
|---|---|
| Yerel PG16 `99i_room_test.sql`: 14 resmi oda kurulu; yeni hesap oda kuramaz; kullanıcı odayı onaysız açar; aynı/resmi isimle oda reddi; odalar oda keşfinde, grup keşfinde yok; resmi odaya katılım ve mesaj; oda sahibi olmayan odayı düzenleyemez; uygulama yöneticisi odada örtük yönetici (mesaj siler); yönetici kullanıcı odasını kapatır, resmi odayı kapatamaz, yönetici olmayan kapatamaz/açamaz; kapalı odaya yazılamaz; destek mesajı gönderme ve kısa konu reddi; yönetici olmayan destek listesini göremez/yanıtlayamaz; yönetici listeler ve yanıtlar, kullanıcı yanıtı ve bildirimi görür; başkasının destek mesajı görünmez | Geçti |
| Gerçek DB: m39 uygulandı, 14 resmi oda mevcut, fonksiyonlar mevcut; `tsc`, 74 birim testi | Geçti |

Sınırlar: ekranlar cihazda denenmedi; yönetici panelindeki "Destek" sekmesi ve yeni şikâyet türlerinin (oda/grup/mesaj) panelde eylem düğmeleri Aşama 6'da genişletilecek; yeni destek mesajı için yöneticiye anlık bildirim yok (panelde görünür); kullanıcıların kendi kurduğu oda adları için küfür/uygunsuzluk filtresi yok, şikâyet ve yönetici kapatması esas.

## Sohbet Aşama 4 eki — sınırların kapatılması (m40)

| Test | Sonuç |
|---|---|
| Yerel PG16 `99i_room_test.sql` (genişletildi): oda adında/açıklamasında yasaklı sözcük reddi; "Psikoloji" gibi masum sözcük reddedilmez; grup mesajı şikâyeti panelde görünür ve "kaldır" mesajı siler; resmi oda şikâyetle kapatılamaz; yeni destek mesajı yöneticiye bildirim düşürür | Geçti |
| Gerçek DB: m40 uygulandı (15 sözcük, 2 tetikleyici) | Geçti |

Sınırlar: yasaklı sözcük listesi küçük ve başlangıç niteliğinde (yalnızca belirgin küfürler); imla oyunlarıyla (ör. harf değiştirme) aşılabilir. Özel mesaj şikâyeti şimdilik "kullanıcı" şikâyeti olarak gider (mesaj metni gerekçeye yazılır). Bildirimin telefona anlık gitmesi mevcut push düzenine bağlıdır ve cihazda denenmedi.

## Topluluk sekmesinde birleştirme

Topluluk sekmesine Akış / Mesajlar / Gruplar / Odalar / Arkadaşlar / Kulüpler / Yarışmalar bölümleri toplandı. Ana sayfadaki mesaj simgesi Topluluk > Mesajlar'ı açar; profildeki "Mesajlar" satırı ve Yazma sekmesindeki "Yarışmalar" kısayolu kaldırıldı. Eski ekran adresleri (ör. `/messages`) çalışmaya devam eder.

| Test | Sonuç |
|---|---|
| `tsc`, 74 birim testi, web paketleme | Geçti |
| Web'de (örnek veriyle) Topluluk sekmesi üst bölüm çubuğu görünümü, 390 px | Görüldü; diğer bölümlerin gerçek veriyle görünümü ve cihaz davranışı denenmedi |

## Odalar yalnızca yöneticiden (m41)

Karar (kullanıcı): oda ve grupları yalnızca yönetici açar; kullanıcılar katılıp sohbet eder. Tek anahtarla (panel > Odalar) kullanıcı kurulumu geri açılabilir.

| Test | Sonuç |
|---|---|
| Yerel PG16 `99j_curated_test.sql`: anahtar kapalıyken kullanıcı oda ve grup kuramaz; yönetici olmayan yönetim RPC'lerini çağıramaz; kullanıcı kitap odasına katılıp yazar; yönetici oda açar/düzenler/kapatır/yeniden açar; yinelenen ad ve yasaklı sözcük reddi; anahtar açılınca kullanıcı oda kurabilir. 99h/99i testleri anahtarı açarak çalışır; resmi oda sayısı 21 | Geçti |
| Gerçek DB: m41 uygulandı; 21 resmi oda (14 kategori + 7 kitap), anahtar kapalı; `tsc`, 74 birim testi | Geçti |

Sınırlar: 7 kitap odası (Suç ve Ceza, Sefiller, Simyacı, 1984, Küçük Prens, Yüzüklerin Efendisi, Dune) uygulamadaki kitaplara bağlı değil (üretimde yayımlı kitap yok); yalnızca ad. Yönetici ekranı cihazda denenmedi.

## Tek sohbet odası (m42)

Karar (kullanıcı): şimdilik tek sohbet grubu yeterli. Yalnızca "Genel Sohbet" odası açık; diğer 20 resmi oda silinmedi, kapatıldı (panel > Odalar'dan yeniden açılabilir). Oda listesinde arama ve kategori süzgeci yalnızca 5'ten fazla oda açıkken görünür.

| Test | Sonuç |
|---|---|
| Yerel PG16 `99j_curated_test.sql` (genişletildi): tek açık resmi oda "Genel Sohbet", diğerleri kapalı; önceki oda/grup/destek testleri "Genel Sohbet" üzerinden geçer | Geçti |
| Gerçek DB: m42 uygulandı; açık oda listesi yalnızca "Genel Sohbet"; `tsc`, 74 birim testi | Geçti |

## Sohbet Aşama 5 — bildirim tercihleri ve Rahatsız Etme (m43, m44)

| Test | Sonuç |
|---|---|
| Yerel PG16 `99k_notif_test.sql`: varsayılan tercihler; Rahatsız Etme penceresi gece yarısını aşarken doğru (00:30 içinde, 15:00 dışında, 23:00 içinde, 08:00 sonrası dışında); belirli günler (yalnızca Cuma gecesi penceresi); geçersiz saat dilimi/seviye/bilinmeyen anahtar/yanlış tür reddi; DND "hepsi": telefona push gitmez ama uygulama içi bildirim oluşur; "yalnızca önemli": tanımadıktan DM push yok, arkadaştan DM ve destek yanıtı push gider; erteleme önemli olanı da susturur; ana anahtar kapalıyken push yok, açılınca gider; kapalı tür hiç bildirim satırı üretmez; DM bildirimi (ilk mesaj bildirir, okunmamışken yığılmaz, konuşma açılınca okundu, sessize alınan konuşma üretmez); arkadaşlık isteği/kabul bildirimi; grup: yanıt bildirimi, sessize alınan grup üretmez, duyuru üyelere gider, sessize alana ve gönderene gitmez | Geçti |
| Gerçek DB: m43 ve m44 uygulandı (4 tetikleyici, 3 fonksiyon); `tsc`, 74 birim testi, web paketleme | Geçti |

Sınırlar (dürüst): push iletimi yerel testte pg_net taklidiyle doğrulandı; gerçek telefona düşme, Rahatsız Etme saatinde sessizlik ve bildirime dokununca ilgili sohbeti açma cihazda denenmedi (bildirime dokunma yönlendirmesi yalnızca uygulama içi bildirim listesinde var, push'a dokunma yönlendirmesi eklenmedi). Rahatsız Etme saati cihazın saat dilimiyle kaydedilir; seyahatte saat dilimi değişirse ayar ekranı açılınca güncellenir. Grup mesajları kalabalık odaları yığmamak için yalnızca yanıt ve duyuruda bildirim üretir (her mesajda değil). "Yalnızca önemliler" listesi sabittir.

## Sohbet Aşama 6 — şikâyet, yaptırım, itiraz, yönetim (m45, m46)

| Test | Sonuç |
|---|---|
| Yerel PG16 `99l_sanction_test.sql`: özel mesaj şikâyetinde delil kopyasını sunucu yazar (istemcinin uydurma delili ezilir); hedef kullanıcı sunucuda belirlenir; kendi mesajını veya ilgisiz kişinin mesajını bildirme reddi; yönetici olmayan yaptırım veremez; panelde delil ve hedef görünür, yaptırım şikâyeti çözer; kendine/süresiz susturma reddi; susturulan kullanıcı DM, arkadaşlık isteği gönderemez ama okuyabilir; yaptırım bildirimi; "Yaptırımlarım" listesi; kısa itiraz reddi, geçerli itiraz, ikinci açık itiraz reddi, başkasının yaptırımına itiraz/görme reddi; itiraz kabulü yaptırımı kaldırır ve bildirir; uyarı kısıtlamaz ve itiraza konu olmaz; yasak süresiz, yönetici kaldırır | Geçti |
| 99i testi güncellendi: grup mesajı şikâyetini mesajın sahibi değil, başka üye yapar | Geçti |
| Gerçek DB: m45 ve m46 uygulandı (4 tetikleyici, 4 fonksiyon); `tsc`, 74 birim testi, web paketleme | Geçti |

Sınırlar: ekranlar cihazda denenmedi (şikâyet sebebi menüsü, Yaptırımlarım, panelde Sohbet sekmesi ve yaptırım düğmeleri); otomatik yaptırım yoktur, bildirim sayısı yalnızca panelde gösterilir ve karar yöneticiye aittir; yaptırım kullanıcıyı gruplardan çıkarmaz, yalnızca mesaj ve arkadaşlık isteği göndermesini engeller; grup mesajı şikâyetinde mesaj silinmişse delil kopyası şikâyette durur.

## Sosyal Aşama 2 — Hikâyeler (24 saat)
- Veritabanı (m47, gerçek DB'ye uygulandı): `stories`, `story_views`, `story_reactions`, `story_highlights`, `story_highlight_items`; özel `story-media` kovası; görünürlük tek fonksiyonda (`story_visible`): engel, askı, süre dolumu, kitle (herkes/takipçi/arkadaş).
- Yerel çok kullanıcılı test `99m_story_test.sql` geçti: kitle kuralları, engel, medya dosyası erişimi, görüntülenme (tekrar/kendi/yabancı sayılmaz), özet bildirim, tepki doğrulaması, süre dolumu, öne çıkan görünürlüğü ve sahiplik, silme, temizlik, günlük sınır.
- İstemci: tepsi (Topluluk > Akış), oluşturma (yazı/fotoğraf, kitle, serbest yer adı — GPS yok), tam ekran görüntüleyici (dokun/basılı tut, tepki, yanıt = DM), görüntüleyen listesi, arşiv ve öne çıkanlar, bildirim metinleri.
- Dürüst sınırlar: cihazda doğrulanmadı; temizlik işi satırları siler, depodaki görsel dosyaları silinmez (yetim dosya kalır); kitap/alıntı/gönderi türleri veritabanında hazır ama paylaşma düğmeleri sonraki aşamada; öne çıkanı başkası izlerken yanıt/tepki kapalı; push metni genel.

## Sosyal Aşama 3 — Alıntı Stüdyosu 2.0
- 10 şablon (Klasik, Minimal, Çerçeve, Büyük tırnak, Şiir, Afiş, Defter, Daire, Dergi, Sade) tek yapılandırma tablosundan çiziliyor; şablon adı mevcut `quotes.style` JSON'una yazılıyor (veritabanı değişikliği yok, eski alıntılar Klasik görünür).
- Otomatik yerleşim: metin uzunluğuna ve kart boyuna göre punto hesaplanır (platformdan bağımsız); 300 karakterlik alıntı da kartın dışına taşmaz. Web ön izlemesinde 10 şablon × farklı metin uzunluğu × kare/hikâye boyu görsel olarak kontrol edildi (örnek veriyle).
- Paylaşım: görsel olarak, akışta, hikâyemde (kare/hikâye boyu, kitle seçimli) ve yalnızca kaydet. Alıntı metninin kitapta aynen geçme kuralı sunucuda aynen duruyor.
- Dürüst sınırlar: gerçek cihazda yazı tipi ölçüleri farklı olabilir; punto hesabı tahminidir (çok uzun + dar durumda küçük kalabilir). Hikâye paylaşımı kart görseli olarak yüklenir.

## Topluluk Prompt — Aşama 2: Gizli hesap, takip istekleri, sessize alma (m48)
- Gizli hesabı artık doğrudan takip edilemez; `follow_user` RPC istek oluşturur, sahibi `respond_follow_request` ile kabul/red eder; takipçi çıkarma, isteği geri çekme, hesap açılınca bekleyen isteklerin otomatik kabulü, saatte 60 takip/istek sınırı.
- Gizli hesabın gönderileri ve hikâyeleri (kitle "herkes" olsa bile) yalnızca takipçilere açık — RLS ve `story_visible` ile sunucuda.
- Sessize alma: akıştan ve hikâye şeridinden çıkarır; sunucuda uygulanır; engellemeden farklı olarak bildirim/erişim değişmez.
- Yerel test `99n_private_test.sql` geçti (istek, kabul, red, çıkarma, geri çekme, otomatik kabul, sessize alma, engelli kişi istek atamaz). Eski bahçe testi yeni akışa uyarlandı.
- Sınırlar: gizli hesabın yayımlanmış kitapları ve herkese açık alıntıları hâlâ herkese açık (bilinçli; yazar profili). Cihazda doğrulanmadı.

## Topluluk Prompt — Aşama 3: Hikâye düzenleyici ve gizlilik genişletmesi (m49)
- Veritabanı: `stories.overlays` (sürüklenebilir yazı katmanı: metin, konum, boyut, renk — sunucuda sınırlanır/doğrulanır), `stories.tags` (kullanıcı/kitap etiketi; adı sunucudan alınır), yeni kitleler `close_friends` ve `selected`, `close_friends`, `story_selected`, `story_hidden_from` tabloları, hikâye şikâyeti (`reports.target_type='story'`: kanıt sunucuda kopyalanır, hikâye silinse de kalır) ve yönetici paneli kaldırma işlemi; etiketlenene `mention` bildirimi.
- Yerel test `99o_story_editor_test.sql` geçti: yakın arkadaş / seçili kişi / belirli kişiden gizleme / takipçi kuralları, değer sınırlama, etiket doğrulama, bildirim, şikâyet kuralları ve yönetici kaldırma.
- İstemci: düzenleyici (galeri + kamera, yazı katmanı sürükleme, renk/boyut, etiket, yer adı, önizleme adımı, 5 kitle seçeneği), yakın arkadaş / gizleme ekranı, görüntüleyicide etiket dokunma, şikâyet ve engelleme menüsü, kitap sayfasından "Hikâyemde paylaş".
- Sessiz video: **eklenmedi.** Cihazda kaydedilen videonun ses kanalını ek paket olmadan silemiyoruz; "ses kesinlikle yok" kuralını bozmamak için fotoğraf ve yazı ile sınırlı tutuldu.
- Sınırlar: sürükleme/kamera/klavye davranışı iPhone'da denenmedi (web önizlemesinde yalnızca yerleşim görüldü). Kamera izni metni `app.json`'da eklendi; Expo Go'da çalışır, bağımsız yapıda (EAS build) gerekir.

## Topluluk Prompt — Aşama 4: Etiket, keşif, arama, profil galerisi (m50)
- Veritabanı: `post_hashtags`, `post_mentions` (gönderi eklenince/düzenlenince otomatik; Türkçe harfli etiket normalleştirme), `@kullanıcı` bahsedilene `mention` bildirimi (tekrarsız, en çok 5 kişi), `posts_list` (etiket / arama / popüler / yeni / fotoğraf / yazar / etiketlendiği kapsamları; RLS ile gizli hesap ve engel kuralları aynen geçerli), `trending_hashtags`, `search_hashtags`, kurala dayalı `suggested_users` (gizli/engelli/sessize alınan önerilmez), `profile_post_count`. Mevcut gönderiler için etiket geri dolduruldu.
- Yerel test `99p_explore_test.sql` geçti.
- İstemci: Topluluk > Keşif (arama: kişi/gönderi/etiket/kitap, popüler etiketler, önerilen kişiler + takip, popüler/yeni/fotoğraf listeleri), etiket sayfası, tıklanabilir #etiket ve @kullanıcı, profilde Kitaplar / Gönderiler (galeri) / Etiketlendiği sekmeleri ve gönderi sayısı, akış filtreleri "Takip Edilenler" ve "Keşfet" (takip edilen yoksa otomatik Keşfet).
- Dürüst sınır: öneriler kurala dayalıdır (takipçi sayısı + son 30 gün gönderi etkinliği); yapay zekâ veya kişisel ilgi alanı modeli yok. "İlgi alanına göre içerik" bu aşamada yok. Gönderi görsel kovası (`post-images`) herkese açık URL'li; gizli hesabın gönderi görselinin adresi bilinirse açılabilir (Aşama 7'de özel kovaya taşıma değerlendirilecek).

## Topluluk Prompt — Aşama 5: Gönderi seçenekleri, yorumlar, bildirimler (m51, m52)
- Gönderi: taslak (en çok 20, yalnızca sahibi görür, yayımlayınca akışın en üstüne düşer), görünürlük (herkes / yalnızca takipçiler — RLS ile sunucuda), yorumları kapatma (sunucuda yeni yorumu reddeder), profilde sabitleme (en çok 3; galeride önde), yer adı (yalnızca metin), kamera + kırparak ekleme + fotoğraf sırasını değiştirme.
- Yorum: beğeni (`comment_likes`, sayaç sunucuda), sıralama (eskiden yeniye / yeniler / en beğenilen), yasaklı sözcük filtresi, aynı yorumu 2 dk içinde tekrar gönderme engeli, aynı gönderi metnini 10 dk içinde tekrar paylaşma engeli (mevcut dakika/gün sınırlarına ek).
- Bildirimler: gönderi beğenisi (kişi başı tek), yoruma yanıt, yorumda ve gönderide @bahsetme / etiketlenme, hikâye etiketi (ayırt edilir). Kategori anahtarları mevcut ayarlardaki beğeni/yorum anahtarlarına bağlı.
- Güvenlik düzeltmesi: `home_feed` (RLS'yi atlayan sunucu fonksiyonu) artık taslakları ve sessize alınanları göstermiyor.
- Yerel testler `99q_post_options_test.sql` + önceki tüm paketler geçti.
- Sınırlar: temel düzenleme = kırpma (sistem fotoğraf seçicisinin kırpıcısı); filtre/ayar yok. Cihazda denenmedi.

## Mesajlaşma ekleri (m53)
- DM'de mesaj sabitleme (`pin_dm_message`): iki taraf da sabitleyebilir, sohbette en fazla 3; yabancı kullanıcı sabitleyemez. Yerel test: `99r_dm_pin_test.sql` (geçti).
- Gönderi ekranından "Mesajla gönder": sohbet listesindeki kabul edilmiş kişilere `post` türünde mesaj.
- Zaten vardı (denetlendi): metin/fotoğraf/kitap/gönderi mesajı, yanıtlama, kendi mesajını silme, sessize alma, okundu bilgisi ayarı, mesaj istekleri, kimin yazabileceği ayarı, grup rolleri/sabitleme.
- Doğrulanmadı: gerçek iPhone'da denenmedi.

## Aşama 7 – güvenlik/arayüz boşlukları
- Yorum şikâyeti (post_comment) gönderi ekranına eklendi; moderasyon paneli bunu zaten işliyordu.
- Takipçi listesinde (yalnız kendi listende) "Çıkar" düğmesi: `remove_follower` RPC'sine bağlandı.
- Yeni yüklenen görsellerin dosya adına rastgele ek eklendi (tahmin edilebilirlik azaldı).
- AÇIK SINIR: `post-images` kovası hâlâ herkese açık; eski görsellerin bağlantısını bilen biri gizli hesabın fotoğrafını görebilir. Özel kovaya taşımak tüm görsel gösterim noktalarını imzalı bağlantıya çevirmeyi gerektirir; riskli olduğu için ayrı bir iş olarak bırakıldı.
- Gerçek iPhone'da denenmedi.

## Topluluk – 15 senaryo özeti (yerel çok hesaplı veritabanı testleri)
Yöntem: yerel Postgres'te ≥2 hesapla RLS dahil gerçek sorgular. Arayüz/iPhone testi YAPILMADI.
| # | Senaryo | Kanıt | Durum |
|---|---|---|---|
| 1 | Hikâye 24 saat, süresi dolan görünmez | 99m | Veritabanı testi geçti |
| 2 | Hikâye kitleleri (herkes/takipçi/yakın/seçili), gizleme | 99m, 99o | Geçti |
| 3 | Hikâye görüntüleyenler, tepki, arşiv, öne çıkan | 99m | Geçti |
| 4 | Gizli hesap + takip isteği kabul/red | 99n | Geçti |
| 5 | Engel/sessize alma akış ve hikâyeden gizler | 80, 99n | Geçti |
| 6 | Gönderi taslak/görünürlük/yorum kapatma/sabitleme | 99q | Geçti |
| 7 | Hashtag, etiket, keşfet, arama | 99p | Geçti |
| 8 | Yorum beğeni/sıralama/yanıt bildirimi | 99q | Geçti |
| 9 | DM istekleri, gizlilik (herkes/takip/karşılıklı/hiç) | 99f | Geçti |
| 10 | DM mesaj sabitleme | 99r | Geçti |
| 11 | Grup rolleri, onaylı/özel grup, davet izni | 99h | Geçti |
| 12 | Bildirim kategorileri, tekrar yok, DND | 99k | Geçti |
| 13 | Şikâyet (gönderi/yorum/mesaj/hikâye) | 99m, 99o, 99c | Geçti; yorum şikâyet arayüzü eklendi, cihazda denenmedi |
| 14 | Spam sınırları (gönderi, yorum, hikâye 30/gün, takip isteği 40/saat) | 60, 99s | Geçti |
| 15 | Sesli özellik yok | Kod taraması: uygulama kodunda ses kaydı/oynatma/arama/canlı oda yok (package.json’da kullanılmayan expo-audio paketi duruyor; kaldırma onayına bırakıldı) | Doğrulandı |
Bilinen sınırlar: post-images kovası herkese açık; sessiz video yok; öneriler kurala dayalı; cihazda denenmedi.

## Gönderi görselleri özel kovaya taşındı (m55–m56)
- `post-images` kovası artık özel; görseller 1 saatlik imzalı bağlantıyla gösteriliyor (`src/lib/signed.ts`: galeri ve profil ızgarası).
- Depolama okuma kuralı: gönderiyi görebilen (gizli hesapsa takipçi) görseli de görebilir. Yerel test `99t_post_images_test.sql` geçti (takipçi olmayan göremez, takipçi/sahip görür).
- Canlıda geçiş anında hiç gönderi görseli yoktu; mevcut görsel kırılmadı.
- Kalan sınır: imzalı bağlantı 1 saat geçerli; bağlantıyı alan biri o süre içinde paylaşabilir. İmzalı bağlantı gerçek cihazda denenmedi.
- Kullanılmayan `expo-audio` paketi kaldırıldı (kodda ses özelliği yok).

## Sana özel (kural tabanlı) + gönderiyi hikâyede paylaşma (m57)
- Keşfet'te "Sana özel": son 14 gün, kendi gönderin hariç; beğendiğin/kaydettiğin gönderilerin etiketleri ve beğendiğin yazarlar puanı artırır. Yapay zekâ/öğrenen model DEĞİL, sabit kural. Test `99u_foryou_test.sql` zayıf bir kanıt: beğenilen gönderinin üstte çıktığını ve kendi gönderinin çıkmadığını doğrular; ince ayar ve kalite cihazda/gerçek veriyle gözlenmedi.
- Gönderi ekranında "Hikâyemde paylaş" (kind 'post'; hikâye izleyicisi gönderiye açar, görünürlük gönderinin kendi kuralıyla korunur).
- Hikâyede gönderi ETİKETLEME ayrı bir etiket türü olarak yok; gönderi paylaşımı bu şekilde karşılandı.

## Hikâye görüntüleyen listesi kapatıldı
- Hikâye sahibi yalnızca görüntülenme ve tepki SAYISINI görür; "kimler gördü" listesi arayüzde kapalı (`SHOW_VIEWERS = false`, `app/story/view.tsx`).
- Not: sunucudaki `story_viewers` fonksiyonu hâlâ var; arayüz çağırmıyor. Kalıcı gizlilik istenirse sunucuda da kapatılabilir.

## Hikâyede kitap paylaşma + pencere klavye düzeltmesi
- Hikâye düzenleyicide "Kitabım" sekmesi: kendi yayındaki kitaplarından birini seç, kapak + başlıkla hikâye olur; izleyici kitabı açar. Görüntüleyici kapak/başlığı kitabın gerçek verisinden çeker.
- "Kullanıcı / kitap etiketle" penceresi klavyenin arkasında kalıyordu (alttan açılan pencere + otomatik odak). Tüm alt pencereler (BottomSheet) artık klavye yüksekliği kadar yukarı çıkıyor.
- Sınır: sunucu, hikâyedeki kitabın gönderene ait olmasını zorunlu tutmuyor (yalnızca arayüz kendi kitaplarını listeliyor; başka kitap da paylaşılabilir, kitap sayfasından zaten paylaşılabiliyor). Cihazda denenmedi.

## Lacivert–mavi tasarım sistemine geçiş (Aşama 1–3)
- Mevcut merkezi palet (`src/lib/palette.ts`) genişletildi; ikinci tema sistemi kurulmadı. Anlamsal adlar eklendi (background, surface, surfaceSecondary, elevatedSurface, primary, primaryAccent, secondaryAccent, textPrimary/Secondary/Muted, border, divider, success, warning, error); eski kısa adlar (bg, card, ink, brand …) aynı değerlere bağlı takma ad olarak kaldı, böylece tüm ekranlar tek seferde yeni renklere geçti.
- Açık/koyu değerler talimattaki tabloyla aynı. Tek sapma: açık temada ikincil metin #64748B yerine #5B6B80 (açık gri zeminde AA kontrastı 4.5'in altında kalıyordu, test yakaladı). Kontrast testleri (34) geçiyor.
- Tema seçimi (Sistem/Açık/Koyu) ve kalıcılık zaten vardı (profil ekranı, AsyncStorage); aynen korundu.
- Sabit renkler: kapak yer tutucuları, illüstrasyon kategorileri, logo/açılış ekranı, giriş logosu, rozetler, hikâye zeminleri (plum→lacivert, gece), alıntı şablonları (4 şablon mavi ailesine alındı), okuma ekranı açık/koyu teması ve okuma vurgusu (mavi) güncellendi. Okuma ekranının bağımsız tercihi (açık/sepya/koyu) korundu.
- Bilerek değişmeyenler: bahçe illüstrasyonu (doğal renkler), diğer kullanıcı içeriği şablonları (pudra, adaçayı), hikâye yazı renk seçenekleri, PDF dışa aktarma.
- Doğrulama: tip kontrolü, 74 birim testi, web derlemesi; açık ve koyu temada örnek veriyle (gerçek veri değil) Topluluk/Ana Sayfa/Kitaplık ekran görüntüleri. iPhone'da denenmedi. app.json'daki splash/ikon arka planı yalnızca yeni yerel derlemede etkili olur; splash görselinin kendisi eski renkte kalabilir.

## Yeni vizyon – Faz 2A/2B
**Faz 2A – Alt menü:** 5 sekme (Ana Sayfa, Keşfet, Yaz, Topluluk, Kitaplığım). Profil alt menüden çıktı; her sekme başlığındaki kişi simgesinden ve ana sayfadaki avatardan açılıyor. Ana sayfa bölümleri (Sana Özel, Okumaya Devam Et, Takip Ettiklerin, Editör seçkileri, Haftanın/Çok okunan/Yeni/Tamamlanan, Yükselen/Yeni yazarlar, türler) zaten vardı. Web önizlemesinde (örnek veri) doğrulandı; iPhone'da denenmedi.
**Faz 2B – Yaş derecesi (m58):** Genel/13+/16+/18+ (`books.age_rating`) ve 8 içerik uyarısı etiketi (`content_tags`). Erişim SUNUCUDA: `books_read` politikası ve kitap listeleyen 6 yetkili fonksiyon `age_visible()` kullanır; doğum tarihi olmayan ya da oturumsuz kullanıcı derecelendirilmiş kitabı görmez. Eski `mature` anahtarı tetikleyiciyle senkron (eski istemci uyumu). Test `99v_age_rating_test.sql` (14/17/25 yaş ve yazar), mevcut `40_age_test` regresyonu yakaladı ve düzeltildi; tüm test paketi geçti. Canlıya uygulandı, eski koşul kalmadı. Geri alma: docs/GERI_ALMA.md.
Sınır: doğum tarihi kullanıcı beyanıdır (doğrulanmış kimlik değil); arayüz cihazda denenmedi.

**Faz 3 (kısmi) – Raf yönetimi (m59):** Özel rafı yeniden adlandırma ve silme (RLS zaten vardı, arayüz eklendi; sistem rafları değişmez), raf içi kitap sıralama (`reorder_shelf`, ▲▼ düğmeleri) ve rafdan çıkarma (onaylı). Test `99w_shelf_test.sql`: sıralama, ad değiştirme, sistem rafı korunması, başkasının rafını sıralayamama, silme. Tüm paket geçti, canlıya uygulandı. Cihazda denenmedi. Eksik: ayrı "okuma geçmişi" sayfası (şimdilik son okunanlar satırı var).

## Yapılmayanlar turu 1 (m60–m61)
- Editör: paragraf hizalama (Ortala / Sağa; `~o ` / `~s ` işareti, okuma ve önizlemede uygulanır, dışa aktarmada metne sızmaz). Birim testi eklendi (75 test). Otomatik kaydetme kodu zaten vardı (2 sn gecikmeli kayıt, yerel yedek, çakışma sorusu, "Kaydediliyor/Kaydedildi/Başarısız" göstergesi); gerçek koşulda (uçak modu, uygulamayı kapatma) cihazda denenmedi.
- Telif bildirimi (m60): ayrı form (`/copyright/[id]`), hak sahibi adı, iletişim, özgün eser, açıklama ve doğruluk beyanı zorunlu; kayıt mevcut şikâyet kuyruğuna ve delil alanına düşer (yalnızca bildiren ve yönetim görür). Test `99x_copyright_test.sql`.
- Hikâyede kitap/gönderi doğrulaması (m61): paylaşılan kitap yayında ve paylaşana görünür olmalı (yaş kuralı dahil), başlık sunucuda gerçek ad olarak yazılır; gönderi yayında ve (kendi gönderisi ya da herkese açık) olmalı. Test `99y_story_ref_test.sql`; eski hikâye testi gerçek kitap kullanacak şekilde düzeltildi.
- Okuma geçmişi sayfası (`/history`, kitaplıktan açılır) ve Keşfet'te "Yeni yazarlar" şeridi.
- Tüm veritabanı testleri geçti; canlıya uygulandı. Arayüz cihazda denenmedi.

## Yapılmayanlar turu 2 — Satır içi (herkese açık) yorumlar (m62)
**Tasarım:** `comments.anchor` (jsonb: seçilen metin q ≤300, öncesi/sonrası bağlam, paragraf sırası ve konum yalnızca ipucu). Konum istemcide her açılışta alıntı+bağlamla yeniden çözülür (`src/lib/anchor.ts`); bölüm düzenlenip alıntı bulunamazsa yorum silinmez, "metin değişti" etiketiyle listede kalır.
**Sunucu (m62):** anchor doğrulama tetikleyicisi (bölüme bağlı ana yorum, q 1–300, boyut sınırı, değiştirilemez; yanıt ana yorumla aynı bölümde olmalı), `book_comment_likes` + sayaç tetikleyicisi + RLS, `chapter_inline_comments` RPC (invoker: engelleme/yaş kuralı geçerli; ulaşılmamış bölüm ve spoiler yorum gövdesi sunucuda gizli; yazar/yorum sahibi/bitirenler görür).
**İstemci:** WordPicker'a "Yorum yap"; paragrafta yorum sayısı balonu; yorum akışı (beğeni, yanıt, sil — yazar da silebilir, bildir); bölüm yorumları penceresinde "Metne bağlı yorumlar" listesi (yetimler dahil).
**Testler:** `99z_inline_comments_test.sql` (3 hesap: geçerli/geçersiz anchor, yanıt kuralları, spoiler kilidi, çift beğeni, başkası adına beğeni, başkasının yorumunu silememe, çift yönlü engelleme, yazar silme + yanıt zinciri) geçti; tam DB paketi çıkış 0, denetim 4×"(yok)". JS birim testleri 82/82 (anchor: paragraf ekleme, paragraf içi düzenleme, tekrarlanan ifade, silinme→yetim, işaretli metin, 300 sınırı). tsc temiz, web export başarılı.
**Bilinen sınırlar:** cihazda doğrulanmadı; yorum metni üzerinde altı çizili işaret yok (paragraf sonunda sayı balonu); yalnızca tek paragraf içi seçim; çok kısa tek kelimelik alıntılar bağlam tutmazsa yanlış yere bağlanmamak için yetim sayılır; yanıt/beğeni bildirimi eklenmedi.

## Yapılmayanlar turu 3 — Yorum beğeni/yanıt bildirimleri (m63)
Kitap/satır içi yorum beğenisi ve yanıtı için bildirim: `book_comment_like` (tekrar yok, kendi beğenisi yok, engelli çift yok), `book_comment_reply` (kitap yazarına ayrıca gitmez; zaten 'comment' alır). Bildirim tercihleri (beğeni/yorum anahtarları) yeni tiplere uygulanır. Bildirime dokununca ilgili bölüme gidilir. Test `99za_comment_notif_test.sql` (3 hesap) geçti; tam DB paketi çıkış 0, denetim 4×"(yok)"; JS testleri ve web export temiz.
Sınırlar: cihazda doğrulanmadı; push bildirim metni tip bazlı özelleştirilmedi; 14 senaryolu uçtan uca betik ve performans ölçümü (gerçek veriyle) yapılmadı — mevcut listeler sayfalı/limitli (yorum 50/300) ve ilgili indeksler var.

## Denetim turu — istem maddeleri tekrar tarandı (m64)
Bulunan eksik: Aşama 8'deki "grup daveti" bildirimi yoktu (davet yalnızca Mesajlar > Gruplar'da listeleniyordu). m64: davet edilene `group_invite` bildirimi (tercih: "Grup ve oda"), bildirime dokununca Gruplar ekranı. Test `99zb` geçti; tam paket çıkış 0; denetim 4×"(yok)".
Bulunan ama yapılmayan: veri dışa aktarma ("verilerimi indir") yok (hesap silme var); metin i18n katmanı yok; destek ekranındaki dişli düğme uygulamadan değil, Expo Go geliştirici menüsü düğmesidir (sürüm derlemesinde görünmez).

## Kapsamlı denetim turu (m65)
Yapılan otomatik denetimler: (1) istemcinin çağırdığı 143 RPC'nin tamamı veritabanında var; 65 tablo/görünüm referansı geçerli; basit select sütunları şemayla uyumlu. (2) Koddaki tüm yönlendirme hedefleri (84 ekran) gerçek rotalara çözülüyor. (3) Kodda gömülü gizli anahtar, console.log, boş catch yok. (4) Yabancı (ilişkisiz) hesap sondajı: taslak/takipçi-özel gönderi, gizli hesap gönderi/hikâyesi, yayında olmayan kitap/bölüm, herkese açık olmayan alıntı, yayında olmayan kitabın yorumları, 18+ kitap görünmüyor. (5) 84 ekran örnek verilerle web'de açıldı: yakalanmamış sayfa hatası yok (örnek veriyle, gerçek veriyle değil).
Bulunan ve düzeltilen: davetli (kind=invite) okuma kulüplerinin üye listesi yabancılara görünüyordu → m65 (yalnızca üyeler ve herkese açık kulüpler). Test 99zc.
Sınırlar: cihazda gerçek akış denenmedi; duman testi yalnızca çökme arar, görsel doğruluğu ölçmez; PostgREST üzerinden gerçek HTTP testi yapılamadı (üretimde test hesabı yok).

## KVKK veri dışa aktarma + metin katmanı temeli (m66)
`export_my_data()` (definer, sabit search_path, yalnızca authenticated): çağıranın kendi profili (rol/askı alanları hariç), kitap/bölüm, yorum, gönderi, alıntı, vurgu, yer imi, raflar, okuma ilerlemesi, takip/takipçi/engelleme (yalnızca kimlikler), hikâyeler (medya yolu hariç). Profil ekranında "Verilerimi indir (JSON)" → iOS paylaşım sayfası. Test 99zd: yalnızca kendi verisi, başkasının kitabı yok, rol alanı yok, anon çağıramaz. Tam paket çıkış 0, denetim 4×"(yok)".
`src/lib/i18n.ts`: t() + sözlük + setLocale; şimdilik yalnızca yeni düğme ve sekme adları taşındı. Mevcut ekranların çoğu hâlâ doğrudan Türkçe — kademeli taşıma gerekir; ikinci dil henüz yok.
Sınırlar: cihazda denenmedi; büyük hesapta paylaşım metni uzun olabilir; mesajlar/bildirimler dışa aktarmaya dahil değil.

## Toplu tur: ses kaldırma, yeniden konumlama, içgörüler, performans (m67–m70)
- **m67 ses kaldırma:** chapter_audio, audio_progress, audiobooks() kaldırıldı (üretimde 0 satır; istemci ses kodu silindi; testten ses bölümü çıkarıldı). 'chapter-audio' kovası boş duruyor — Supabase SQL ile depolama kaydı silinemiyor, panelden silinebilir. Geri alma: docs/GERI_ALMA.md.
- **m68 + istemci:** yer imi artık paragrafın ilk metnini saklar (bookmarks.quote). Bölüm düzenlenince vurgu/yer imi, kayıtlı alıntı başka yerde bulunuyorsa (ve eski konumdaki metin uyuşmuyorsa) yeni konuma taşınır (`planMoves`, 3 birim testi); bulunamazsa dokunulmaz. Eski yer imlerinde quote yok → taşınamaz.
- **Satır içi yorum:** yorumlu metnin altı noktalı çizgiyle işaretlenir (markup testi).
- **m69 yazar içgörüleri:** `author_chapter_insights`, `author_top_passages` (yalnızca kitabın yazarı; test 99ze), performans ekranında bölüm başına yorum/satır içi yorum, "bırakan okur (14+ gün)" ve en çok tepki alan cümleler.
- **Moderasyon:** açık bildirimler en çok bildirilenden başlayarak sıralanır, "ÖNCELİKLİ" etiketi, açık sayısı.
- **Öneri satırı:** "Sana Özel" altında kural tabanlı gerekçe (yapay zekâ iddiası yok). Mevcut: devam et, yarım bıraktıkların, takip ettiklerin, yeni yazarlar.
- **Metin katmanı:** sekme adları t() ile; ikinci dil yok.
- **m70 performans:** 20k kitap/30k gönderi/3k profil ile ölçüm: popüler/yeni kitap sorguları <1 ms (indeksli), search_books ≈240 ms, community_feed 1.67 sn → ≈170 ms (tümü) / ≈600 ms (takip filtresi). Akış sıralaması en yeni 1000 aday gönderiyle sınırlandı (büyük hesaplarda 2 günden eski, takip artırımlı bir gönderi çok yoğun akışta sıralamaya girmeyebilir). Ölçüm yerel Postgres'te, gerçek ağ/cihaz değil.
Sınırlar: cihazda denenmedi; search_books ve takip filtreli akış daha da iyileştirilebilir.

## Sekme sadeleştirme
Topluluk: 8 yan yana sekme → 4 ana bölüm (Akış, Keşif, Sohbet, Kulüpler); Sohbet altında Mesajlar/Gruplar/Odalar/Arkadaşlar, Kulüpler altında Kulüpler/Yarışmalar ikinci satırda. Eski `?section=` bağlantıları çalışmaya devam eder. Yaz: 19 araç kutusu varsayılan olarak kapalı ("Yazar araçları" aç/kapa) ve 4 başlık altında gruplu (Planlama, Yayın ve okurlar, Takip, Araçlar); kitaplar daha yukarıda görünür. Web'de örnek verilerle görsel kontrol yapıldı; cihazda denenmedi. Sınır: Mesajlar bölümünün kendi iç sekmeleri (Mesajlarım/İstekler/Arşiv/Ayarlar) hâlâ üçüncü satır olarak duruyor.

## Topluluk: Keşif, Odalar ve Kulüpler kaldırıldı (arayüz)
Topluluk sekmesi: Akış, Sohbet (Mesajlar/Gruplar/Arkadaşlar), Yarışmalar. Keşif, Odalar ve Kulüpler sekmelerden çıkarıldı; ekranlar, tablolar ve bildirim bağlantıları duruyor (veri silinmedi). Eski `?section=explore|rooms|clubs` bağlantıları Akış/Gruplar'a düşer. Cihazda denenmedi.

## Tasarım kimliği: Kahve & Karamel
Lacivert-mavi sistem bırakıldı. Tek kaynak `src/lib/palette.ts` (açık/koyu jetonlar istenen değerlerle); markalama sabitleri (BRAND: espresso/coffee/mocha/caramel/cream), okuyucu temaları (açık #F5EBDD, sepya #EBDCC3, koyu #211914; vurgu karamel), hikâye zeminleri, alıntı kartı şablon adları (Kahve, Krem, Espresso, Karamel), yer tutucu kitap kapakları, simge/rozet renkleri, app.json arka planları güncellendi. Hikâye/şablon anahtarları (plum, night, orman…) veritabanıyla uyum için korundu. Kontrast testleri (WCAG AA) açık/koyu 34 çift geçti.
Verilen değerden tek sapma: açık temada ikincil metin #78685C yerine #70615A (açık sekme/etiket zemini #EDE0D0 üzerinde AA 4.5 için çok az koyulaştırıldı).
Sınırlar: uygulama simgesi ve açılış görseli (PNG) hâlâ eski renkte — native build gerektirir; ekranlar web'de örnek verilerle (açık/koyu) kontrol edildi, tüm ekranlar tek tek ve cihazda gözle taranmadı; yeşil/kırmızı durum renkleri sıcak tonlara çekildi.

## Kahve & Karamel: kalanlar
- Uygulama simgesi, adaptive icon, favicon ve açılış görseli kahve/krem/karamel renkleriyle yeniden üretildi (assets/*.png). Bunlar yalnızca yeni bir yerel/EAS derlemesiyle cihaza yansır (OTA'da değişmez).
- Bahçe ekranı ve PDF dışa aktarmadaki mor-gri metin renkleri sıcak kahveye çevrildi; silme düğmeleri palet danger rengine bağlandı.
- Ekran taraması: 83 rota açık ve koyu temada örnek verilerle açıldı, piksel renk analiziyle mavi/mor baskınlığı arandı: uygulamaya ait mavi yok (tek istisna: örnek gönderi görselinin kendi mor zemini, yapay test verisi; hikâye oluşturucudaki serbest metin renk seçenekleri bilerek çok renkli).
Sınır: gözle tek tek tarama yerine otomatik piksel analizi + birkaç ekran incelemesi; cihazda denenmedi.

## Yeniden adlandırma: Yaprak → Sayfiye
- Görünen ad, paylaşım metinleri, yasal metinler, logo yazısı, açılış ekranı, kapak yer tutucusu ve i18n `app.name` "Sayfiye" oldu.
- Derin bağlantı şeması `sayfiye://` (eski `yaprak://` de geçerli tutuldu); bundle id/paket `app.sayfiye.reader`.
- Bilerek değişmeyenler: EAS slug/projectId, AsyncStorage anahtarları (`yaprak.*`), yerel test veritabanı adı.
- Doğrulama: tsc temiz, birim testleri geçti. Simge ve ad için yeni native build gerekir.

## Kitap açıklaması sınırı
- Kitap açıklaması üst sınırı 4000 → 5000 karakter (m71, istemci maxLength ile uyumlu). Yerel test paketi geçti.

## Yaz sekmesi ve bölümler ekranı düzeni
- Yaz sekmesi tek kaydırılan listeye çevrildi (sabit yükseklikli iç kaydırma ve üst üste binme giderildi), araç başlıkları 2 satıra kadar açılır.
- Kitap kartına "Düzenle" ve "Oku" düğmeleri; bölümler ekranına "Oku" düğmesi eklendi.
- Bölümler ekranındaki 16 düğme "Kitap araçları" altında Yazım / Yayın ve okurlar / Diğer gruplarına toplandı (varsayılan kapalı).
- Doğrulama: tsc temiz, birim testleri ve web dışa aktarımı geçti; gerçek telefonda denenmedi.

## Okuyucu zenginleştirme
- Sayfa modunda 3B sayfa çevirme animasyonu (kaydırmaya bağlı eğim, solma, ölçek; "hareketi azalt" açıksa kapalı), ekran kenarına dokunarak sayfa çevirme.
- Üst çubukta bölüm adı ve "Bölüm x/y"; bölüm listesi penceresi (atlama); tema seçimi renkli örnek kutularla; Kaydır / Sayfa çevir ayrı düğmeler; yeni kullanıcılar için varsayılan mod sayfa.
- Doğrulama: tsc, birim testleri, web dışa aktarım; gerçek telefonda animasyon denenmedi.

## Okuyucu: parmakla sayfa/bölüm değiştirme
- Sayfa modunda Önceki/Sonraki düğmeleri kaldırıldı; son sayfada sola, ilk sayfada sağa fazladan kaydırınca sonraki/önceki bölüme geçilir. Kayıtlı "kaydır" tercihi bir kez sayfa moduna çevrilir (kullanıcı sonra tekrar değiştirebilir). Kaydır modunda düğmeler kaldı. Seçimli hikâyelerde düğmeler korunur.

## İşletmeci bilgileri
- Kullanım koşulları, gizlilik politikası (veri sorumlusu bölümü) ve KVKK iletişim adresi dolduruldu. Metinler hâlâ avukat incelemesi gerektiren taslaktır.
