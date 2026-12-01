# pdf2epub

PDF dosyalarını düzeni bozmadan EPUB3'e çevirir.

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

## Doğrulama

`python verify.py kitap.pdf kitap.epub` çıktıyı kaynak PDF ile karşılaştırır: epubcheck, ZIP bütünlüğü, sayfa sayısı/boyutu,
MuPDF ile görsel fark ve metin katmanının kelimelerle hizası.

Test edilenler (hem Python hem web sürümü): Türkçe karakterler, gömülü/gömülü olmayan fontlar, farklı sayfa boyutları,
90/180/270° döndürülmüş sayfalar, eğik metin, XML'de geçersiz karakterler, yalnız görüntü içeren (taranmış) sayfalar,
iç içe yer imleri, bozuk sayfa, 200 sayfalık dosya, iptal, internetsiz kullanım.

## Expo Go uygulaması

`pdf2epub-expo/` klasöründe aynı dönüştürücüyü kullanan Expo uygulaması var (bkz. `pdf2epub-expo/README.md`).
