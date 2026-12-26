// Gercek Chromium'da uygulamanin "Sayfa goruntusuyle dogrula" ayari: mkgoruntu.py PDF'inde yazi tipinin kod eslemesi bozuk (kod 'q' ekranda 'm' gorunur).
// Beklenen: ayar kapaliyken metin AYNEN kalir ("qutlu"), acikken sayfa goruntusu cihaz ici OCR ile okunur ve "Şemalarınızı" olur; baska kelime bozulmaz.
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import zlib from 'node:zlib';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../../docs/pdf2epub');
const MT = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.gz': 'application/octet-stream' };
const APP = process.env.APP_HTML ? path.join(here, '../../pdf2epub-expo/assets/converter.html') : null;   // APP_HTML=1: telefondaki tek dosyalik surum (OCR paketi icine gomulu) denenir
const istenen = new Set();
const srv = http.createServer((q, s) => { if (APP && /ocr\/|trgenis/.test(q.url)) { s.writeHead(404); s.end(); return; } if (APP && /^\/(index\.html)?(\?.*)?$/.test(q.url)) { s.writeHead(200, { 'content-type': MT['.html'] }); fs.createReadStream(APP).pipe(s); return; } const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MT[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
await new Promise(r => srv.on('listening', r));
const port = srv.address().port, pdf = process.argv[2];
const br = await chromium.launch(), errs = []; let fail = 0;
const run = async iv => {
  const pg = await br.newPage(); if (APP) await (await import('./parca_kabuk.mjs')).parcaKabuk(pg, istenen); pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(`http://localhost:${port}/index.html`); await pg.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await pg.evaluate(v => { const e = document.getElementById('iv'); e.value = v; e.dispatchEvent(new Event('change')); }, iv); await pg.setInputFiles('#file', pdf); await pg.waitForSelector('.item'); await pg.click('#go');
  await pg.waitForFunction(() => { const it = document.querySelector('.item'); return it && (it.classList.contains('done') || it.classList.contains('err')); }, null, { timeout: 280000 });
  const r = await pg.evaluate(async () => { const it = window.__items()[0]; let b64 = null; if (it.blob) { const u8 = new Uint8Array(await it.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); b64 = btoa(s); } return { b64, note: (it.el.querySelector('.iw') || {}).textContent || '', all: it.el.textContent }; });
  await pg.close(); return r;
};
const textOf = b64 => { const buf = Buffer.from(b64, 'base64'); let out = ''; let p = 0; while (p < buf.length - 30) { if (buf.readUInt32LE(p) === 0x04034b50) { const m = buf.readUInt16LE(p + 8), cs = buf.readUInt32LE(p + 18), nl = buf.readUInt16LE(p + 26), xl = buf.readUInt16LE(p + 28), name = buf.toString('utf8', p + 30, p + 30 + nl), ds = p + 30 + nl + xl; if (/\.xhtml$/.test(name) && cs) { const d = buf.subarray(ds, ds + cs); out += (m === 8 ? zlib.inflateRawSync(d) : d).toString('utf8'); } p = ds + cs; } else p++; } return out; };
if (process.env.YUNANCA) {   // mkyunanca.py: goruntude Yunanca, katmanda harf karmasasi
  const q = await run('on'), t = textOf(q.b64), iyi = /anlamına gelen (λόγος|AqE7w) kelimesi/.test(t) && /kullanılan διαλεκτική sözcüğü eskidir/.test(t) && /Bu yüzden onların yaptıklarından bile utanmayın\./.test(t) && !errs.length;
  await br.close(); srv.close(); console.log(iyi ? 'YUNANCA (UI): TAMAM (cihaz ici ikinci okuma, Turkce metin degismedi)' : 'YUNANCA (UI): BASARISIZ ' + errs[0] + ' ' + t.slice(0, 900)); process.exit(iyi ? 0 : 1);
}
const off = await run('off'), on = await run('on');
const tOff = textOf(off.b64), tOn = textOf(on.b64);
const chk = (c, m) => { if (!c) { console.log('HATA:', m); fail = 1; } };
chk(/dewiştirmek/.test(tOff) && /qutlu/.test(tOff), 'ayar kapaliyken metin degisti: ' + tOff.match(/Hayatınızı[^<]*/));
chk(/değiştirmek ve mutlu olmak/.test(tOn), 'ayar aciksa goruntuden duzelmedi: ' + (tOn.match(/Hayatınızı[^<]*/) || ['yok']) + ' | ' + on.all.slice(250, 1200));
chk(/Bu yüzden onların yaptıklarınızdan bile utanmayın\./.test(tOn) && /Kendinizi eleştirmek yerine anlamaya çalışın\./.test(tOn), 'dogru cumleler bozuldu');
chk(/Görüntü doğrulama:/.test(on.all), 'sonuc notu yok: ' + on.all.slice(250, 1200));
chk(errs.length === 0, 'sayfa hatasi: ' + errs[0]);
if (APP) chk(['trgenis', 'lib', 'worker', 'lang'].every(x => istenen.has(x)), 'uygulama parcalari istemedi: ' + [...istenen]);
await br.close(); srv.close();
console.log(fail ? 'GORUNTU DOGRULAMA (UI): BASARISIZ' : 'GORUNTU DOGRULAMA (UI): TAMAM (kapaliyken degismez; aciksa cihaz ici OCR ile "qutlu" -> "mutlu", "dewiştirmek" -> "değiştirmek"; dogru cumleler bozulmadi)'); process.exit(fail);
