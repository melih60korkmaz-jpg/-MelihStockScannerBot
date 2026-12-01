# PDF → EPUB (Expo)

Türkçe PDF'leri düzeni bozmadan EPUB3'e çeviren telefon uygulaması. **Expo Go ile çalışır** (özel native modül yok).
PDF telefondan çıkmaz; dönüştürme cihazda yapılır. Çıktı, sayfaları birebir koruyan *fixed-layout* EPUB'dur
(arama/seçme için görünmez metin katmanı, tıklanabilir iç/dış bağlantılar, PDF yer imlerinden içindekiler).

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
