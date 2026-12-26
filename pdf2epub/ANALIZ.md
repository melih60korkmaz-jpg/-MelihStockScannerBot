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

## 7. Ikinci tur (bellek, baslik, rapor) — olculen sonuclar
- **Bellek:** `cropRegion` canvas'i serbest birakmiyordu (yerel bellek). Duzeltme sonrasi gercek kitapta tepe bellek 2548 → ~970 MB (Node), cikti birebir ayni. `pdf.cleanup()` denendi: ek ~%12 kazanc, ama sure +%25; reddedildi.
- **Baslik:** govde cumlesi olan sahte basliklar (kucuk harfle baslayip noktalama iceren, >=5 kelimelik nokta ile biten) paragraf yapildi (85 → 70 baslik, metin silinmedi). Buyuk harfli basliklarda sozlukte olmayan kelime, karisan harf sinifiyla (I/İ/ı/l/1, Ğ/Ö/O/C/Q/G/9, Ş/S/$/5) sozlukte TEK kelimeye donuyorsa duzeltilir (gercek kitapta 23 duzeltme); aksi halde yalniz "supheli baslik" olarak raporlanir (32).
- **Rapor:** OZET bolumu (sayfa, cikarilan, bos sayfa, baslik, gorsel, supheli kelime, sure, bellek, kirpma/canvas) ve kelime eslesme orani tanimi.
- **Tablolar:** gercek kitaptaki 6 cizimli kutu (puan yorumlama tablolari) metin katmani olmayan vektor cizimdir; HTML tabloya cevrilemez, goruntu olarak kalir (karar kanitli).
- **Eslesme orani (goruntu dogrulama KAPALI, ayni olcu):** eski %87.83 → yeni %87.86. (%92.13, goruntu dogrulama ACIK ve sayfa goruntusunden duzeltmeden sonraki olcumdu.)

## 8. Kelime SINIRI olcumu (birlesme / ayrilma ayri) — taban cizgisi: yayinlanan surum c4343ff
Arac: `tests/bosluk_olcum.py` (harf duzeyinde hizalama; eslesen harflerin arasindaki kelime sinirlari karsilastirilir). Referans: pdftotext (ayni metin katmaninin bagimsiz motoru), bagimsiz OCR (tesseract) ya da bilinen dogru metin (sentetik). Referansin kendi hatasi olcume yansir: ClearScan (Young) icin pdftotext GUVENILMEZ (katmanin kendi bolunmeleri), OCR referansi daha uygun; Greene (ABBYY) icin ikisi de ayni buyuklugu veriyor (birlesme ~24-25 / 10 bin kelime). Greene OCR referansi yalniz her 5. sayfa.
Sentetik varyantlarda bosluk <= 0.15 em olunca (gercek bosluk glifi VAR olsa bile) butun satirlar yapisir; >= 0.20 em dogru. Harf aralikli baslik (K I T A B) parcalaniyor.

| olcum | ref kelime | birlesme (10 bin kelimede) | ayrilma (10 bin kelimede) | ref_only | epub_only |
|---|---|---|---|---|---|
| sentetik:genis_harf_aralik | 354 | 0 (0.0) | 0 (0.0) | 1 | 2 |
| sentetik:glif_0.09 | 354 | 207 (5847.5) | 6 (169.5) | 0 | 1 |
| sentetik:glif_0.12 | 354 | 207 (5847.5) | 6 (169.5) | 0 | 1 |
| sentetik:glif_0.15 | 354 | 207 (5847.5) | 6 (169.5) | 0 | 1 |
| sentetik:glif_0.2 | 354 | 0 (0.0) | 0 (0.0) | 1 | 2 |
| sentetik:glif_0.3 | 354 | 0 (0.0) | 0 (0.0) | 1 | 2 |
| sentetik:harf_aralikli_baslik | 358 | 0 (0.0) | 24 (670.4) | 1 | 29 |
| sentetik:konum_0.15 | 354 | 207 (5847.5) | 6 (169.5) | 0 | 1 |
| sentetik:konum_0.2 | 354 | 0 (0.0) | 0 (0.0) | 1 | 2 |
| sentetik:konum_0.3 | 354 | 0 (0.0) | 0 (0.0) | 1 | 2 |
| sentetik:sik_harf_aralik | 354 | 0 (0.0) | 0 (0.0) | 1 | 2 |
| greene:ocr | 37903 | 90 (23.7) | 26 (6.9) | 4361 | 5052 |
| greene:pdftotext | 186944 | 474 (25.4) | 76 (4.1) | 2871 | 1130 |
| young:ocr | 95350 | 338 (35.4) | 379 (39.7) | 9580 | 969 |
| young:pdftotext | 103793 | 2243 (216.1) | 195 (18.8) | 14929 | 629 |

Sonuclar `tests/sonuclar/bosluk_*.json`; karsilastirma: `tests/bosluk_karsilastir.py ESKI.json YENI.json`; calistirma: `tests/bosluk_degerlendir.sh ETIKET [GIT_REF] [gercek_kitaplar.json]`.

## 9. Yeni bosluk algoritmasi (kontrollu; VARSAYILAN HALA ESKI, yayinlanmadi)
- Mod: `spaceMode` = eski (varsayilan; yeni kod yolu hic calismaz) | yeni | otomatik. Tek adimda geri donus: `SPACE_MODE_VARSAYILAN = 'eski'` (reflow.mjs); UI yeni modu secmez.
- **GUNCEL (kullanici onayi): varsayilan mod 'otomatik'.** Geri donus tek adim: reflow.mjs'te SPACE_MODE_VARSAYILAN = 'eski'. Yayinlanmadi.
- Aday yalniz belgede GERCEK ayri bosluk ogeleri (>=100) varsa olusur; yoksa mevcut davranis aynen. Sinirlar: esik 0.10 em .. mevcut esik; gercek bosluk p5 < 0.10 ya da hesaplanan esik < 0.10 ise aday REDDEDILIR (kirpilmaz).
- Kalibrasyon/kiyas sayfalari: ~30, kitabin basi/ortasi/sonu (10+10+10), her bolumde metin yogunluguna gore seyrek..yogun esit dagilimli.
- Otomatik kabul (ayni sayfalarda eski-yeni): harf dizisi AYNI (gercek kayip 0), bilinmeyen kelime azalir, suphelenilen yanlis ayrilma artisi <= kazancin yarisi, suphelenilen yanlis birlesme artmaz, sozluk orani dusmez. Sozluk orani tek olcut degildir.
- Sonuc (e719e81 uzerine): Greene birlesme 474>39 (pdftotext) / 90>18 (OCR), ayrilma 76>70 / 26>27, motor kaybi 0 harf. Young: aday sinir disi (gercek bosluk p5=0.06) -> eski, degismedi. Sentetik 0.09-0.15 yapisik varyantlar: gercek bosluk ogesi olmadigi icin eski davranis (207 birlesme) KORUNDU, duzeltilmedi. Harf aralikli baslik: ayri is.
- Gecerlilik siniri: yalniz Young, Greene, sentetik PDF'ler; eski font/tablo/siir/taranmis PDF'ler denenmedi. Rapor: `tests/bosluk_rapor.py`.

