// Oyunu tek HTML dosyasında toplar: PlayCanvas motoru + wood-empire.js + küçük bir başlatıcı → assets/game.html
// Kullanım: npm run game   (oyun dosyası değiştikçe tekrar çalıştırılır)
import { readFileSync, writeFileSync } from 'node:fs';
const rd = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const safe = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const engine = safe(rd('../node_modules/playcanvas/build/playcanvas.min.js'));
const game = safe(rd('../../WoodEmpireTycoon/playcanvas/wood-empire.js'));
const settings = JSON.stringify(JSON.parse(rd('./scene-settings.json')));
const boot = `
(function () {
  function fail(e) { var d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:30px;text-align:center;color:#fff6dd;font:600 16px -apple-system,sans-serif'; d.textContent = 'Oyun başlatılamadı: ' + (e && e.message || e); document.body.appendChild(d); }
  var canvas = document.getElementById('application-canvas');
  canvas.onselectstart = function () { return false; };
  pc.createGraphicsDevice(canvas, { deviceTypes: ['webgl2'], antialias: true, alpha: false, powerPreference: 'default' }).then(function (dev) {
    var app = new pc.Application(canvas, { graphicsDevice: dev, mouse: new pc.Mouse(canvas), keyboard: new pc.Keyboard(window), touch: pc.platform.touch ? new pc.TouchDevice(canvas) : null });
    dev.maxPixelRatio = window.devicePixelRatio;
    app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW); app.setCanvasResolution(pc.RESOLUTION_AUTO);
    app.applySceneSettings(${settings});
    function fit() { canvas.style.width = ''; canvas.style.height = ''; app.resizeCanvas(); }
    window.addEventListener('resize', fit); window.addEventListener('orientationchange', function () { setTimeout(fit, 60); setTimeout(fit, 400); });
    var s = document.createElement('script'); s.textContent = document.getElementById('game-src').textContent; document.body.appendChild(s);
    app.start(); fit();
  }).catch(fail);
})();`;
const html = `<!doctype html>
<html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover">
<title>Wood Empire Tycoon</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#12301c;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}canvas{display:block;position:absolute;outline:none;touch-action:none}canvas.fill-mode-FILL_WINDOW{width:100%;height:100%}</style>
<!--NATIVE-->
</head><body><canvas id="application-canvas" class="fill-mode-FILL_WINDOW" tabindex="0"></canvas>
<script>${engine}</script>
<script type="text/plain" id="game-src">${game}</script>
<script>${boot}</script>
</body></html>`;
writeFileSync(new URL('../assets/game.html', import.meta.url), html);
console.log('assets/game.html', (html.length / 1048576).toFixed(2), 'MB');
