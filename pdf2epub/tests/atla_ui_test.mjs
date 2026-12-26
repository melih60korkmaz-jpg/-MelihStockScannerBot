// (atla testi) Gercek Chromium'da uygulamanin "Sayfa goruntusuyle dogrula" ayari: mkgoruntu.py PDF'inde yazi tipinin kod eslemesi bozuk (kod 'q' ekranda 'm' gorunur).
// Beklenen: ayar kapaliyken metin AYNEN kalir ("qutlu"), acikken sayfa goruntusu cihaz ici OCR ile okunur ve "Şemalarınızı" olur; baska kelime bozulmaz.
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import zlib from 'node:zlib';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../../docs/pdf2epub');
const MT = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.gz': 'application/octet-stream' };
const APP = process.env.APP_HTML ? path.join(here, '../../pdf2epub-expo/assets/converter.html') : null;   // APP_HTML=1: telefondaki tek dosyalik surum (OCR paketi icine gomulu) denenir
const srv = http.createServer((q, s) => { if (APP && /ocr\/|trgenis/.test(q.url)) { s.writeHead(404); s.end(); return; } if (APP && /^\/(index\.html)?(\?.*)?$/.test(q.url)) { s.writeHead(200, { 'content-type': MT['.html'] }); fs.createReadStream(APP).pipe(s); return; } const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MT[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
await new Promise(r => srv.on('listening', r));
const port = srv.address().port, pdf = process.argv[2];
const br = await chromium.launch(), errs = []; let fail = 0;
const run = async iv => {
  const pg = await br.newPage(); if (APP) await (await import('./parca_kabuk.mjs')).parcaKabuk(pg); pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(`http://localhost:${port}/index.html`); await pg.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await pg.evaluate(v => { const e = document.getElementById('iv'); e.value = v; e.dispatchEvent(new Event('change')); }, iv); await pg.setInputFiles('#file', pdf); await pg.waitForSelector('.item'); await pg.click('#go');
  await pg.waitForFunction(() => { const it = document.querySelector('.item'); return it && (it.classList.contains('done') || it.classList.contains('err')); }, null, { timeout: 280000 });
  const r = await pg.evaluate(async () => { const it = window.__items()[0]; let b64 = null; if (it.blob) { const u8 = new Uint8Array(await it.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); b64 = btoa(s); } return { b64, note: (it.el.querySelector('.iw') || {}).textContent || '', all: it.el.textContent }; });
  await pg.close(); return r;
};
const textOf = b64 => { const buf = Buffer.from(b64, 'base64'); let out = ''; let p = 0; while (p < buf.length - 30) { if (buf.readUInt32LE(p) === 0x04034b50) { const m = buf.readUInt16LE(p + 8), cs = buf.readUInt32LE(p + 18), nl = buf.readUInt16LE(p + 26), xl = buf.readUInt16LE(p + 28), name = buf.toString('utf8', p + 30, p + 30 + nl), ds = p + 30 + nl + xl; if (/\.xhtml$/.test(name) && cs) { const d = buf.subarray(ds, ds + cs); out += (m === 8 ? zlib.inflateRawSync(d) : d).toString('utf8'); } p = ds + cs; } else p++; } return out; };
const pg = await br.newPage(); pg.on('pageerror', e => errs.push(String(e)));
await pg.goto(`http://localhost:${port}/index.html`); await pg.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
await pg.evaluate(() => { const e = document.getElementById('iv'); e.value = 'on'; e.dispatchEvent(new Event('change')); });
await pg.setInputFiles('#file', pdf); await pg.waitForSelector('.item'); await pg.click('#go');
await pg.waitForFunction(() => !document.getElementById('skipiv').classList.contains('hide'), null, { timeout: 120000 });
await pg.click('#skipiv');
await pg.waitForFunction(() => { const it = document.querySelector('.item'); return it && (it.classList.contains('done') || it.classList.contains('err')); }, null, { timeout: 200000 });
const r = await pg.evaluate(() => ({ done: document.querySelector('.item').classList.contains('done'), txt: document.body.innerText, hidden: document.getElementById('skipiv').classList.contains('hide'), dgt: document.querySelector('.dgt').value }));
const chk = (c, m) => { if (!c) { console.log('HATA:', m); fail = 1; } };
if (process.env.SHOW) console.log(r.dgt.slice(0, 3000)); chk(r.done, 'donusum bitmedi (hata verdi)'); chk(/erken bitirildi/.test(r.txt) || /Görüntü doğrulama/.test(r.txt), 'sonuc notu yok'); chk(r.hidden, 'dugme gizlenmedi'); for (const k of ['KALİTE ÖLÇÜTÜ', 'FONT/UNICODE', 'KAYNAK PDF ↔ EPUB', 'ÖZET', 'Kelime eşleşme oranı', 'KONTROL EDİLEMEYENLER']) chk(r.dgt.includes(k), 'rapor bolumu yok: ' + k); chk(errs.length === 0, 'sayfa hatasi: ' + errs[0]);
await br.close(); srv.close();
console.log(fail ? 'DOGRULAMAYI BITIR (UI): BASARISIZ' : 'DOGRULAMAYI BITIR (UI): TAMAM (dugme gorunur, tiklaninca donusum kalanini atlayip tamamlandi)'); process.exit(fail);
