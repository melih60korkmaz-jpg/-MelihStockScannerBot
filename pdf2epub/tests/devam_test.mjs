// Kaldigi yerden devam: telefondaki tek dosyalik surum + kabuk mantigi (src/islem.ts, gercek SQLite) Chromium'da calisir. Okuma ortasinda sayfa oldurulur (WebView kapanmasi gibi), veritabani kapatilip yeniden acilir, "Devam et" denir.
// Beklenen: okunmus sayfalar yeniden okunmaz, sonuc hic kesilmemis donusumle birebir ayni. node --experimental-strip-types devam_test.mjs kitap.pdf [kac_sayfada_kes]
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite'; import { IslemDeposu } from '../../pdf2epub-expo/src/islem.ts'; import { decodeBase64 } from '../../pdf2epub-expo/src/bridge.ts';
import { parcaDeposu, parcaKabuk } from './parca_kabuk.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), here = path.dirname(fileURLToPath(import.meta.url)), APP = path.join(here, '../../pdf2epub-expo/assets/converter.html'), pdf = process.argv[2], KES = +(process.argv[3] || 2);
const srv = http.createServer((q, s) => { if (/ocr\/|trgenis/.test(q.url)) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); fs.createReadStream(APP).pipe(s); }).listen(0); await new Promise(r => srv.on('listening', r));
const url = `http://localhost:${srv.address().port}/`, W = fs.mkdtempSync(path.join(os.tmpdir(), 'devam-')), br = await chromium.launch(), errs = [];
function kabuk() {   // App.tsx'teki makeKaynak / depoAl karsiligi
  const d = new DatabaseSync(path.join(W, 'is.db')), db = { async execAsync(s) { d.exec(s); }, async runAsync(s, ...p) { return d.prepare(s).run(...p); }, async getFirstAsync(s, ...p) { return d.prepare(s).get(...p) ?? null; }, async getAllAsync(s, ...p) { return d.prepare(s).all(...p); } }, f = id => path.join(W, id + '.pdf');
  const k = { async basla(id) { fs.writeFileSync(f(id) + '.part', ''); this.id = id; }, async yaz(b) { fs.appendFileSync(f(this.id) + '.part', b); }, async bitir(id) { fs.renameSync(f(id) + '.part', f(id)); return f(id); }, async boyut(id) { return fs.existsSync(f(id)) ? fs.statSync(f(id)).size : -1; }, async oku(id, o, n) { return new Uint8Array(fs.readFileSync(f(id)).subarray(o, o + n)); }, async sil(id) { fs.rmSync(f(id), { force: true }); fs.rmSync(f(id) + '.part', { force: true }); } };
  return { d, depo: new IslemDeposu(db, k, decodeBase64) };
}
async function sayfaAc(K, say) {
  const pg = await br.newPage(); pg.on('pageerror', e => errs.push(String(e))); let q = Promise.resolve();
  if (!K) await parcaKabuk(pg); const PD = parcaDeposu();
  if (K) { await pg.exposeFunction('__gonder', s => { const m = JSON.parse(s); if (!m.t.startsWith('is-') && m.t !== 'parca') return; q = q.then(async () => { let ok = true, v = null, h = ''; try { v = m.t === 'parca' ? await PD.handle(m) : await K.depo.handle(m); if (m.t === 'is-sayfa') say.n++; } catch (e) { ok = false; h = String(e.message); } await pg.evaluate(a => window.__nativeAck(...a), [m.id, ok, h, v]).catch(() => {}); }); });
    await pg.addInitScript(() => { window.ReactNativeWebView = { postMessage: s => window.__gonder(s) }; }); }
  await pg.goto(url); await pg.waitForFunction(() => window.__ready === true, null, { timeout: 30000 }); return pg;
}
const basla = async pg => { await pg.evaluate(() => { const e = document.getElementById('iv'); e.value = 'on'; e.dispatchEvent(new Event('change')); }); await pg.setInputFiles('#file', pdf); await pg.waitForSelector('.item'); await pg.click('#go'); };
const bitir = async pg => { await pg.waitForFunction(() => { const it = document.querySelector('.item'); return it && (it.classList.contains('done') || it.classList.contains('err')); }, null, { timeout: 280000 }); return pg.evaluate(async () => { const it = window.__items()[0]; let s = ''; if (it.blob) { const u = new Uint8Array(await it.blob.arrayBuffer()); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); } return { b: btoa(s), rapor: it.el.querySelector('.dgt').value, hal: it.el.querySelector('.ist').textContent }; }); };
const metin = b64 => { const b = Buffer.from(b64, 'base64'); let o = '', p = 0; while (p < b.length - 30 && b.readUInt32LE(p) === 0x04034b50) { const m = b.readUInt16LE(p + 8), cs = b.readUInt32LE(p + 18), nl = b.readUInt16LE(p + 26), ds = p + 30 + nl + b.readUInt16LE(p + 28), n = b.toString('utf8', p + 30, p + 30 + nl); if (/c\d+\.xhtml$/.test(n)) { const x = b.subarray(ds, ds + cs); o += (m === 8 ? zlib.inflateRawSync(x) : x).toString('utf8'); } p = ds + cs; } return o; };
let fail = 0; const chk = (c, m) => { if (!c) { console.log('HATA:', m); fail = 1; } };
const duz = (async () => { const pg = await sayfaAc(null); await basla(pg); const r = await bitir(pg); await pg.close(); return r; })();   // kesintisiz karsilastirma
let K = kabuk(); await K.depo.kur(); const s1 = { n: 0 }; let pg = await sayfaAc(K, s1); await basla(pg);
for (let k = 0; k < 2400 && (s1.n < KES || !fs.readdirSync(W).some(f => /\.pdf$/.test(f))); k++) await new Promise(r => setTimeout(r, 50));
await pg.close({ runBeforeUnload: false }); await new Promise(r => setTimeout(r, 300)); await K.depo.coktu(); K.d.close();
K = kabuk(); await K.depo.kur(); const once = K.d.prepare("SELECT COUNT(*) c FROM sayfa WHERE dil = 'tur'").get().c, s2 = { n: 0 }; pg = await sayfaAc(K, s2); await pg.waitForSelector('.devam');
chk(/Yarım kalan/.test(await pg.textContent('#yarim')) && once >= KES, 'yarim kalan karti: ' + await pg.textContent('#yarim'));
await pg.click('.devam'); await pg.waitForSelector('.item'); if (process.env.ARKAPLAN) { await pg.evaluate(() => window.__arkaplan(true)); await new Promise(r => setTimeout(r, 9000)); const a = s2.n; await new Promise(r => setTimeout(r, 4000)); chk(s2.n === a, 'arka planda yeni sayfa okundu'); await pg.evaluate(() => window.__arkaplan(false)); }
const r2 = await bitir(pg), r1 = await duz, h = /yeni okunan sayfa=(\d+), kayıttan alınan=(\d+)/.exec(r2.rapor) || [];
await pg.waitForFunction(() => document.getElementById('cancel').classList.contains('hide')); const kalan = await K.depo.liste(), top = K.d.prepare("SELECT COUNT(*) c FROM sayfa WHERE dil = 'tur'").get().c;
chk(metin(r1.b).length > 200 && metin(r1.b) === metin(r2.b), 'metin kesintisiz donusumden farkli ' + metin(r1.b).length + '/' + metin(r2.b).length + ' ' + r2.hal);
chk(+h[2] >= once && +h[1] === top - once, `yeniden okuma: once ${once}, kayittan ${h[2]}, yeni ${h[1]}, toplam ${top}`); chk(kalan.length === 0, 'is bitti ama listede'); chk(!fs.readdirSync(W).some(f => /pdf$/.test(f)), 'PDF kopyasi silinmedi'); chk(!errs.length, 'sayfa hatasi ' + errs[0]);
console.log((r1.rapor.match(/== OKUMA HIZI[^]*?(?=\n\n|$)/) || [''])[0]); await br.close(); srv.close(); fs.rmSync(W, { recursive: true, force: true });
console.log(fail ? 'DEVAM: BASARISIZ' : `DEVAM: TAMAM (${once} sayfa okunduktan sonra kapandi; kayittan ${h[2]}, yeni ${h[1]}; metin kesintisiz donusumle birebir ayni)`); process.exit(fail);
