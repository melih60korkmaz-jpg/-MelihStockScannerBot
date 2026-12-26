// Arayuz davranisi: tema (secim kalici, yumusak gecis), kitaplik (yeniden acilista kalir, detay, silme), hareket azaltma, animasyon ozellikleri, ilerleme gercekligi
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../../docs/pdf2epub'), pdf = process.argv[2];
const MT = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MT[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
const url = `http://localhost:${srv.address().port}/index.html`, bad = [], info = [];
const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 393, height: 852 }, colorScheme: 'light' }); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
const ready = async () => { await pg.waitForFunction(() => window.__ready === true); };
await pg.goto(url); await ready();
const bg = () => pg.evaluate(() => getComputedStyle(document.body).backgroundColor);
const rgb = s => s.match(/\d+/g).map(Number);
// 1) tema: acik varsayilan krem; koyu secimi kalici; otomatik sistem temasini izler
const lightBg = rgb(await bg()); if (Math.abs(lightBg[0] - 250) > 2 || Math.abs(lightBg[1] - 249) > 2 || Math.abs(lightBg[2] - 245) > 2) bad.push('acik tema arka plani krem (#FAF9F5) degil: ' + lightBg);
await pg.click('#themeBtn'); await pg.waitForTimeout(80); const mid = await pg.evaluate(() => document.documentElement.classList.contains('tt')); if (!mid) bad.push('tema gecisi icin yumusak gecis sinifi yok');
await pg.waitForTimeout(600); const darkBg = rgb(await bg()); if (darkBg[1] > 40) bad.push('koyu tema arka plani cok acik: ' + darkBg);
await pg.reload(); await ready(); if ((await pg.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') bad.push('tema secimi yeniden acilista korunmadi');
await pg.click('#tab-set'); await pg.click('[data-th=auto]'); await pg.waitForTimeout(500); if (await pg.evaluate(() => document.documentElement.hasAttribute('data-theme'))) bad.push('Otomatik secimi data-theme kaldirmadi');
await pg.emulateMedia({ colorScheme: 'dark' }); await pg.waitForTimeout(500); if (rgb(await bg())[1] > 40) bad.push('Otomatik tema sistem koyu temasini izlemiyor');
await pg.emulateMedia({ colorScheme: 'light' });
// 2) bos kitaplik durumu
await pg.click('#tab-lib'); await pg.waitForSelector('#libEmpty:not(.hide)', { timeout: 3000 }).catch(() => bad.push('bos kitaplik durumu gorunmuyor'));
// 3) donusturme: gercek ilerleme (yuzde artar, cubukla ayni), animasyonlar yalniz transform/opacity, kare suresi
await pg.click('#tab-home'); await pg.setInputFiles('#file', pdf); await pg.waitForSelector('.item');
await pg.evaluate(() => { window.__fr = []; let t = performance.now(); const f = n => { window.__fr.push(n - t); t = n; requestAnimationFrame(f); }; requestAnimationFrame(f); });
await pg.click('#go'); const pcts = []; let animProps = new Set();
for (let k = 0; k < 600; k++) {
  const st = await pg.evaluate(() => { const it = document.querySelector('.item'); const props = []; for (const a of document.getAnimations()) { try { for (const kf of a.effect.getKeyframes()) for (const p of Object.keys(kf)) if (!['offset', 'easing', 'composite', 'computedOffset'].includes(p)) props.push(p); } catch { /* yok say */ } } return { p: document.querySelector('.item .pr').value, t: document.querySelector('.item .pct').textContent, d: it.classList.contains('done'), e: it.classList.contains('err'), props }; });
  st.props.forEach(p => animProps.add(p));
  if (st.d || st.e) { if (st.e) bad.push('donusturme hata verdi'); break; }
  if (!pcts.length || pcts[pcts.length - 1].t !== st.t) pcts.push(st); await pg.waitForTimeout(40);
}
const nums = pcts.map(x => +x.t.replace('%', ''));
if (!nums.every((v, i) => i === 0 || v >= nums[i - 1])) bad.push('yuzde geri gidiyor: ' + nums.join(','));
if (!pcts.every(x => Math.abs(+x.t.replace('%', '') - Math.round(100 * x.p)) <= 1)) bad.push('gosterilen yuzde ilerleme cubuguyla ayni degil');
if (nums.some(x => +String(x).replace('%', '') >= 100)) bad.push('is bitmeden %100 gosterildi');
if (new Set(nums).size < 3) bad.push('ilerleme adimlari gozlenemedi: ' + nums.join(','));
const fr = await pg.evaluate(() => window.__fr.slice(5)); info.push(`ilerleme ${nums.slice(0, 4).join(',')}...${nums.slice(-2).join(',')}; kare ${fr.length}, ort ${(fr.reduce((a, b) => a + b, 0) / fr.length).toFixed(1)} ms, 100 ms ustu: ${fr.filter(x => x > 100).length}; animasyon ozellikleri: ${[...animProps].join(',')}`);
await pg.waitForFunction(() => document.querySelector('.item.done'), null, { timeout: 200000 }); await pg.waitForTimeout(500);
if (await pg.isHidden('.item .burst') || await pg.isHidden('.item .share')) bad.push('basari ekrani/paylasim dugmesi gorunmuyor');
const heavy = [...animProps].filter(p => !['opacity', 'transform', 'strokeDashoffset', 'visibility', 'offset', 'rotate', 'scale', 'translate'].includes(p)); if (heavy.length) bad.push('transform/opacity disi animasyon ozellikleri: ' + heavy.join(','));
// 4) kitaplik: kayit, yeniden acilista kalir, detay, silme
await pg.click('#tab-lib'); await pg.waitForSelector('.bcard'); if ((await pg.$$('.bcard')).length !== 1) bad.push('kitaplikta 1 kitap beklenir');
await pg.reload(); await ready(); await pg.click('#tab-lib'); await pg.waitForSelector('.bcard', { timeout: 5000 }).catch(() => bad.push('kitaplik yeniden acilista bos'));
await pg.click('.bcard'); await pg.waitForSelector('#v-book:not(.hide)'); const bt = await pg.textContent('#bkTitle'); if (!bt || !bt.trim()) bad.push('kitap detayinda baslik yok');
await pg.click('#bkRen'); await pg.fill('#bkName', 'Yeni Ad Denemesi'); await pg.click('#bkRenOk'); if ((await pg.textContent('#bkTitle')) !== 'Yeni Ad Denemesi') bad.push('kitap adi duzenlenemedi');
await pg.click('#bookBack'); await pg.click('#tab-lib'); await pg.waitForSelector('.bcard'); if (!(await pg.textContent('.bcard .bt')).includes('Yeni Ad')) bad.push('yeni ad kitapliga yansimadi');
await pg.click('.bcard'); await pg.waitForSelector('#v-book:not(.hide)');
const blobOk = await pg.evaluate(async () => { const db = await new Promise(r => { const q = indexedDB.open('pdf2epub-lib', 1); q.onsuccess = () => r(q.result); }); const all = await new Promise(r => { const q = db.transaction('books').objectStore('books').getAll(); q.onsuccess = () => r(q.result); }); const b = all[0]; const u8 = new Uint8Array(await b.blob.arrayBuffer()); return u8[0] === 0x50 && u8[1] === 0x4b && b.blob.size > 1000; }); if (!blobOk) bad.push('kitaplikta saklanan EPUB gecerli bir zip degil');
await pg.click('#bkDel'); await pg.click('#bkDel'); await pg.waitForSelector('#v-lib:not(.hide)'); await pg.waitForTimeout(300); if ((await pg.$$('.bcard')).length !== 0) bad.push('silinen kitap kitaplikta duruyor');
// 4b) okuma duzeni onizlemesi ve yogunluk: secim onizlemeyi degistirir, kalici
await pg.click('#tab-set'); const sd1 = await pg.getAttribute('#layPrev', 'srcdoc'); if (!sd1 || !sd1.includes('font-size:.74em')) bad.push('onizleme normal yogunlugu gostermiyor');
await pg.selectOption('#dens', 'yogun'); await pg.waitForTimeout(300); const sd2 = await pg.getAttribute('#layPrev', 'srcdoc'); if (!sd2 || !sd2.includes('font-size:.68em')) bad.push('yogunluk secimi onizlemeyi degistirmedi');
await pg.reload(); await ready(); if ((await pg.evaluate(() => document.getElementById('dens').value)) !== 'yogun') bad.push('yogunluk secimi kalici degil');
// 5) hareket azaltma
const ctx2 = await br.newContext({ viewport: { width: 393, height: 852 }, reducedMotion: 'reduce' }); const p2 = await ctx2.newPage(); await p2.goto(url); await p2.waitForFunction(() => window.__ready === true);
const rm = await p2.evaluate(() => ({ hero: getComputedStyle(document.querySelector('.hero-ill')).animationName, splash: !document.getElementById('splash') ? 'yok' : getComputedStyle(document.getElementById('splash')).display }));
if (rm.hero !== 'none' || !(rm.splash === 'none' || rm.splash === 'yok')) bad.push('hareket azaltma tercihi uygulanmiyor: ' + JSON.stringify(rm));
if (errs.length) bad.push('sayfa hatasi: ' + errs.slice(0, 2).join(' | '));
await br.close(); srv.close(); info.forEach(i => console.log('  ' + i));
console.log(bad.length ? 'ARAYUZ DAVRANISI: FARK VAR\n  ' + bad.join('\n  ') : 'ARAYUZ DAVRANISI: TAMAM (tema kalici ve yumusak, bos/dolu kitaplik, silme, gercek ilerleme, hafif animasyon ozellikleri, hareket azaltma)'); process.exit(bad.length ? 1 : 0);
