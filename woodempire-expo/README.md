# Wood Empire Tycoon — Expo uygulaması

Oyun (`../WoodEmpireTycoon/playcanvas/wood-empire.js`) ve PlayCanvas motoru tek HTML dosyasında toplanır, WebView içinde çalışır.

## Expo Go ile açmak
Expo SDK 58 destekleyen Expo Go gerekir. `expo-go-qr.png` okutulur ya da şu adres girilir:

    exp://u.expo.dev/01cdbadd-e1bf-4b62-baff-be33bbdd9ad5?channel-name=main&runtime-version=exposdk:58.0.0

## Oyunu güncellemek
    npm install
    npm run game        # assets/game.html dosyasını yeniden üretir
    npm run typecheck
    npx eas-cli@latest update --branch main --environment production --message "Not"

## Notlar
- Kayıt WebView deposunda durur, ayrıca uygulama belgelerine (`wood-empire-save.json`) yedeklenir.
- Safari'deki kayıt buraya taşınmaz; uygulama kendi kaydıyla başlar.
- `bridge.ts`: titreşim, kayıt yedeği, sayfa yenileme ve arka plan bildirimi köprüsü.