## 10. Eski-yeni metin karsilastirmasi (Greene, otomatik mod) — `tests/bosluk_fark.py`
- 358 degisen kelime-siniri blogu: 353 'eski yapisik -> yeni ayrildi', 2 'eski ayrik -> yeni birlesti', 2 sinir kaymasi, 1 harf farki.
- Referansa (pdftotext) gore dogru taraf: yeni 286+1+2, ikisi de ayni 3 (referansta iki yazim da gecer), referansta bulunamayan 65; ESKI dogru olan 0 — ama yeni YANLIS/kotu olan: 'Holly wood' (s.363), 'View ofFinancial' (s.703), 1 harf-kaybi 'Adler -> Ad er' (s.700, kaynak katmanda 'Ad 1er' yaziyor; eski onarim 'Adler' yapiyordu, yeni ayri bosluk ogesini koruyunca onarim devreye girmedi).
- Harf sayisi: eski 1.234.571, yeni 1.234.570 (-1 = Adler'deki 'l'); referansa gore eksik harf eski=yeni=103.641 (ust bilgi/sayfa no vb. bilerek dislanir; fark yok).
- Sozluk orani: degisen bloklarda bilinmeyen kelime 270 blokta azaldi, 5 blokta artti (amor fati, TheAnatomyof Human, ozguvensizlik lerine->birlesti(iyi) ...). Artis, birlesik kelimenin ayrilmasindan gelir: yapisik tek 'bilinmeyen' parca, iki 'bilinen' kelime olur.
- Sozluk 'yapisik supheli' tahmini cok gurultulu (Greene 9590, Young 4432: sozlukte olmayan gecerli cekimli kelimeler) — bu yuzden kapi yalniz EPUB'taki degisen bloklara ve ayni sayfalardaki kiyasa dayanir; tek basina sozluk orani karar vermez.

## 11. Uc hatanin kok nedeni ve duzeltme (yeni bosluk modu)
- **Adler** (s.700): kaynak metin katmaninda "Ad 1er," (harf yerine rakam, arada ayri bosluk ogesi; geometrik aralik 0.094 em). Eski: bosluk ogesi yok sayilir, aralik kucuk -> "Ad1er" yapisir -> fixDigitInWord sozlukte tek aday ile "Adler" yapar. Yeni: "Ad" ve "1er" ayri kaldigi icin onarim deseni (harf+rakam+harf) eslesmedi.
- **Hollywood** (s.363): kaynakta "Holly" + "wood'da" arasinda ayri bosluk ogesi VAR ama geometrik aralik 0.047 em (basili kitapta kelime butun). Eski aralik esigi ile yapistirdi, yeni acik bosluk ogesine kosulsuz uydu.
- **View ofFinancial** (s.703): kaynak katmanin kendi hatasi ("ofFinan-" tek ogede yapisik); yeni kaynağa sadik, eski onarim baska yerde bolmustu. Hata sayilmaz, kaynak kusuru.
- **Duzeltme (tek, ilkeli kural):** acik bosluk ogesi yalniz geometrik aralik >= 0.10 em ise (SP_MIN, aday alt siniri ile ayni sabit) bosluk sayilir. Greene'de 23.349 acik bosluktan yalniz 2'si bu esigin altindaydi (p1=0.18 em): tam olarak Holly|wood ve Ad|1er. Bu iki sayfa eskiyle ayni davranir; "Adler" onarimi eskisi gibi calisir.
- **Tum kitap harf kontrolu:** yeni mod secilince her sayfa hem eski hem yeni ayarla (ayni oge listesiyle, ucuz) uretilip HARF DIZISI karsilastirilir; farkli ise o sayfa eski ayarla uretilir ve rapora yazilir (`spacing.kontrol`). Kaynakta olmayan harf uretmez; kayip/yanlis degisikligi yakalar.
- **Denenip reddedilen:** sayfa duzeyinde "suphelenilen ayrilma/birlesme artarsa geri don" kurali: tek sayfada kucuk tamsayilar, sozluk eksikligi yuzunden gurultulu; Greene'de 12-29 sayfayi gereksiz geri cevirip birlesmeyi 39 -> 67-99'a cikardi ve ayrilmayi 70 -> 72 yaptı. Sayfa duzeyinde karar YALNIZ harf dizisine dayanir; supheler sadece rapor.
- **Kabul testi:** `tests/bosluk_kabul.py PDF --ad AD [--ocr KLASOR] [--pdfref]` (harf dizisi korunur, ayrilma/birlesme artmaz, gercek harf kaybi 0; aksi RET, cikis kodu 1). Greene: KABUL (birlesme 474->46 / 90->19, ayrilma 76->70 / 26->26, harf 1.234.571 = 1.234.571). Young: aday sinir disi, eski ile birebir ayni, KABUL.

## 12. Apple Books 9. sayfa hatasi ("Hayatı Ymidm Kqfldin", "şernaları", "damşan") — kok neden ve duzeltme
- **Kesin kok neden: KAYNAK PDF'in gizli metin katmani** (ClearScan/OCR). Sayfa goruntusu dogru ("Hayatı Yeniden Keşfedin", "danışan", "şemaları"); ayni katman pdftotext'te ve pdf.js'te de ayni (pdf.js Unicode: 59 6d 69 64 6d = "Ymidm", duz ASCII; eslesme/normalizasyon hatasi YOK). EPUB XHTML'i bu katmani birebir yansitiyor. Asama: PDF'in kendi OCR'i; bizim cikarma/eslestirme/Unicode/EPUB uretimi degil.
- Olcek (bagimsiz sayfa-goruntusu OCR'ina gore): 87.400 kelimede 4.456 birebir farkli kelime, 429 sayfa; tekrar eden sistematik karisimlar: rn/m (şernaları, değişrnek), m/nı-ş (damşan), s/g (sibi), bmim->benim, ...lan->ları (insanlan), i/l (aniayacak), Q/ğ.
- Eski algoritma bunu duzeltemezdi: gorsel kanit yok. Ozellik "Sayfa görüntüsüyle doğrula" VARSAYILAN KAPALI ve 1 dk sinirli; ayrica yalniz tek-kelimeli, capa+sozluk kurallari vardi ("Ymidm Kqfldin" ardisik iki bozuk kelime = coz‌ulemedi).
- **Duzeltme (kok neden: gorsel kanitin kullanimi):** `alignedPartners`: sayfa goruntusu okumasi ile bloktaki PDF kelimeleri sira korunarak hizalanir (yari-genel duzenleme uzakligi). PDF kelimesi sozlukte/gorselde yoksa, hizadaki karsiligi SOZLUKTE taninan kelimeyse, harf olarak benzerse (ilk harf ya da son 2 harf ayni, fark <=%60) ve yaninda birebir esleme varsa degistirilir. Harf KAYBI yok (karsilik en cok 1 harf kisa; yapisik kelime hizalanmaz — ilk denemede 'zayıfyönlerinizden'->'yönlerinizden' gibi kayiplar goruldu ve engellendi). 3 harfli kelimeler yalniz iki yandan capaliysa (bmi->beni). Kitap adi benzerlik esigi biraz gevsetildi.
- Sonuc (Young, tum sayfalar OCR'li SIMULASYON; masaustu tesseract ile, telefondaki OCR farkli olabilir): OCR'dan farkli kelime 4.456 -> 1.850; sayfa 15: 11 fark -> 3 (kalanlar: 'ögeler' ogrenme yazimi, 'adağını/odağını' ve 'kararlaşnrdıkları' sozluk disi). Yeni hizali duzeltme sayisi 391 (93 uc harfli). Harf kaybi eden duzeltme: 0.
- **Sinir:** Hizali duzeltmelerin dogrulugu OCR'in dogruluguna da bagli; dogrulama sayfa 15 ve ornek listeleriyle elle yapildi, tum 391 duzeltme tek tek gorsel dogrulanmadi. Telefonda tum kitabin OCR suresi/bellegi OLCULMEDI.
- **Iki yana yaslama:** Apple Books Turkce icin tireleme yapmiyor; yaslanmis satirlarda kelime araligi asiri aciliyordu. `IKI_YANA_YASLA = false`: metin sola yasli (okuyucunun ayari gecerli). Apple Books'ta dogrulanmadi.

## 13. OCR ön işleme ölçümü (Young, masaüstü, tesseract CLI `tur`)
Yöntem: 12 sayfa (20,60,…,420), 1000 px genişlikte render (telefondaki boyut). Her ön işleme, aynı sayfanın 300 dpi OCR çıktısıyla karakter düzeyinde karşılaştırıldı (1 − benzerlik). Not: referans da bir OCR'dır; ölçüt "doğruluk" değil, yüksek çözünürlükle tutarlılıktır. Elle doğrulanmış metin yoktur.

| Yöntem | Ort. fark |
|---|---|
| ham | 0.0023 |
| normalize / auto-level / contrast-stretch | 0.0023 |
| eşik %55 | 0.0024 (kötüleşme yok ama kazanç da yok) |
| unsharp | 0.0024 |
| 2× büyütme + unsharp | 0.0017 |

Sonuç: kontrast/eşikleme/keskinleştirme ölçülebilir fayda sağlamadı, koda EKLENMEDİ. 2× büyütme küçük bir iyileşme (0.0006) gösterdi ama piksel sayısını 4 katlar (telefonda yavaşlık/bellek riski, ölçülmedi); eklenmedi. Telefondaki tesseract.js (WASM) ile ölçülmedi, yalnızca masaüstü CLI ile.

## 14. Referans metin metrikleri (tests/referans_metrik.py)
Ölçer: karakter hata oranı (CER), kelime hata oranı (WER), yanlış birleştirme, yanlış ayırma, eksik/fazla harf. Kullanım: `referans_metrik.py EPUB_KLASORU REF_KLASORU` (REF: sayfa başına `p-NNN.txt`).
Sınırlar (dürüst rapor):
- Elle doğrulanmış referans yok; referans 300 dpi OCR'dır. Sonuç "OCR ile tutarlılık"tır, doğruluk değildir.
- Sayfa işaretleri blok başına konur, bloklar sayfalar arası sürebilir: EPUB tarafı pg-1..pg+1 penceresiyle alınır, ≥8 kelimelik farklar (sayfa sınırı, üst/alt bilgi) harf hatası sayılmaz (`uzun_fark_yoksayildi`).
- Örneklem küçük: Young 12 sayfa, Greene 8 sayfa; OCR doğrulaması KAPALI.

| Kitap | CER | WER | yanlış birleştirme | yanlış ayırma | eksik harf | fazla harf |
|---|---|---|---|---|---|---|
| Young (bozuk metin katmanı) | 0.0210 | 0.0799 | 6 | 2 | 66 | 14 |
| Greene (temiz) | 0.0062 | 0.0086 | 0 | 2 | 1 | 86 |

Sayfa kararları (OCR kapalı): Young 455 sayfa → güvenilir 204, şüpheli 191, OCR gerekli 59, manuel 1. Greene 705 sayfa → güvenilir 600, şüpheli 102, OCR gerekli 3 (2'si gerçekten metin katmanı olmayan resim sayfası, 1'i kelime-içi büyük harf oranı: muhtemelen kaynakça/dizin sayfası, doğrulanmadı).

DÜZELTME (ölçüm hatası): bu bölümün ilk sürümünde (ve önceki raporda) Young'da "209 boş sayfa, OCR gerekli 11" gibi sayılar vardı. Sebep kod değil ölçüm ortamıydı: `NODE_PATH` yanlış klasöre (pdf2epub/node_modules) verilmişti; `@napi-rs/canvas` bulunamayınca ~200 sayfa işlenemedi. Doğru ortam `NODE_PATH=pdf2epub/tests/node_modules`. Bu hatadan şu iyileştirmeler çıktı: (1) sayfa kelime/işaret istatistikleri artık blok başlangıcına değil sayfanın kendi PDF satırlarına bağlı; (2) işlenemeyen (başarısız) sayfa artık "güvenilir" değil "manuel kontrol" sayılır ve kontrol listesine girer.

## 15. Ayrıntılı denetim (sentetik altın set + gerçek kitaplar)
Yöntem: Metni bilinen sentetik PDF'ler (`tests/sentetik_uret.py`, `sentetik_set.sh`) üretildi, dönüştürüldü, EPUB harf dizisi altın metinle karşılaştırıldı. EPUBCheck tüm çıktılarda hatasız. Gerçek kitaplar: Young (455 s.), Greene (705 s.).

| Senaryo | Sonuç (harf dizisi) |
|---|---|
| Türkçe harfler (İ/ı/Ş/Ğ…, büyük/küçük) | eksik harf 0 |
| İki sütun | eksik 0, sıra doğru |
| Dipnot + üst bilgi + sayfa no | eksik 0 (üst bilgi/sayfa no bilerek atılır) |
| Satır sonu tire ("üni-/versite") | birleştirildi, eksik 0 |
| Şiir | satır ve dörtlük sınırları korunur, girinti kaybolur |
| /Rotate=90 sayfa (içerik yan, görüntü dik) | doğru okunur |
| Şifreli PDF | uygulama "Şifreli PDF'ler desteklenmiyor" der (masaüstü betiği hata verir; uygulama mesajı ayrı) |
| Tarama (yalnız resim) | resim sayfa + "OCR gerekli"; metin yalnız cihazdaki OCR ile gelir (masaüstünde ölçülmedi) |

Bulunan eksikler (dürüst liste):
1. **Tablo**: hücreler düz paragrafa dönüşür; sütun sınırı kaybolur ("Ağrı 510.626 Doğu Anadolu"). Harf kaybı yok ama anlam/hizalama kaybı.
2. **Harf aralıklı başlık** ("K İ T A P") olduğu gibi kalır (bilinçli ertelendi).
3. **Metinsiz/boş PDF**: uyarı yoktu, "YÜKSEK KALİTE" görünebiliyordu → düzeltildi (toplam <20 kelime ise "DÜŞÜK KALİTE" + açıklama).
4. **Boş sayfa**, 5 durumlu kararda "güvenilir" sayılır (gerçek ayraç sayfaları çoğunlukla meşru); kitap geneli uyarısı yukarıdaki kural.
5. **Şiir girintisi** kaybolur.
6. Ölçülmeyenler: iPhone'da OCR hızı/belleği, Apple Books görünümü, >1000 sayfalık PDF, gerçek eski font/tablo/şiir/tarama PDF'leri (dosya yok).
Not: sentetik set gerçek kitapların yerini tutmaz; yalnız bilinen davranışları regresyondan korur. `run.sh` artık bu seti de koşar.

## 16. Cal Newport "Pür Dikkat" (225 s., Minion/Times/Calibri, PDF'te gömülü OCR katmanı)
Ölçüm (tüm sayfalar, 1000 px tesseract referansı; OCR referansı olduğu için "tutarlılık" gösterir, doğruluk değil): CER 0,0032, WER 0,0253, yanlış birleştirme 63, yanlış ayırma 167. 225 sayfa: 183 güvenilir, 36 şüpheli, 6 OCR gerekli, 0 işlenemeyen. EPUBCheck hatasız. 13 sn, tepe bellek 403 MB.
Bulunanlar:
1. **İçindekiler bozuktu (düzeltildi):** PDF'in kendi içindekiler kaydı yalnızca "Boş Sayfa" idi; nav tek satır oldu. Anlamsız kayıt (hepsi aynı/boş-sayfa benzeri başlık) artık yok sayılıyor, sezilen başlıklardan üretiliyor; üst 2 seviye <4 kayıt verirse seviye 4'e kadar genişliyor, 3 harften kısa başlıklar alınmıyor. Sonuç: 1 → 8 girdi. "Kural #1…" gibi düz paragraf olan bölüm başlıkları hâlâ içindekilerde yok.
2. **Kaynak OCR katmanı hataları (düzeltilmedi, tahmin yok):** "Ailen" (Allen) ×5, "lsaacson" (Isaacson) ×5, "Cari" (Carl), "Bili" (Bill), "ournal" (Journal). PDF'in kendi metninde böyle; yalnız cihazdaki görüntü doğrulaması yakalayabilir.
3. "fi" (s.222) PDF katmanında bağımsız kalın satır; olduğu gibi aktarıldı, içindekilere alınmıyor.
4. (DÜZELTİLDİ, §21) Şapka farkı: PDF katmanı "imkan", "mekan", "hala" yazıyor (şapkasız; 33/14/9 kez, şapkalı 0), referans OCR sayfada "imkân", "mekân", "hâlâ" okuyor. Yani şapkayı düşüren PDF'in kendi metin katmanı; EPUB PDF'e sadık ama basılı sayfadan farklı.
5. Notlar bölümünde URL'lerde PDF katmanı harfleri boşluklu ("fa stco m pa ny") ve bazı boşluklar otomatik modla kapandı, bazıları kaldı ("fastcom pany.com").

## 17. Van der Kolk "Beden Kayıt Tutar" (465 s.) ve Navarro "Beden Dili" (294 s.)
**Kolk:** tamamı tarama (JBIG2, 144 dpi, metin katmanı yok): 465/465 sayfa resim. Dönüştürme 97-113 sn, tepe bellek ~850 MB (iPhone için risk, ölçülmedi). Bulunan: tarama sayfaları kaynaktan (983 px) büyük (1475 px) çiziliyordu → EPUB 306 MB. Düzeltildi: tarama sayfası kaynak çözünürlüğün %5 üstünden fazla büyütülmüyor → 198 MB. Hâlâ büyük; asıl çözüm cihazda OCR ile metne çevirmek (masaüstünde ölçülemez). Tesseract'ın bu taramada sayfa başına ~2 sn ile temiz Türkçe okuduğu 2 sayfada görüldü (örneklem küçük).
**Navarro (ABBYY FineReader 11 katmanı):** 294 s.: 240 güvenilir, 49 şüpheli, 5 OCR gerekli. Referansa göre CER 0,0163, WER 0,0681 (Young'dan iyi, Newport'tan kötü). Kaynak katmandaki sistematik ABBYY hataları EPUB'a olduğu gibi geçiyor: "ları"→"lan" (kollan, duygulan, ayaklan, omuzlan, zamanlan), "ın"→"m" (bilinçaltmdan), "Hail"(Hall), "aşın"(aşırı). (Önceki sürümde yazan "gösleren" yanlıştı: PDF ve EPUB doğru, referans OCR yanlış okumuştu.) Bunların bir kısmı gerçek sözcük olduğu için ("alman", "yalan", "yanma") sözlükle tahminsiz düzeltilemez; yalnız görüntü doğrulaması (cihaz OCR) kanıt sağlar.
Her iki PDF'te kelime-kaybı yok: "lost" listesi, kaynakta yapışık gelen satırların ("şekildegözlemlemekve") boşlukla ayrılmasından ibaret.

## 18. Harf karışması: nedenler ve yapılanlar
Nedenler (ölçülen kitaplardan): (1) gömülü OCR katmanı yanlış okumuş (ABBYY: rı→n, ın→m, l/I/1; Newport: Ailen, lsaacson), (2) yazı tipi eşlemesi bozuk (U+FFFD/PUA: sayfa resim olur), (3) boşluk konumdan çıkarılıyor, (4) ligatür/tire/aksan.
Yapılanlar:
- Gerçek sözcük görünümlü ama "rı→n / ın→m" kalıbıyla başka bir sözcüğe (kitapta daha sık geçen) dönüşebilen kelimeler görüntü doğrulama adayı olur. Değişiklik yalnızca sayfa görüntüsü TEK kalıp-varyantını okuyorsa yapılır ("uyan→uyarı", "ellen→elleri": Navarro'da 2). Aday sayısı kitap başına 2-14 (OCR yükü ihmal edilir).
- Font eşleme onarımı (B) uygulanmadı: Young/Greene/Newport/Navarro'da tek bir harf çiftinin baskın olduğu sistematik eşleme hatası ölçülmedi (sözlük dışı kelimelerde tek-harf-tek-aday sayımı gürültü seviyesinde); kanıtsız eşleme onarımı kelime değiştirirdi.
- ÖLÇÜM UYARISI: uygulamanın görüntü doğrulaması sayfayı ~1000 px genişlikte okuyordu. Navarro'da 9 örtüşen düzeltmeden 1'i ("yatıştı→yatışlı") 300 dpi OCR tarafından desteklenmedi. Çözünürlük 1400 px'e çıkarıldı (iPhone'da süre/bellek ölçülmedi). Tam doğruluk için 300 dpi'de 8 düzeltmenin 8'i doğru göründü (küçük örneklem).

## 19. Tarama sayfası boyutu
Kolk (465 s. tarama): çözünürlük sınırı (§17) + JPEG kalitesi 0,88→0,72 (yalnız tarama sayfaları): 306 → 198 → 146 MB. 3 örnek sayfada kalite 0,70'te OCR çıktısı referansa %99,4-99,7 benzer (0,5 puana varan fark); bit-yoğunluğu iki seviyeli kaynakta JPEG az kazandırır, asıl çözüm cihazda OCR ile metne çevirmek.

## 20. Saha hatası: "bölüm boş (ne metin ne görsel var)" (Schopenhauer, iPhone)
Belirti: EPUB doğrulaması c0003/c0007/c0021'i boş bulup dosya vermedi. Neden (sentetik olarak yeniden üretildi, gerçek PDF elde yok): PDF'in içindekiler kaydı boş/yalnız sayfa işareti olan sayfalara işaret edince o kayıt için boş bölüm dosyası oluşuyordu. Düzeltme: içeriği olmayan (yalnız sayfa işareti) bölümler birleştirilir; içindekiler girdileri korunur. `sentetik_set.sh` artık bunu da sınar. Gerçek Schopenhauer PDF'i bu düzeltmeyle denenmedi.

## 21. Yeniden denetim: doğru kelimeyi bozan hatalar bizim onarımımızdaydı
Önceki bölümlerdeki "hatalar PDF'ten geliyor" sonucu EKSİKTİ. Değiştirilen kelimeler sayfa görüntüsüne bakılarak tek tek kontrol edilince şunlar çıktı (hepsi yayındaki ba12af8'de var):
1. **Bölünmüş kelime parçası kelime sanılıyordu** (OCR kapalıyken de). Satır sonunda bölünen kelime iki parça (run) halinde tutuluyor, onarım parçaya ayrı ayrı uygulanıyordu: "gelmi|yordu" → "geliniyordu" (Navarro s.106, anlam tersine dönüyor), "beklemiyor→bekleiniyor", "etmiyor→etiniyor", "alışkanlıklarını→alışkatılıklarını", "çeviriyordu→çeviri yordu", "kazanabilirdi→kazana bilirdi". Düzeltme: biçimi aynı parçalar birleştirilip kelime bütün değerlendirilir; biçim farklıysa parça korunur.
   Boşlukla ayrılmış ek ("… siniz/yordu/bilirdi") sayısı: Greene 42→9, Young 26→8.
2. **Görüntü doğrulaması geçerli çekimi bozuyordu**: sözlük fiil çekimlerini tanımıyor, OCR t'yi l okuyunca "bakıştı→bakışlı", "koyacaktı→koyacaklı", "anlatmadığını→anlamadığını", "burna→burma". Düzeltme: `gecerliCekim` (kök sözlükte + ek zinciri + ünlü uyumu) olan kelime değiştirilmez, kontrol listesine yazılır. Navarro'da 62 kelime korundu. Bedeli: PDF'te gerçekten yanlış ama geçerli görünen birkaç kelime de düzelmez.
3. Hizalama karşılığı harflerin %40'ından fazla farklıysa alınmaz ("uhrle→tatarle").
4. rı/ın kalıbı (§18) sayfanın herhangi bir yerindeki kelimeyi kanıt sayıyordu; artık komşu kelime de aynı olmalı.
5. "ayakJar→ayak Jar", "şekÜde→şek Üde": tanınmayan kısa parça oluşuyorsa bölünmez, şüpheli yazılır.
6. 180° ters sayfa satırları sondan başa diziyordu ve sayfa "güvenilir" sayılıyordu; artık çevrilerek okunur (yalnız sentetik PDF ile sınandı).
Toplu metrik az değişti (Navarro OCR kapalı WER 0,0611→0,0608; Newport 0,0253→0,0250; Navarro OCR açık 0,0551→0,0552): bozulan kelime sayısı az ama anlam değiştiriyordu; toplu metrik bunu göstermez.
Bu bölümün sonunda açık kalan maddeler §22'de ele alındı.

## 22. Eksiklerin kapatılması
1. **Yan yana iki altyazı** (`yanYana`): cümle/kelime ALT satırda devam ediyorsa önce sol, sonra sağ metin okunur. Navarro'da 12 sayfa düzeldi; Newport, Young, Greene'de hiçbir sayfa değişmedi. "kendimi – Şişirilmiş" türü araya giren uzun çizgi de bununla bitti.
2. **Metin tablosu**: en az 3 satır, kısa hücreler, bütün satırlarda aynı yerde boşluk varsa gerçek HTML tablosu olur. Numaralı liste, içindekiler sayfası tabloya çevrilmez. Emin olunmayan düzen eskisi gibi satır satır kalır. Gerçek dört kitapta tablo bulunmadı; yalnız sentetik PDF'lerle sınandı.
3. **Basılı içindekiler**: PDF'te içindekiler kaydı yoksa kitabın kendi içindekiler sayfası okunur, girişler sayfa başındaki satırlarla eşleştirilir (sayfa sırası artan en uzun zincir). Newport: 10 girişin 10'u ("Kural #1-4" dahil). Greene: 30 → 84 kayıt. Young: tarama hataları yüzünden liste eksik eşleşir, sezilen başlıklarla birlikte verilir; bozuk başlıklar orada durmaya devam eder. Navarro'da basılı liste eşleşmedi, değişmedi.
4. **Görüntüsüz harf karışması** (`karisanHarf`): "arkadaşlanndan", "çalışnğını", "farkmdalık". Kelime tanınmıyor + tek harflik geri çevirme TEK aday veriyor + eksik harf ihtimali yok ise düzelir. İlk (gevşek) kural "yararlanacak→yararlarıacak" ürettiği için atıldı. Young ~160, Navarro ~20, Greene ~11 ayrı kelime; Newport 0. Liste gözle okundu; 8 örnek sayfa görüntüsüyle karşılaştırıldı, 8'i de doğru.
Açık: Young'daki ğ→O/Q ("olduOunu") yalnız işaretlenir; iPhone'da süre/bellek ölçülmedi; 180° sayfa ve tablo gerçek kitapta sınanmadı.

## 23. Schopenhauer (Acrobat ClearScan, 152 sayfa): telefondaki ekran görüntülerinden
Basılı sayfa doğru; PDF'in gizli metni bozuk. Ama asıl göze batanlar bizdendi:
1. Yer imleri sayfa başına dosya adıydı ("10-tartışma sanatı - 0001"): bölüm sanılıp kitap 139 parçaya bölünmüştü (yarım boş ekranlar, bölünen paragraflar, işe yaramaz içindekiler). Artık 8 bölüm.
2. Onarım hiç çalışmamıştı ("off"): yazı görünür olduğu için tarama sayılmıyordu. Artık PDF üretici bilgisine de (Paper Capture, ClearScan, ABBYY...) bakılıyor; böyle dosya "güvenilir" sayılmıyor.
3. Üst bilgi metne karışıyordu (42 sayfada tekrar ettiği halde satır aralığı eşiği 26,98'e karşı 26,4). Sayfa geçişindeki kelimeleri de bölüyordu ("şöh ... ret").
4. Küçük yazılı tanıtım sayfası baştan sona alıntı biçimindeydi.
5. Yeni kurallar: "l 8 l 3'te"→"1813'te", uirade"→"irade", "bunlann", "aynca", "gönnek", "kuwet", "hayabnızda". Önceki onarımın "çok ları", "fikrin deyim" bölmesi kapatıldı.
Sayfa görüntüsüyle kontrol edilen 14 kelimeden 3'ü yanlış düzeltilmişti ("vermek", "etmesinin", Latince "animi"); kurallar sıkılaştırıldı, üçü de artık bozulmuyor.
Referans OCR ile eşleşen kelime oranı %93,6→%94,0 (referans da hatalı; Yunanca/Latince dipnotlar iki tarafta da bozuk).
Açık: Almanca/Latince adlar ("Dle Welt als wme"), "olanlan/haklan/yollan" gibi tek başına da kelime olabilenler, dipnot numaraları, italik ve şapka (hâlâ, zekâ: PDF metninde yok), "ı ı 836)" gibi rakamı tamamen kaybolmuş yerler.

## 24. Kalan kalıplar (yalnız "rı→n" karışması en az 8 kelimede kanıtlanmış belgede)
"insanlan"→"insanları", "degil"→"değil", "dogrudan", iki hatalı kelimeler ("başansızlıklannı", "kannaşıknr"→"karmaşıktır"), "özellik le". Young ~100, Schopenhauer ~35, Navarro ~30, Greene ~9 yer; Newport 0.
16 örnek sayfa görüntüsüyle karşılaştırıldı: 14 doğru; 2 yanlış kalıp ("çıkanlan" = "çıkarılan", "hesaplanmm" = "hesaplarımızı") kapatıldı.
Düzelemeyen: gerçek kelime gibi duran yanlışlar ("oldukları" yerine "olduktan"), yabancı dilde dipnotlar, şapkalar.

## 25. Sayfa görüntüsüyle doğrulama: sıraya göre eşleme
"Kalan hatalar" yalnız metne bakarak düzelmez ("olduktan" da gerçek kelime). Görüntü doğrulama açıkken PDF kelimeleri ile görüntüden okunan kelimeler artık sayfadaki SIRAYA göre eşlenir (`siraEsle`/`siraDuzelt`); iki yanındaki kelimeler birebir aynı değilse karar verilmez.
Yeni düzelenler: gerçek kelime gibi duran yanlışlar, bölünmüş ("ceva lar") ve yapışık kelimeler, yabancı kelimede l/i ("Freihelt"), "saldın"→"saldırı".
Eski adımın hataları kapatıldı: "a blasını"→"a ablasını" (fazladan harf), "temellendirmeye"→"temellendirmeler", "sofisttir"→"sofistik".
Görüntü okuması da yanılır: değişiklik için ya sözlük, ya bilinen karışma kalıbı, ya kitapta başka yerde geçmesi gerekir ("tezgâhtar", "işittiniz", "limbik" korunur).
Tarama lekesiyle bölünmüş kelimeler ("özellik.le") birleşir; tek duran harf silinmez.
Rastgele 44 düzeltme basılı sayfayla karşılaştırıldı: 40 doğru; yanlış 4'ten ikisi doğru kelimeyi bozuyordu (kapatıldı), ikisi zaten bozuk kelimeydi.
Görüntüden bağımsız: bölünmüş sayfa numarası ("1 1 2") metinden atılır (kelimeleri de bölüyordu: "kişi 1 1 2 nin"), "1 995"→"1995"; şiir satırlarında düzeltmeler artık kitaba da yazılır.
Açık: Yunanca, çok bozuk Latince/Almanca, şapkalar, dipnot numaraları. Okunamayan satır yerine satırın resmi konur (Schopenhauer ~10, Young ~400). Görüntü doğrulamanın iPhone'daki süresi ölçülmedi.

## 26. Resim olarak konan satırlar yazıya
Okunamayan harf içeren satır resim konuyordu: yazıyla büyümez, renkli temada beyaz kutu gibi durur. Görüntü doğrulama açıkken satır, görüntüden okunan satırla örtüşüyor ve bütün kelimeleri tanınıyorsa yazıya çevrilip paragrafa katılır (`satirYaziya`); yoksa resim kalır (Yunanca vb.). Schopenhauer 6, Young (90 sayfa) ~12 satır. Şiir satırından sonra gelen bölünmüş kelime birleşmez ("Ka ranlıkta").
Yazar adı dosya adından ayrılır (`adYazarAyir`).

## 27. Yunanca (Eski Yunanca) desteği ve sayfa ölçümü
- Ölçüm (Schopenhauer s.68/72/142): `tur` Yunancayı okuyamaz ("Aoyifeodat"), `tur+grc` okur ("λογίζεσϑαι"). `tur+lat+deu+grc` Türkçeyi BOZAR ("lamina", "arastirma") -> ana okuma yalnız `tur`; Almanca/Latince ana okumaya eklenmedi.
- İkinci okuma (`tur+grc`) yalnız harf karmaşası belirtisi olan sayfalarda; ilk 4 adayda Yunanca yoksa durur. Türkçe metin bu okumadan alınmaz.
- Yazma koşulu: güven >= 80, 3+ harfli kelime, komşu kelimeler tek yerde tutuyor, arada tanınan Türkçe kelime yok. `tur+grc` ile yalnız `grc` okumasının uyuşması kanıt DEĞİLDİR (180/180, aynı model).
- Yunanca satır başlık/paragraf sanılıp cümleyi bölüyordu: `yabanciSatirBirlestir`.
- Rapor kaydı: eski, yeni, sayfa, kural; Yunancada ayrıca kaynak ve güven. Sayfa ölçümü ayrıntılı rapordadır (`sayfaOlcum`).

| Dil dosyası (4.0.0_best_int, .gz) | İndirme | Açık boyut | Paket lisansı | Durum |
|---|---|---|---|---|
| tur | 2,14 MB | 4,68 MB | MIT | var |
| grc | 1,09 MB | 2,25 MB | MIT | eklendi |
| ell | 1,32 MB | 2,12 MB | MIT | eklenmedi (grc yeterli) |
| lat | 1,74 MB | 3,19 MB | MIT | eklenmedi |
| deu | 1,33 MB | 2,07 MB | MIT | eklenmedi |

Lisans sütunu npm paketinin bildirimidir; tesseract eğitim verisinin kendi lisansı ayrıca doğrulanmadı. Hunspell: `dictionary-tr` MIT, ama `dictionary-de`/`-la`/`-el-polyton` GPL -> uygulamaya gömülmedi.
Süre (sunucu, tek iş parçacığı): sayfa başına tur 1,7-3,2 sn, tur+grc 3,1-5,6 sn. iPhone süresi ve belleği ÖLÇÜLMEDİ.

## 28. Şapkalı harfler (â î û)
Ölçüm: `tur` okumasının şapkalı okuduğu 177 kelime sayfa kesitleriyle karşılaştırıldı; Türkçe olanların hepsinde sayfada şapka var ("sâylemekten" dışında: ö). Yanlış okuma Almanca ä ve Yunancada. î çoğu zaman i okunuyor (Sînâ -> Sinâ), geri gelmez.
Kural (`siraDuzelt`): görüntüde aynı yerdeki kelime şapkalı, diğer harfler PDF ile birebir aynı, kelime Türkçe.  Ek: şapkalı sözlük kelimesi tek harf farkla bozulmuşsa ("bala" -> "hâlâ") o da düzelir. Sözlükten tahminle şapka EKLENMEZ. PDF'teki şapka silinmez. Okunan sayfalarda şapkalar kayıpsa, okunmamış aday sayfalar da okunur (`sapkaEk`).

## 29. İtalik ve dipnot numaraları
- ClearScan yazı tipi adları anlamsız ("Fd291083"). Eğim sayfa görüntüsünden ölçülür, karar yazı tipi başınadır (`egimOlc`, `egimKarari`). Ölçüm: düz -5..1°, italik 9..12°, arada yok; Navarro'nun adı "Italic" olan tipi 12°. 72 italik örneğin 71'i görüntüde italik (biri Yunanca, elendi).
- Yalnız adsız yazı tiplerinde çalışır, en çok 40 sayfa çizilir. İtalik işareti metin bittikten sonra kelime sırasıyla eşlenir (`italikYaz`): metin değişmez. Başlıklara uygulanmaz.
- Kaçanlar: 8 harften az geçen yazı tipi ("fas"), ClearScan'in düz tipe koyduğu italik kelime.
- Dipnot (`dipnotNo`): sayfada o numarayla başlayan dipnot varsa üst simge. Yanlış okunan numara yalnız sıra ve benzerlik tek aday bırakıyorsa düzelir (4B -> 48, so -> 50). Schopenhauer'da 33 numara; kalanlar olduğu gibi durur.
- Altı çizili yazı aktarılmıyor.

## 30. Motor V2: şüpheli satır, fast/best, çözünürlük, işçi sayısı, kaldığı yerden devam
**Şüpheli satır okuma: ölçüldü, eklenmedi.** Satırların %55-68'inde şüpheli kelime var (Schopenhauer 64, Navarro 55, Newport 57, Young 68); komşu satırlarla %88-94. Satır seçimi bugünkü düzeltmelerin Schopenhauer'da 37/283'ünü, Navarro'da 10/343'ünü kaçırırdı (şüpheli görünmeyen yanlış: "mekan"/"mekân"). Ölçütü daraltmak (kitapta ≥3 kez geçen kelimeyi temiz saymak) satırı %40-53'e indirir, kaçırılan 53/283 ve 33/343 olur. Bu ölçüm satır seçimiyle yapıldı; satır kırpıp okuma yapılmadı.

**fast / best_int** (Newport 8 sayfa, tesseract CLI, tek çekirdek; referans PDF metni, sıra farkları CER/WER'e dahil):
| | CER | WER | sn/sayfa |
|---|---|---|---|
| best_int temiz 1000-1600 px | 0,41-0,45 | 3,7-4,1 | 1,5-2,0 |
| fast temiz 1000-1600 px | 0,46-0,49 | 4,1-4,3 | 0,7-0,9 |
| best_int tarama taklidi | 0,44-0,46 | 3,7-3,9 | 1,3-1,6 |
| fast tarama taklidi | 0,46-0,51 | 4,0-4,1 | 0,9-1,1 |

Harf karışması toplam: best_int 1 (ı/i), fast 5 (ğ/g). Bütün motorla: Navarro 90 sayfada fark yok; Schopenhauer'da fast ile 42 yer farklı, çoğu kötüleşme ("ayrı/ayn", "saldırı/saldın", "barış/banş"). Bu yüzden fast kullanılmıyor. 1400 px'i düşürmek ölçülebilir hız kazandırmadı; aynı kaldı.

**İşçi:** tek işçiyle başlar; ≥30 sayfalık işte 8 sayfa tek, 8 sayfa iki işçiyle ölçülür, ikinci en az %15 hızlandırmazsa kapanır. Bellek yüzünden kapanmış işte ikinci işçi açılmaz. Chromium, 45 sayfa: tek 3,6, iki 2,1 sn/sayfa; sayfa süreci 460-715 MB, sayfa sayısıyla büyümedi. iPhone'da ölçülmedi; tanı raporuna "OKUMA HIZI" bölümü eklendi. iOS WebView bellek değeri vermez, bu yüzden 50 sayfada bir yalnız süre yazılır.

**Devam:** `pdf2epub-expo/src/islem.ts`, tablolar `islem` ve `sayfa` (birincil anahtar işlem+sayfa+dil). Okunan sayfa hemen yazılır. Kaynak PDF belgeler klasöründe durur, iş bitince kopya silinir; okumalar son 20 kitap için kalır. PDF metni ve düzeltilmiş metin sayfa sayfa SAKLANMAZ: onarım kitabın bütününe bakar (kelime sıklığı, sayfa aşan paragraf), devamda yeniden hesaplanır. Arka planda yeni sayfa başlatılmaz. expo-sqlite yüklenemezse uygulama kayıtsız çalışır. `devam_test.mjs`: okuma ortasında öldürülen sayfa, devamda birebir aynı metin. Expo Go'da cihaz üstünde denenmedi.

## 31. Dipnotlar metni kesmez, bozuk satır ve Roma rakamları

**Neden:** sayfa altındaki dipnot, sayfa aşan cümlenin ortasına giriyordu ("bölü- / ../. … / münde") ve dipnot satırları tek tek duruyordu.

**Dipnot bölgesi (`dipnotBolge`):** sayfanın altındaki kesintisiz küçük yazı (gövdenin en çok %90'ı), numara, yıldız ya da "../." ile başlıyorsa dipnottur. Numarasız küçük yazı (alıntı) ve sırası tutmayan numaralar (ölçek listesi) dipnot sayılmaz. Gövde paragrafı açık kalır, sonraki sayfada sürer; dipnotun devamı da kendi dipnotuna eklenir, "../.." işareti ancak o zaman silinir. Bozuk okunmuş numara ("BO (", "1 0 1 (") ayraç varsa dipnot başıdır; numarası yalnız bir önceki dipnotun bir fazlasıysa düzeltilir.

**Üç sayfaya yayılan paragraf:** görüntü karşılaştırması iki sayfaya bakıyordu; dipnotlar metni kesmeyince üçüncü sayfadaki düzeltmeler kayboldu ("e9ecek" yanlışlıkla "eğecek" oldu). `sonSayfa` eklendi; gövde ve dipnot kelimeleri ayrı akışlarda karşılaştırılır.

**Diğer:** Roma rakamı yalnız kesin bağlamda (Bd./Cilt/Bölüm + il, ya da I-V dizisi); "J3"→ß; kelime içindeki leke noktası ("yaptı.ğına"); tek harfi lekeli resim satırı ancak TEK geçerli kelime varsa yazıya döner; "Ayrıntılarıyla/Aynntılanyla" aynı üst bilgi sayılır.

**Ölçüm (önce → sonra):** Schopenhauer dipnot paragrafı 28 → 139, başlık 18 → 51 (33 "Hile" başlığı); Young başlık 72 = 72, 33 kelimede leke noktası silindi, kelime farkı yalnız bir üst bilgi; Navarro aynı; Newport dipnot 2 → 12, başlık 24 = 24.

**Aynı boyda kayıtlı dipnot:** OCR bütün sayfayı aynı boyda kaydettiyse (72. sayfa) satır aralığına bakılır: dipnotun aralığı gövdenin en çok %80'i ve numara sıradaki numara olmalı. Bozuk dipnot numarası, iki sağlam numara arasında artarak gidiyorsa da yazılır (97 … "1 0 1", "ı 02" … 104).

**Başlık dizisi (`romaDizi`, `diziBitir`):** aynı sözcükle en az 5 kez, sırayla artan kısa başlık ("Hile xıvıo1"): Roma rakamı diziden düzeltilir; yapışık dipnot işareti yalnız sayfanın işaretlenmemiş dipnotlarından TEK biriyle uyuşuyorsa yazılır. "Hile XIXı ıı" (basılıda 112) belirsiz olduğu için bırakıldı.

**Kalan:** künye sayfasında baskısı silinmiş iki satır. iPhone'da denenmedi.

## 32. Bitişik/parçalı kelime, "fı", büyük harfte Ğ/İ/I, büyük punto liste (Aralık 2026)

Kaynak: Apple Books ekran görüntüleri (PDF elimizde yok; boşlukların PDF'te nerede kaybolduğu **doğrulanmadı**).

| Belirti | Neden (kodda) | Düzeltme |
|---|---|---|
| Numaralı liste gövdeden büyük | `p` .74em, `ol.nl li` için boyut yoktu (1em) | `ol.nl{font-size:.74em}` |
| "tepkigöstermeliyiz" | iki parçalı bölmede yalnız çok sık kelimeler ya da ≥13 harf kabul ediliyordu | `yapisikAyir`: kök+ek olarak okunamayan kelime, tek geçerli bölünme ve hâl eki/bağlaç/çekimli fiil kanıtı |
| "ka rışı mı", "olabilirsi n iz", "n e", "da ha" | yalnız iki parça birleştiriliyordu; tek harf ve üç parça yoktu | `parcaBirlestir`: en uzun sözlük kelimesi, stil sınırını aşar |
| "fıkri" | fi birleşik harfi | `buyukFi`: yalnız "fi" biçimi sözlükteyse |
| "ÖGRENMEKLE", "AKiLLi" | başlık onarımı yalnız `h` bloklarında ve yalnız tam sözlük kelimesinde | `buyukFi`: büyük harfli satırın tamamı |
| Başlık iki paragraf | satırlar farklı hizalı | `buyukBaslikBirlestir`: "?" ile biten büyük harfli ikinci satır |

Dokunulmayan: "olduğımu" (olduğumu/olduğunu, ikisi de geçerli; görüntü kanıtı ister).
Dört gerçek kitapta her değişiklik tek tek okundu. İlk sürüm geçerli çekimleri bölüyordu ("geliştire bilir"); kök+ek denetimi bu yüzden eklendi. Test: `bosluk_harf_test.mjs`.

## 33. "%100'de 10-15 saniye bekliyor" (Aralık 2026)

Yüzde yalnız okunan sayfaları sayıyordu; paragraf kurma, düzeltme, italik işaretleme, bölümleme ve denetim %100'den sonra çalışıyordu.
En yavaş adım `italikYaz` içindeki `siraEsle`: her kelime çifti için metin anahtarı ve yazım uzaklığı üretiyordu.
Hızlandırma: kelimeler sayıya çevrilir, alt sınırı yetmeyen çift ölçülmez. Sonuç eskisiyle birebir aynı (`esleme_hiz_test.mjs`; iki kitabın bütün bölüm dosyaları aynı).
Bilgisayarda son sayfadan bitişe: 152 sayfalık kitap 25,2 → 8,2 sn, 455 sayfalık kitap 22,5 → 15,3 sn. iPhone'da ölçülmedi.
Gösterge: sayfalar %0-90, bitiş adımları adlarıyla %90-99.

## 34. Kalan harf kalıpları ve dipnot numaraları (Aralık 2026)

- `kalanHarf`: tekrar eden OCR kalıpları ("Içinde", "olduOunu", "aldıQınız", "habrlamak", "bağımh", "vak.it", "sıfir", dipnot sonunda `]` yerine J/l/ı). Yalnız tanınmayan kelime, tek tanınan karşılık ve Türkçe komşu varsa değişir. "çabşmaların" gibi iki karşılıklı (çalışma/çatışma) kelime kalır.
- `dipnotKalan`: numaralar kitap boyunca artıyorsa, yeri bulunamayan numara iki komşu numaranın yeri arasında aranır; tek aday varsa yazılır. Schopenhauer'da 36 numara (hepsi okundu, yanlış görülmedi); diğer üç kitapta 0 değişiklik.
- Ölçüm: sözlükten çıkarılan 5489 geçerli kelimeden 17'si değişti; çoğu sözlükteki noktasız yazım gürültüsü ("yardim"→"yardım").
- Kalan: metinde izi olmayan dipnot işaretleri, metin katmanındaki bozuk Yunanca, silik künye satırları (resim).

## 35. Geniş Türkçe sözlük, son denetim, EPUB son kontrolü (Aralık 2026)

**Geniş sözlük.** `trgenis.mjs`: Hunspell Türkçe (MIT, © Harun Reşit Zafer) ekleriyle açıldı; 1.339.849 kelime, 2,84 MB, tamamı cihazda. Bilgisayarda 0,23 sn'de açılıyor. 61 bin kelimelik sıklık sözlüğü duruyor; içindeki 460 noktasız yazım ("oldugu", "icin") kullanım sırasında ayıklanıyor. Dosya açılamazsa eski davranış sürer.
İlk deneme (geniş sözlükteki her kelimeyi "doğru" saymak) kötüleştirdi: "aynca", "sorunlan" gibi hatalar sözlükte bulunduğu için düzeltilmedi, kelimeler bölündü. Bu yüzden geniş sözlük yalnız kelime bölmeyi engeller, parça birleştirmeyi ve son geçişteki tek karşılığı kanıtlar.
Son geçişe eklenen kalıplar: rn→m, i/ı/l, e→c, ii→ü, h/li, q→g/ğ, düşmüş noktalar ("görmedigini").

**Son denetim.** `duzeltmeDenetle`: geçerli yazımı tanınmayan bir şeye çeviren düzeltme geri alınır. Dört kitabın 4.254 kaydında iki yanlış buldu ("açısın dan"→"açınından", "bir yatkınlığınız"→"biryatkınlığınız"). Her kayıtta yöntem ve sonucun bulunduğu sözlük yazılır (`duzeltmeKaynak`).

**EPUB son kontrolü.** Yeni maddeler: çift dosya/kimlik/bölüm, eksik kitap kimliği, denetim karakteri, eksik biçim dosyası, türü içeriğiyle uyuşmayan görsel (hata); listede olmayan dosya, bölüm içinde çift kimlik, bölüm içi kırık bağlantı (uyarı). Bozuk paket denemeleri `qa_negative.py`; dört gerçek kitap hatasız ve uyarısız geçti.

**Bilinen.** 4.984 geçerli kelime iki sözlükten de çıkarılınca 60'ı yanlış değişti (%1,2; "çalışma"→"çalışına" türü). Yani iki sözlükte de olmayan geçerli bir kelime nadiren bozulabilir. iPhone'da süre ve bellek ölçülmedi. Test: `genis_sozluk_test.mjs`.

**Ölçüm aracı değişikliği.** `ocr_eval.py` uydurma metinle çalışır; metindeki "düşündu", "farkiniz" gibi uyumu bozuk kelimelerin düzeltilmesi "bozma" sayılıyordu (ilk koşu: 15). ı/i için var olan kural u/ü'ye genişletildi ve kelime kelime uygulanıyor; 3 kelimelik sınır aynı. Aynı incelemede çıkan gerçek kusurlar ("acemii"→"acemli", "düşüncei"→"düşüncel") motorda düzeltildi. Yeni sonuç: 0 bozulan.

## 36. "Açılış uzun sürüyor" (Aralık 2026)

Uygulama her açılışta 22,2 MB'lık tek HTML'i okuyup WebView'e veriyordu; 18 MB'ı açılışta gerekmeyen OCR dosyaları ve geniş sözlüktü. Tek dosya olduğu için her güncellemede tamamı yeniden iniyordu.
Bu parçalar `assets/parca/*.b64` oldu; sayfa gerektiğinde köprüden 1 MB'lık dilimlerle ister (`src/parca.ts`). Açılış dosyası 4,2 MB. İçeriği değişmeyen parça güncellemede yeniden inmez.
Bilgisayarda, işlemci 4 kat yavaşlatılarak sayfanın hazır olması: 3,3-4,6 sn → 1,3-1,6 sn. iPhone'da ölçülmedi. Test: `parca_test.mjs`, uygulama kipindeki arayüz testleri (ağ kapalı).
