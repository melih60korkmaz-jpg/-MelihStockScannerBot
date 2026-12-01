# pdf2epub

PDF dosyalarını EPUB3'e çevirir. İki biçim vardır:

- **Gerçek metin (akan)** — telefon uygulaması ve web sürümünde (`docs/pdf2epub/reflow.mjs`). Yazı gerçek metin olur: boyut, yazı tipi ve tema okuyucudan değiştirilir, dosya küçüktür (273 sayfa ≈ 0,7 MB).
  Başlıklar, paragraflar, kalın/italik, üst simge, madde işaretleri, bağlantılar ve içindekiler korunur; üst bilgi, alt bilgi ve sayfa numaraları ayıklanır; satır sonu heceleme tireleri birleştirilir; iki sütunlu sayfalar doğru sırayla okunur.
  **Resimler, tablolar ve grafikler resim olarak yerinde tutulur** (içlerindeki yazı metin olmaz). Metni olmayan (taranmış) sayfalar sayfa görüntüsü olarak eklenir; OCR yoktur.
- **Sayfa görüntüsü (PDF gibi)** — tüm sürümlerde (aşağıdaki Python aracı yalnızca bunu üretir). Düzen birebir korunur ama yazı boyutu değişmez ve dosya büyüktür.

**pdf.js yaması:** `docs/pdf2epub/lib/pdf.worker.min.mjs`, pdf.js 4.10.38 (legacy) sürümünün küçük bir yamalı kopyasıdır (`pdf2epub/tools/patch-pdfjs-worker.mjs`). pdf.js, harf aralığı verilmiş dizgilerde kelimelerin ortasına kendi boşluk karakterini ekler (`uçuyor du`); yama bu boşlukları genişlik taşıyan bir işarete çevirir, `reflow.mjs` de belgenin kendi dağılımına bakıp gerçek kelime boşluğunu harf aralığından ayırır. Yamasız pdf.js ile aynı test belgesinde kelimelerin yalnızca %38'i doğru çıkıyordu, yamayla %100.

**Harf doğruluğu:** `tests/mkletters.py` + `tests/letters_check.py` her Türkçe harfi (ğ ü ş ı İ ö ç, büyük/küçük, â î û), tırnakları, tireleri ve ligatürleri 27 PDF'te (Chrome, LibreOffice, reportlab, MuPDF; Liberation, DejaVu, Carlito, Caladea, FreeSerif, Inter...) **karakter karakter ve kelime sınırlarına kadar** doğrular. Yamalı pdf.js'e ek olarak: ayrışık harfler (`o + ¨`) tek harfe birleştirilir (NFC), pdf.js'in yanlış seçtiği `ʼ ˮ ș Ș` düzeltilir, yalnızca rakam/sembol içeren satırlar ters çevrilmez, satır sonundaki gerçek tire (`sosyo-ekonomik`) belgenin kendi yazımından öğrenilir. **Harf kaybı riski olan sayfalar** (harf eşlemesi bozuk PDF'ler) sessizce metne çevrilmez: sayfa görsel olarak eklenir ve kullanıcıya bildirilir.

