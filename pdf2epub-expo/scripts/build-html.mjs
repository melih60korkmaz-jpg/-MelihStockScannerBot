// Ortak donusturucu sayfasini (../docs/pdf2epub/index.html) tek dosyalik HTML'e cevirir:
// pdf.js (legacy), worker ve standart fontlar base64 olarak icine gomulur; ag gerekmez.
// Kullanim: npm run build:html   (docs/pdf2epub degistiginde yeniden calistir)
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
const root = new URL('../../docs/pdf2epub/', import.meta.url);
const out = new URL('../assets/converter.html', import.meta.url);
const b64 = (u) => readFileSync(u).toString('base64');

let html = readFileSync(new URL('index.html', root), 'utf8');
const fontsDir = new URL('lib/standard_fonts/', root);
const fonts = {};
for (const f of readdirSync(fontsDir)) if (/\.(pfb|ttf)$/.test(f)) fonts[f] = b64(new URL(f, fontsDir));

const inject =
  `<script>window.__PDFJS_B64__="${b64(new URL('lib/pdf.min.mjs', root))}";` +
  `window.__REFLOW_B64__="${b64(new URL('reflow.mjs', root))}";` +
  `window.__TRDICT_B64__="${b64(new URL('trdict.mjs', root))}";` +
  `window.__WORKER_B64__="${b64(new URL('lib/pdf.worker.min.mjs', root))}";` +
  `window.__SF__=${JSON.stringify(fonts)};` +
  `window.__PARCA__=true;</script>\n`;
const marker = '<script type="module">';
if (!html.includes(marker)) throw new Error('index.html icinde module script bulunamadi');
html = html.replace(marker, inject + marker);
// Uygulamada gerekmeyen web dosyalarina baglantilari kaldir
html = html.replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n?/g, '');
writeFileSync(out, html);
console.log('converter.html:', (statSync(out).size / 1048576).toFixed(2), 'MB');
// Buyuk ve seyrek kullanilanlar ayri dosya: acilista okunmaz, icerigi degismeyen dosya guncellemede yeniden inmez. Uygulama gerekince koprudan verir (src/parca.ts).
const PARCA = { trgenis: 'trgenis.mjs', lib: 'lib/ocr/tesseract.min.js', worker: 'lib/ocr/worker.min.js', core: 'lib/ocr/core.wasm.js', coresimd: 'lib/ocr/core-simd.wasm.js', lang: 'lib/ocr/tur.traineddata.gz', grc: 'lib/ocr/grc.traineddata.gz' };
mkdirSync(new URL('../assets/parca/', import.meta.url), { recursive: true });
for (const [ad, f] of Object.entries(PARCA)) writeFileSync(new URL(`../assets/parca/${ad}.b64`, import.meta.url), b64(new URL(f, root)));
