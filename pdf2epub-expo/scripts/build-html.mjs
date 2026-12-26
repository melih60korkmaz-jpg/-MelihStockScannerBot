// Ortak donusturucu sayfasini (../docs/pdf2epub/index.html) tek dosyalik HTML'e cevirir:
// pdf.js (legacy), worker ve standart fontlar base64 olarak icine gomulur; ag gerekmez.
// Kullanim: npm run build:html   (docs/pdf2epub degistiginde yeniden calistir)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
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
  `window.__TRGENIS_B64__="${b64(new URL('trgenis.mjs', root))}";` +
  `window.__WORKER_B64__="${b64(new URL('lib/pdf.worker.min.mjs', root))}";` +
  `window.__SF__=${JSON.stringify(fonts)};` +
  `window.__OCR_B64__=${JSON.stringify({ lib: b64(new URL('lib/ocr/tesseract.min.js', root)), worker: b64(new URL('lib/ocr/worker.min.js', root)), core: b64(new URL('lib/ocr/core.wasm.js', root)), coresimd: b64(new URL('lib/ocr/core-simd.wasm.js', root)), lang: b64(new URL('lib/ocr/tur.traineddata.gz', root)), grc: b64(new URL('lib/ocr/grc.traineddata.gz', root)) })};</script>\n`;
const marker = '<script type="module">';
if (!html.includes(marker)) throw new Error('index.html icinde module script bulunamadi');
html = html.replace(marker, inject + marker);
// Uygulamada gerekmeyen web dosyalarina baglantilari kaldir
html = html.replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n?/g, '');
writeFileSync(out, html);
console.log('converter.html:', (statSync(out).size / 1048576).toFixed(2), 'MB');
