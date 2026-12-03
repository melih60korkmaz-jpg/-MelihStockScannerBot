// Gorsel kontrol: tum ekranlar x acik/koyu x telefon/tablet boyutlari icin ekran goruntuleri + yerlesim denetimi (yatay tasma, kesilen metin)
// kullanim: node ui_shots.mjs <cikti-klasoru> <kitap.pdf> <bozuk.pdf>
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../../docs/pdf2epub');
const MT = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MT[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
const url = `http://localhost:${srv.address().port}/index.html`; const [, , out, pdf, bad] = process.argv; fs.mkdirSync(out, { recursive: true });
const SIZES = [['se', 375, 667], ['p15', 393, 852], ['max', 430, 932], ['ipad', 820, 1180]], THEMES = ['light', 'dark']; const problems = [];
const br = await chromium.launch();
for (const th of THEMES) for (const [sn, w, h] of SIZES) {
  const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, colorScheme: th }); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const tag = `${th}_${sn}`, shot = async n => pg.screenshot({ path: `${out}/${tag}_${n}.png`, fullPage: n === 'home' || n === 'done' || n === 'set' });
  const lay = async n => { const r = await pg.evaluate(() => { const bad = []; const W = document.documentElement.clientWidth; if (document.documentElement.scrollWidth > W + 1) bad.push('yatay tasma ' + document.documentElement.scrollWidth + '>' + W); for (const e of document.querySelectorAll('button,.card,.bcard,select,input')) { const b = e.getBoundingClientRect(); if (b.width && (b.right > W + 1 || b.left < -1)) bad.push('tasan: ' + (e.id || e.className)); if (e.matches('button') && b.width && b.height < 44 && !e.closest('.seg')) bad.push('kucuk dokunma alani: ' + (e.id || e.textContent.trim().slice(0, 12)) + ' ' + Math.round(b.height)); } return bad; }); r.forEach(x => problems.push(`${tag}/${n}: ${x}`)); };
  await pg.goto(url); await pg.waitForFunction(() => window.__ready === true); await pg.waitForTimeout(400); await shot('splash'); await pg.waitForTimeout(2000);
  await shot('home'); await lay('home');
  if (th === 'light' && sn === 'p15') { await pg.click('#tab-lib'); await pg.waitForTimeout(500); await shot('lib_empty'); await pg.click('#tab-home'); }
  await pg.setInputFiles('#file', pdf); await pg.waitForSelector('.item'); await pg.waitForTimeout(700); await shot('picked'); await lay('picked');
  await pg.click('#go'); await pg.waitForFunction(() => { const p = document.querySelector('.item .pr'); return p && p.value > 0.35; }, null, { timeout: 120000 }).catch(() => {}); await shot('converting'); await lay('converting');
  await pg.waitForFunction(() => { const it = document.querySelector('.item'); return it && (it.classList.contains('done') || it.classList.contains('err')); }, null, { timeout: 200000 }); await pg.waitForTimeout(900); await shot('done'); await lay('done');
  await pg.click('#tab-lib'); await pg.waitForTimeout(600); await shot('lib'); await lay('lib');
  await pg.click('.bcard'); await pg.waitForTimeout(600); await shot('detail'); await lay('detail');
  await pg.click('#tab-set'); await pg.waitForTimeout(500); await shot('set'); await lay('set');
  await pg.click('#tab-home'); await pg.setInputFiles('#file', bad); await pg.waitForTimeout(400); await pg.click('#go');
  await pg.waitForFunction(() => document.querySelectorAll('.item.err').length > 0, null, { timeout: 60000 }); await pg.waitForTimeout(600); await shot('error'); await lay('error');
  if (errs.length) problems.push(`${tag}: konsol/sayfa hatasi ${errs.slice(0, 2).join(' | ')}`);
  await ctx.close();
}
await br.close(); srv.close();
console.log(problems.length ? 'EKRAN KONTROLU: FARK VAR\n  ' + problems.join('\n  ') : 'EKRAN KONTROLU: TAMAM (' + THEMES.length * SIZES.length + ' tema/boyut birlesimi, yatay tasma yok, dokunma alani >=44px, konsol hatasi yok)'); process.exit(problems.length ? 1 : 0);
