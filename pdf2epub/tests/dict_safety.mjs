// OCR sozluk duzeltmesinin guvenlik olcumu: sozlugun ilk %75'i "bilinen", kalan %25'i "gecerli ama sozlukte olmayan kelime" sayilir.
// Gecerli kelimelerin yanlislikla degistirilme orani cok dusuk kalmali; enjekte edilen "smıf" tipi hatalar buyuk oranda duzelmeli.
import { _debug } from '../../docs/pdf2epub/reflow.mjs';
import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
const full = await loadTrDict(), all = [...full.keys()].filter(w => /^[a-zçğıöşüâîû]+$/.test(w) && w.length >= 5);
const cut = Math.floor(full.size * 0.75), known = new Map([...full.entries()].filter(([, r]) => r < cut));
const held = all.filter(w => !known.has(w)), V = { T: new Map(), BG: new Map() };
let changed = 0; const ex = [];
for (const w of held) { const st = { corrected: 0, merged: 0, samples: [], report: [] }; const out = _debug.dictFix(w, V, known, st, 1); if (out !== w) { changed++; if (ex.length < 6) ex.push(w + '->' + out); } }
const pct = 100 * changed / held.length;
// enjekte hata: dogru kelimedeki "ın"/"in"/"rn" -> "m", "ii" -> "ü", "li" -> "h", "cl" -> "d"
let tot = 0, fixed = 0, wrong = 0; const inv = [['ın', 'm'], ['in', 'm'], ['rn', 'm'], ['ii', 'ü'], ['li', 'h'], ['cl', 'd']];
for (const w of [...known.keys()].filter(w => w.length >= 5 && /^[a-zçğıöşüâîû]+$/.test(w)).slice(0, 20000)) {
  for (const [two, one] of inv) { const k = w.indexOf(two); if (k < 0) continue; const bad = w.slice(0, k) + one + w.slice(k + two.length); if (known.has(bad)) continue; tot++;
    const st = { corrected: 0, merged: 0, samples: [], report: [] }; const out = _debug.dictFix(bad, V, known, st, 1); if (out === w) fixed++; else if (out !== bad) wrong++; break; }
}
console.log(`gecerli ama sozlukte olmayan ${held.length} kelimeden yanlis degistirilen: ${changed} (%${pct.toFixed(3)}) ${ex.join(' ')}`);
console.log(`enjekte OCR hatasi ${tot}: dogru duzeltilen %${(100 * fixed / tot).toFixed(1)}, yanlis duzeltilen %${(100 * wrong / tot).toFixed(2)}`);
const ok = pct < 0.1 && fixed / tot > 0.9 && wrong / tot < 0.01;
console.log(ok ? 'SOZLUK GUVENLIGI: TAMAM' : 'SOZLUK GUVENLIGI: FARK VAR'); process.exit(ok ? 0 : 1);
