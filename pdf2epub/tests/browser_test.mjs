// Gercek Chromium'da uygulamanin arayuzunu uctan uca dener (donusturme + kalite kapisi + hata yollari).
// kullanim: node browser_test.mjs cikti_klasoru dosya1.pdf dosya2.pdf ...   (dosya adi "bozuk_" ile basliyorsa hata beklenir)
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../../docs/pdf2epub');
const MT = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream', '.ttf': 'font/ttf', '.wasm': 'application/wasm' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MT[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
const port = srv.address().port, [,, outDir, ...files] = process.argv; fs.mkdirSync(outDir, { recursive: true });
const br = await chromium.launch(), pg = await br.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
let fail = 0;
for (const f of files) {
  const name = path.basename(f), expectBad = name.startsWith('bozuk_');
  await pg.goto(`http://localhost:${port}/index.html`); await pg.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await pg.selectOption('#mode', 'reflow').catch(() => {});
  await pg.setInputFiles('#file', f); await pg.waitForSelector('.item');
  await pg.click('#go');
  await pg.waitForFunction(() => { const it = document.querySelector('.item'); return it && (it.classList.contains('done') || it.classList.contains('err')); }, null, { timeout: 280000 });
  const r = await pg.evaluate(async () => { const it = window.__items()[0]; const el = it.el; let b64 = null; if (it.blob) { const u8 = new Uint8Array(await it.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); b64 = btoa(s); } return { state: it.state, ist: el.querySelector('.ist').textContent, iw: el.querySelector('.iw').textContent, dgt: el.querySelector('.dgt').value, b64 }; });
  const ok = expectBad ? r.state === 'err' && !r.b64 : r.state === 'done' && !!r.b64;
  if (r.b64) fs.writeFileSync(path.join(outDir, name.replace(/\.pdf$/, '.epub')), Buffer.from(r.b64, 'base64'));
  console.log(`${ok ? 'TAMAM ' : 'HATA  '} ${name}: durum=${r.state} ${r.ist ? '| ' + r.ist.slice(0, 110) : ''}${r.iw ? ' | not: ' + r.iw.slice(0, 100) : ''}`);
  if (!ok) fail++;
}
if (errs.length) { console.log('sayfa hatalari:', errs.slice(0, 3)); fail++; }
await br.close(); srv.close(); process.exit(fail ? 1 : 0);
