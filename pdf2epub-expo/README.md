# PDF → EPUB (Expo)

Türkçe PDF'leri EPUB3'e çeviren telefon uygulaması. Varsayılan **gerçek metin** biçimi (yazı boyutu okuyucuda ayarlanır, dosya küçük); isteğe bağlı **sayfa görüntüsü** biçimi PDF'i birebir korur. **Expo Go ile çalışır** (özel native modül yok).
PDF telefondan çıkmaz; dönüştürme cihazda yapılır. İki biçim: akan metin (başlıklar, paragraflar, bağlantılar, içindekiler; resim/tablo/grafik resim olarak yerinde) ve sayfa görüntüsü (fixed-layout, arama/seçme için görünmez metin katmanı).

## Birden çok kitap
Aynı anda **en fazla 5 PDF** seçilir; sırayla çevrilir, her kitap kendi kartında (kendi adı, ilerlemesi, durumu, tanı raporu) görünür ve **ayrı ayrı** Kaydet/Paylaş ile kaydedilir. Bozuk bir dosya diğerlerini durdurmaz.

## Nasıl çalışır
`assets/converter.html` (pdf.js + fontlar gömülü, tek dosya) bir WebView içinde çalışır. Sayfa PDF'i seçtirir, çevirir;
EPUB'u parça parça uygulamaya yollar, uygulama dosyaya yazar ve paylaşım menüsünü açar (Kitaplar / Dosyalar / Drive…).

## Çalıştırma (bilgisayardan)
```
npm install
npx expo start        # çıkan QR'ı Expo Go ile okut
```

## Expo Go'da yayınlama (EAS Update)
GitHub > Actions > **PDF-EPUB Expo güncellemesi yayınla** > Run workflow. (Depoda `EXPO_TOKEN` gizli değeri olmalı.)
İş akışı özetinde Expo Go'ya girilecek `exp://u.expo.dev/...` bağlantısı çıkar.

## Dönüştürücüyü güncelleme
Ortak sayfa `../docs/pdf2epub/index.html`'dir (web sürümüyle aynı). Değişirse:
```
npm run build:html
```

## Test
```
npm run typecheck
node --experimental-strip-types --test src/bridge.test.ts
```
