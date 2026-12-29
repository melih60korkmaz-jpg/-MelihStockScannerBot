# Raf – PDF Kitaplığım

PDF kitaplar için cihaz içi kitaplık ve okuma uygulaması. Expo SDK 58 (React Native 0.88), TypeScript, Expo Router.
Sunucu, hesap, API anahtarı yoktur.

## Çalıştırma
```bash
cd pdf-kitaplik
npm install
npx expo start          # QR kodu Expo Go ile okut (farklı ağdaysan --tunnel)
```
App Store'daki güncel Expo Go SDK 58 içindir ve iOS'ta proje çalıştırmak için Expo hesabıyla giriş ister.

## Expo Go'ya yayınlama (EAS Update)
Proje: `@meeeellliiihh/raf-pdf-kitaplik`
```bash
npx eas-cli@latest update --branch main --environment production --message "..."
```

## Kontroller
```bash
npm run typecheck
npm test                # veritabanı, içe aktarma, arama, sesli okuma, süre ölçümü, yedek
npm run build:pdf       # pdfjs-dist güncellenince assets/pdfjs/engine.html'i yeniden üretir
```

## Yapı
| Klasör | İçerik |
|---|---|
| `src/app` | Ekranlar (Expo Router) |
| `src/components` | Ortak, kitaplık, okuyucu ve grafik bileşenleri |
| `src/features` | Kitaplık, okuyucu, sesli okuma, işaretler, istatistik mantığı |
| `src/database` | SQLite geçişleri ve depolar |
| `src/services` | PDF motoru, içe aktarma, dosya sistemi, yedekleme |
| `src/theme` | Renk, boşluk, tema |

## PDF motoru
`src/services/pdf/engine/` içindeki kod PDF.js ile birlikte tek HTML dosyasına paketlenir ve WebView'de çalışır.
Dosya 512 KB'lık parçalar hâlinde istenir; yalnızca yakındaki sayfalar (en fazla 7) bellekte tutulur.

## Bilinen sınırlar
- Gerçek iPhone/Android cihazda henüz doğrulanmadı; testler tarayıcıda ve Node'da yapıldı.
- Taranmış (görüntü) PDF'lerde seçim, arama ve sesli okuma çalışmaz; OCR yok.
- Parola korumalı PDF açılmaz.
- Sayfa kıvrılması WebGL ile yapılır; yalnızca yakınlaştırılmış açık kitapta kaydırmalı geçişe dönülür. Ses `scripts/make-page-sound.mjs` ile üretilir.
- Sistem parlaklığı değiştirilmez; yalnızca sayfa görüntüsü karartılır.
- Sesli okuma ekran kilitlenince duraklar; arka planda çalmaz.
- Açık kitap (çift sayfa) yalnızca sayfa sayfa modunda.
- Yedek dosyası şifresizdir.

- İçindekiler (PDF'te varsa), parolalı PDF açma (parola saklanmaz; bu kitaplarda rafta kapak üretilmez) ve PDF'teki yazar adını alma desteklenir.
