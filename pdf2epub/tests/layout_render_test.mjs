// Okuma duzeni olcumu (Chromium'da sayfalanmis gorunum EMULASYONU; Apple Books'un kendisi degildir).
// kullanim: node layout_render_test.mjs <acilmis-epub-klasoru> [--json]
// Her ekran boyutu ve yazi buyuklugu icin: sayfadaki satir sayisi, satir basina karakter, yan bosluk %, satir araligi, tasma, paragraf bosluklari
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const dir = path.resolve(process.argv[2]), oebps = fs.existsSync(path.join(dir, 'OEBPS')) ? path.join(dir, 'OEBPS') : dir;
const chap = fs.readdirSync(oebps).filter(f => /^c\d+\.xhtml$/.test(f)).sort().map(f => path.join(oebps, f));
const SCREENS = [['iPhone SE', 375, 667], ['iPhone 15', 393, 852], ['iPhone Pro Max', 430, 932], ['iPad', 820, 1180], ['iPad yatay', 1180, 820]];
const SCALES = [1, 1.25, 1.5];
const CHROME = 110;   // Books ust/alt cubuklari icin varsayilan tahmin (px); olcum emulasyondur
const BASE = 17;      // Books varsayilan govde puntosu yaklasik 17px (tahmin)
const br = await chromium.launch(); const rows = []; let fail = 0;
for (const [name, w, h] of SCREENS) for (const sc of SCALES) {
  const pg = await br.newPage({ viewport: { width: w, height: h } });
  await pg.goto('file://' + chap.find(f => fs.readFileSync(f, 'utf8').replace(/<[^>]+>/g, '').trim().length > 3000) || chap[0]);
  await pg.addStyleTag({ content: `html{font-size:${BASE * sc}px !important;height:${h - CHROME}px;column-width:${w}px;column-gap:0;column-fill:auto;overflow:hidden}` });
  const r = await pg.evaluate(({ w, h, CHROME }) => {
    const body = document.body, cs = getComputedStyle(body), fs = parseFloat(cs.fontSize), lh = parseFloat(cs.lineHeight) || fs * 1.2;
    const vis = []; const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT); let n; const tops = new Set(); let chars = 0, lines = new Map();
    while ((n = walker.nextNode())) { if (!n.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(n);
      for (const rc of rg.getClientRects()) { if (rc.width < 1 || rc.left < 0 || rc.left >= w || rc.top < 0 || rc.bottom > h - CHROME) continue; const k = Math.round(rc.top / 2); lines.set(k, (lines.get(k) || 0) + rc.width); } }
    const widths = [...lines.values()].sort((a, b) => b - a); const textW = widths[Math.floor(widths.length * 0.2)] || 0;   // dolu satir genisligi (ust %20)
    const bs = body.getBoundingClientRect(), pad = parseFloat(cs.paddingLeft) + parseFloat(cs.marginLeft || 0);
    const ps = [...document.querySelectorAll('p')].slice(0, 6).map(p => ({ mb: parseFloat(getComputedStyle(p).marginBottom), ti: parseFloat(getComputedStyle(p).textIndent) / parseFloat(getComputedStyle(p).fontSize) }));
    const sideLeft = bs.left + parseFloat(cs.paddingLeft);
    return { lines: lines.size, fontPx: fs, lineHeightRatio: +(lh / fs).toFixed(2), sidePct: +(100 * sideLeft / w).toFixed(1), textWidthPx: Math.round(textW), charsPerLine: Math.round(textW / (fs * 0.5)), letterSpacing: cs.letterSpacing, overflowX: document.documentElement.scrollWidth > w * 40, paraGap: ps.length ? Math.max(...ps.map(p => p.mb)) : 0, paraIndent: ps.length ? Math.max(...ps.map(p => p.ti)) : 0 };
  }, { w, h, CHROME });
  rows.push({ ekran: name, w, h, yaziOlcegi: sc, ...r }); await pg.close();
}
await br.close();
for (const r of rows) console.log(`${r.ekran.padEnd(15)} ${String(r.w).padStart(4)}x${String(r.h).padEnd(4)} yazı %${String(r.yaziOlcegi * 100).padEnd(3)} punto ${r.fontPx.toFixed(1)}px | sayfada ${String(r.lines).padStart(2)} satır | ~${String(r.charsPerLine).padStart(2)} kar/satır | satır aralığı ${r.lineHeightRatio} | yan boşluk %${r.sidePct} | harf aralığı ${r.letterSpacing} | paragraf boşluğu ${r.paraGap}px`);
if (process.argv.includes('--json')) fs.writeFileSync('/tmp/layout_rows.json', JSON.stringify(rows));
// --- olcute dayali kontroller (yalniz --check ile): okuma duzeni hedefleri
if (process.argv.includes('--check')) {
  const PR = (process.argv.find(a => a.startsWith('--profil=')) || '--profil=dengeli').slice(9);
  const LH = PR === 'siki' ? [1.2, 1.4] : [1.45, 1.55], SIDE = PR === 'siki' ? [2, 6.5] : [4.5, 7.5];
  const bad = [];
  for (const r of rows) {
    const ph = r.w < 700, tag = `${r.ekran} %${r.yaziOlcegi * 100}`;
    if (r.lineHeightRatio < LH[0] || r.lineHeightRatio > LH[1]) bad.push(`${tag}: satir araligi ${r.lineHeightRatio} (${LH.join('-')} disinda)`);
    if (r.w < 1000 && (r.sidePct < SIDE[0] || r.sidePct > SIDE[1])) bad.push(`${tag}: yan bosluk %${r.sidePct} (%${SIDE.join('-')} disinda)`);
    if (!/^(normal|0px|0\.\d+px)$/.test(r.letterSpacing)) { const px = parseFloat(r.letterSpacing); if (!(px / r.fontPx <= 0.0205)) bad.push(`${tag}: harf araligi ${r.letterSpacing} (>0.02em)`); }
    if (r.paraGap <= 0 && !(PR === 'siki' && r.paraIndent >= 1.4)) bad.push(`${tag}: paragraflar arasi bosluk ya da girinti yok`);
    if (Math.abs(r.fontPx - 17 * r.yaziOlcegi) > 0.1) bad.push(`${tag}: yazi boyutu kullanici olcegini izlemiyor (${r.fontPx}px)`);
    if (r.charsPerLine > 100) bad.push(`${tag}: satir cok uzun (${r.charsPerLine} karakter)`);
    if (r.lines < 4) bad.push(`${tag}: sayfada neredeyse hic satir yok`);
  }
  console.log(bad.length ? 'OKUMA DUZENI: FARK VAR\n  ' + bad.join('\n  ') : 'OKUMA DUZENI (' + PR + '): TAMAM (' + rows.length + ' ekran/yazi boyutu birlesimi)');
  process.exit(bad.length ? 1 : 0);
}
process.exit(0);
