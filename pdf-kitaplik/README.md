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
npm test                # veritabanı, içe aktarma, Türkçe arama/sıralama
npm run build:pdf       # pdfjs-dist güncellenince assets/pdfjs/engine.html'i yeniden üretir
```

## Yapı
| Klasör | İçerik |
|---|---|
| `src/app` | Ekranlar (Expo Router) |
| `src/components` | Ortak ve kitap bileşenleri |
| `src/features` | Kitaplık, ayarlar, istatistik mantığı |
| `src/database` | SQLite geçişleri ve depolar |
| `src/services` | PDF içe aktarma, dosya sistemi |
| `src/theme` | Renk, boşluk, tema |

## Aşamalar
- [x] 1 — Navigasyon, tema, ana sayfa, kitaplık, responsive düzen (+ PDF içe aktarma)
- [ ] 2 — PDF.js okuyucu, sayfa sayısı, zoom, okuma konumu
- [ ] 3 — Çoklu silme (raf görünümü, sayfa kapakları, iç içe klasörler ve toplu taşıma hazır)
- [ ] 4 — Yer imi, not, vurgu, PDF içi arama, okuma ayarları
- [ ] 5 — Sesli okuma
- [ ] 6 — Okuma süresi, istatistik, profil fotoğrafı, yedekleme, tanıtım ekranı
