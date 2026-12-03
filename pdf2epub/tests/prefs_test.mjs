// Arayuz: secilen ayarlar yeniden acilista korunur; "Klasik" secimi EPUB'un CSS'ine gercekten yansir; varsayilan "Dengeli"
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../../docs/pdf2epub'), pdf = process.argv[2];
const MT = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MT[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
const url = `http://localhost:${srv.address().port}/index.html`, bad = [];
const css = async (pg) => { const b64 = await pg.evaluate(async () => { const u8 = new Uint8Array(await window.__items()[0].blob.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); }); fs.writeFileSync('/tmp/prefs.epub', Buffer.from(b64, 'base64')); return execFileSync('python3', ['-c', "import zipfile;print(zipfile.ZipFile('/tmp/prefs.epub').read('OEBPS/style.css').decode())"]).toString(); };
const run = async pg => { await pg.click('#tab-home'); await pg.setInputFiles('#file', pdf); await pg.waitForSelector('.item'); await pg.click('#go'); await pg.waitForFunction(() => { const it = document.querySelector('.item'); return it && (it.classList.contains('done') || it.classList.contains('err')); }, null, { timeout: 200000 }); };
const br = await chromium.launch(); const ctx = await br.newContext(); let pg = await ctx.newPage();
await pg.goto(url); await pg.waitForFunction(() => window.__ready === true);
await pg.click('#tab-set');
const def = await pg.evaluate(() => ({ lay: document.getElementById('lay').value, opts: [...document.getElementById('lay').options].map(o => o.value) }));
if (def.lay !== 'siki' || !def.opts.includes('klasik') || !def.opts.includes('dengeli')) bad.push('varsayilan siki degil ya da dengeli/klasik secenegi yok: ' + JSON.stringify(def));
await run(pg); let c = await css(pg); if (!c.includes('line-height:1.35') || c.includes('letter-spacing')) bad.push('varsayilan EPUB siki CSS icermiyor');
await pg.click('#tab-set'); await pg.selectOption('#lay', 'dengeli'); await run(pg); c = await css(pg); if (!c.includes('letter-spacing:.01em')) bad.push('dengeli secimi CSS\'e yansimadi');
await pg.click('#tab-set'); await pg.selectOption('#lay', 'klasik'); await pg.selectOption('#q', { index: 0 }); await pg.selectOption('#rep', 'off');
await pg.reload(); await pg.waitForFunction(() => window.__ready === true); await pg.click('#tab-set');
const kept = await pg.evaluate(() => ({ lay: lay.value, q: q.selectedIndex, rep: rep.value }));
if (kept.lay !== 'klasik' || kept.q !== 0 || kept.rep !== 'off') bad.push('ayarlar yeniden acilista korunmadi: ' + JSON.stringify(kept));
await run(pg); c = await css(pg); if (c.includes('letter-spacing:.01em') || !c.includes('body{line-height:1.5;margin:0;padding:0 .2em}')) bad.push('klasik secimi EPUB CSS\'ine yansimadi');
// yeni (temiz) tarayici profili varsayilana doner
const pg2 = await (await br.newContext()).newPage(); await pg2.goto(url); await pg2.waitForFunction(() => window.__ready === true);
if ((await pg2.evaluate(() => lay.value)) !== 'siki') bad.push('temiz profilde varsayilan siki degil');
await br.close(); srv.close();
console.log(bad.length ? 'AYAR KALICILIGI / DUZEN SECIMI: FARK VAR\n  ' + bad.join('\n  ') : 'AYAR KALICILIGI / DUZEN SECIMI: TAMAM (varsayilan siki, dengeli ve klasik secilebilir, ayarlar korunuyor, EPUB CSS\'i secime uyuyor)'); process.exit(bad.length ? 1 : 0);
