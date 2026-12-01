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