**Taranmış (OCR'lı) kitaplar:** PDF'in metni görünmez bir OCR katmanıysa (metin render modu 3 + sayfa görüntüsü) uygulama bunu algılar ve bildirir. OCR metni PDF'in kendi içinde `smıf`, `sa hiptir` gibi hatalar taşır; bunlar bu araçtan değil kaynaktan gelir. *Otomatik* kip, kitabın kendi kelime dağarcığına bakarak bölünmüş kelimeleri birleştirir (`sa hiptir → sahiptir`; `bölüm de` gibi ayrı yazılan `de/da/ki/mi` korunur). *Gelişmiş (deneysel)* kip ayrıca tek seferlik harf hatalarını (`smıflandınıldığı → sınıflandırıldığı`) en yakın sık kelimeye çevirir; sentetik testte 124 hatayı düzeltirken 26 doğru kelimeyi bozdu, bu yüzden varsayılan değildir. Harfleri %100 birebir istiyorsan *Sayfa görüntüsü* biçimini kullan. Sonuç ekranındaki **Tanı raporu** hata bildirimi için kopyalanabilir.

Bilinen sınırlar (gerçek metin): ayrışık (NFD) Unicode ile yazılmış LibreOffice/Word belgelerinde aksanlı harften sonra kelime içi boşluk çıkabilir (harfler doğru); metin-tabloları (çizgisiz) satır satır akar; dipnotlar sayfanın metninin sonunda yer alır; Chrome'un çizdiği vektör madde noktaları kaybolur; başlıklar yazı boyutundan tahmin edilir (yer imi varsa içindekiler yer iminden gelir); satır sonundaki gerçek bileşik tireler (ör. e-posta) birleştirilebilir.

## Sayfa görüntüsü aracı (Python)


```
pip install -r requirements.txt
python pdf2epub.py kitap.pdf            # kitap.epub üretir
python pdf2epub.py kitap.pdf out.epub --dpi 200 --jpeg
```

- **Sabit düzenli (fixed-layout) EPUB3**: her sayfa görüntü olarak konur, yazı/görsel kayması olmaz.
- Görünmez metin katmanı: arama ve metin seçme çalışır.
- İçindekiler PDF yer imlerinden üretilir.
- Seçenekler: `--dpi` (varsayılan 150), `--jpeg` (daha küçük dosya), `--lang`.
- Çıktı `epubcheck` ile doğrulanmıştır.

Not: Sabit düzen, Kindle/Apple Books/Calibre gibi okuyucularda çalışır; ancak yazı boyutu değiştirilemez (reflow yoktur). Bu, düzenin korunmasının bedelidir.

## Telefon sürümü (PWA)

`docs/pdf2epub/` altında tarayıcıda çalışan bir sürüm var (pdf.js + JSZip, internetsiz de çalışır, dosya telefondan çıkmaz).
GitHub Pages ile yayınlanınca `https://<kullanici>.github.io/<repo>/pdf2epub/` adresinde açılır; "Ana ekrana ekle" ile uygulama gibi kullanılır.

## Doğrulama (gerçek metin)

`pdf2epub/tests/run.sh` — test PDF'lerini üretir, dönüştürür, `epubcheck` ve kelime kaybı kontrolünden geçirir.
`python verify_reflow.py kitap.pdf kitap.epub [--ust-bilgi "Kitap adı"] [--izin-eksik N] [--sirasiz]` — PDF'teki her kelimenin EPUB'da olup olmadığını (sıralı ve sırasız) raporlar.
Denenen üreticiler: reportlab, LibreOffice (Word), Chrome yazdır, MuPDF; 20-273 sayfa; tarama, döndürülmüş sayfa, dev sayfa, bozuk sayfa.

## Doğrulama (sayfa görüntüsü)

`python verify.py kitap.pdf kitap.epub` çıktıyı kaynak PDF ile karşılaştırır: epubcheck, ZIP bütünlüğü, sayfa sayısı/boyutu,
MuPDF ile görsel fark ve metin katmanının kelimelerle hizası.

Test edilenler (hem Python hem web sürümü): Türkçe karakterler, gömülü/gömülü olmayan fontlar, farklı sayfa boyutları,
90/180/270° döndürülmüş sayfalar, eğik metin, XML'de geçersiz karakterler, yalnız görüntü içeren (taranmış) sayfalar,
iç içe yer imleri, bozuk sayfa, 200 sayfalık dosya, iptal, internetsiz kullanım.

## Expo Go uygulaması

`pdf2epub-expo/` klasöründe aynı dönüştürücüyü kullanan Expo uygulaması var (bkz. `pdf2epub-expo/README.md`).
