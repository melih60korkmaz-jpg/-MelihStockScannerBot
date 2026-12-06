# PDF→EPUB motoru: mimari bulguları, güven kademeleri, kalite ölçütleri

## 1. Mimari denetimi (bulgular)
- **Kitaplıklar:** pdf.js (yamalı, `docs/pdf2epub/lib/`) metin+font+koordinat çıkarır; tesseract.js 5.1.1 (tur best_int, core-lstm / core-simd) cihaz içi OCR; `trdict.mjs` Türkçe sözlük (var/yok + sıklık sırası); EPUB paketleme motorun kendisinde (EPUB 3, UTF-8).
- **Tek çıkarıcı:** üretimde yalnız pdf.js çalışır. Karşılaştırma için test tarafında pdftotext/mutool/pdfminer (`capraz_denetim.py`) kullanılır; uygulamada ikinci motor yoktur (telefonda yok).
- **Onarım sırası (tek yönlü, çakışma yok):** repairOff → fixBookTitle → mergeSplits → dictMerge → dictFix → fixMidCaps → fixDigitInWord → imageVerify (isteğe bağlı) → fixConfusableClass. Sıra, önceki sürümlerde görülen "çift düzeltme"/"yanlış sözlük kararı" hatalarını önlemek için sabitlendi (fixConfusableClass'ın imageVerify'dan sonraya alınması gibi).
- **Çift/çakışan işlevler:** fixMidCaps ve fixConfusableClass benzer sınıfları (i/l/ı, 0/O) ele alır; ayrımı: fixMidCaps *büyük/küçük harf desenini*, fixConfusableClass *yalnız sözlükte kanıtlı* karışmayı düzeltir. Çakışma anında önce görüntü kanıtı, sonra sözlük sırası kullanılır.
- **OCR koşulları:** (a) sayfada metin katmanı yoksa taranmış sayfa OCR'ı (UI ayarı); (b) görüntü doğrulama yalnız sözlükte olmayan şüpheli kelimesi olan sayfalarda, önbellekli sayfa önce, en çok 1 dk bütçeyle. Gereksiz OCR yok; sonuçlar `ocrCache` içinde dosya adı+boyut anahtarıyla saklanır.
- **Normalizasyon:** NFC; ligatürler (ﬁ ﬂ vb.) açılır; birleşik aksan (NFD) ve PUA/ToUnicode şüpheli fontlar `fontReport` ile raporlanır.
- **Sözlük kullanımı:** tek karar verici değil. Özel isim/büyük harf/şiir/diyalog korunur; sözlükte olmayan kelime yalnız (1) sayfa görüntüsü okumasıyla uyuşuyorsa veya (2) tek bir karışma sınıfıyla ve sıklık kanıtıyla düzeltilir; aksi halde yalnız *şüpheli* olarak raporlanır.
- **Rapor üretimi:** `pageQuality` (sayfa başı sayaçlar), `fontReport`, `srcCompare` (kaynak PDF metni ↔ EPUB metni, lev yakın eşleşme), düzeltme günlüğü (sayfa/eski/yeni/neden/kaynak/güven/eylem). Arayüzde tanı kutusu `.dgt`.
- **Test kapsamı:** `pdf2epub/tests/run.sh` (tam), `hizli.sh` (hızlı): sentetik Türkçe karakter/ligatür/ToUnicode PDF'leri, OCR hata sınıfları, yapı (liste, sütun, tablo, şiir), UI (görüntü doğrulama, tarama, atla), EPUBCheck, performans/bellek.

## 2. Güven kademeleri
| Kademe | Koşul | Eylem |
|---|---|---|
| A (yüksek) | Sayfa görüntüsü OCR'ı + sözlük + tek sınıf karışma uyuşur; veya kanıtlı font eşleme | Otomatik düzelt, günlüğe yaz |
| B (orta) | Yalnız bir kaynak güçlü, diğeri belirsiz | Düzeltme *yok*, "şüpheli" olarak raporla |
| C (düşük) | Kaynaklar çelişir / özel isim / şiir / diyalog | Dokunma, yalnız raporla |
Her düzeltme geri alınabilir: günlükte eski metin saklanır; kapalı yol (görüntü doğrulama kapalı) metni değiştirmez.

## 3. Sayfa kalite sınıfları ve rapor etiketleri
Etiketler: YÜKSEK KALİTE / KONTROL GEREKLİ / DÜŞÜK KALİTE (≈ TEMİZ / KONTROL GEREKİYOR / SORUNLU). Ölçütler: sözlük dışı kelime oranı, şüpheli font sayısı, doğrulanamayan kelime sayısı, kaynak↔EPUB kayıp/fazlalık, görüntü doğrulama oranı. **Kontrol edilemeyenler** (italik/ClearScan sayfalar, tablo/şema resimleri, ses/okunuş) raporda açıkça belirtilir; kontrol edilmeyen dosya "temiz" etiketlenmez.

## 4. OCR ön işleme (deskew / kontrast) değerlendirmesi
Sayfa 1000 px'e render edilir, tesseract kendi ikili-leştirmesini (Otsu) uygular. Ek deskew/kontrast sentetik ve gerçek kitapta ölçülmedi; kazanç kanıtlanmadığı ve telefon süresini artıracağı için **eklenmedi**. Eğik/düşük çözünürlüklü taramalarda sonuç düşebilir; bu durumda sayfa resim olarak korunur.

## 5. Apple Books elle test listesi (cihazda doğrulanmadı)
1. EPUB'u Dosyalar → Books ile aç; kapak, içindekiler, sayfa geçişi.
2. Yazı tipi/boyut/tema değiştir: metin biçimi bozulmamalı.
3. Türkçe harfler: ç ğ ı İ ö ş ü büyük/küçük her sayfada.
4. Şiir/liste/tablo-resim sayfalarında satır ve sıra.
5. Görsel sayfalar, ters/dönük resim, kalın/italik.
Bu maddeler gerçek iPhone'da denenmeden "uyumlu" denmez; satır sayıları sabitlenmez, kullanıcının yazı tipi ayarları engellenmez.

## 6. Bilinen sınırlar
~2300–2800 doğrulanamayan kelime (italik/ClearScan), başlıklarda OCR hataları, birkaç yanlış otomatik düzeltme (oldui→oldul), tablo resim olarak kalır, cihaz içi OCR hızı iPhone'da ölçülmedi.
