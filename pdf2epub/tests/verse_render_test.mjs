// Siir duzeni render kontrolu (Chromium emulasyonu): her dize ayri satir, kitalar arasi bosluk, uzun dize sarinca girintili devam
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const dir = path.resolve(process.argv[2]), oebps = fs.existsSync(path.join(dir, 'OEBPS')) ? path.join(dir, 'OEBPS') : dir;
const f = fs.readdirSync(oebps).filter(x => /^c\d+\.xhtml$/.test(x)).sort().map(x => path.join(oebps, x)).find(x => fs.readFileSync(x, 'utf8').includes('class="v"'));
const br = await chromium.launch(); const bad = []; let n = 0;
for (const [w, h, sc] of [[375, 667, 1], [393, 852, 1.25], [430, 932, 1.5], [820, 1180, 1]]) {
  const pg = await br.newPage({ viewport: { width: w, height: h } }); await pg.goto('file://' + f);
  await pg.addStyleTag({ content: `html{font-size:${17 * sc}px !important}` });
  const r = await pg.evaluate(() => {
    const out = { lines: 0, merged: 0, gaps: [], hanging: 0, wrapped: 0, clipped: 0 };
    const ps = [...document.querySelectorAll('p.v')];
    ps.forEach((p, i) => {
      const spans = [...p.querySelectorAll('span.vl')]; let prevBottom = -1;
      for (const sp of spans) {
        out.lines++; const rc = sp.getBoundingClientRect(); if (getComputedStyle(sp).display !== 'block') out.merged++;
        if (prevBottom >= 0 && rc.top < prevBottom - 1) out.merged++; prevBottom = rc.bottom;
        if (rc.right > innerWidth + 1) out.clipped++;
        const range = document.createRange(); range.selectNodeContents(sp); const rects = [...range.getClientRects()]; const tops = [...new Set(rects.map(x => Math.round(x.top)))];
        if (tops.length > 1) { out.wrapped++; const firstL = Math.min(...rects.filter(x => Math.round(x.top) === tops[0]).map(x => x.left)), nextL = Math.min(...rects.filter(x => Math.round(x.top) === tops[1]).map(x => x.left)); if (nextL > firstL + 2) out.hanging++; }
      }
      const nx = ps[i + 1]; if (nx && nx.previousElementSibling === p) { const a = p.getBoundingClientRect(), b = nx.getBoundingClientRect(); out.gaps.push(Math.round(b.top - a.bottom)); }
    });
    return out;
  });
  n++; const tag = `${w}x${h} %${sc * 100}`;
  if (r.merged) bad.push(`${tag}: ${r.merged} dize alt alta degil`);
  if (r.clipped) bad.push(`${tag}: ${r.clipped} dize ekran disina tasiyor`);
  if (r.gaps.length && Math.min(...r.gaps) <= 2) bad.push(`${tag}: kitalar arasinda bosluk yok (${r.gaps})`);
  if (r.wrapped !== r.hanging) bad.push(`${tag}: sarilan ${r.wrapped} dizenin ${r.wrapped - r.hanging} tanesinde girintili devam yok`);
  console.log(`${tag}: ${r.lines} dize, sarilan ${r.wrapped} (girintili devam ${r.hanging}), kita arasi bosluk px: ${r.gaps.join(',') || '-'}`);
  await pg.close();
}
await br.close(); console.log(bad.length ? 'SIIR GORUNUMU: FARK VAR\n  ' + bad.join('\n  ') : `SIIR GORUNUMU: TAMAM (${n} ekran/yazi boyutu)`); process.exit(bad.length ? 1 : 0);
