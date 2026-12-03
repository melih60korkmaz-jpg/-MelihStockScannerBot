// (A) kok+ek tanimasi: sozlukte olmayan gecerli kelimeleri tanir mi, bozuk (OCR) bicimleri yanlislikla "gecerli" sayar mi?
// (B) kitabin kendi yazilisina dayali aksan/ı-i duzeltmesi: Zipf dagilimli sahte kitapta dogru/yanlis duzeltme oranlari
import { _debug } from '../../docs/pdf2epub/reflow.mjs';
import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
const full = await loadTrDict(); const re = /^[a-zçğıöşüâîû]+$/;
const cut = Math.floor(full.size * 0.75), known = new Map([...full.entries()].filter(([, r]) => r < cut));
const held = [...full.keys()].filter(w => re.test(w) && w.length >= 6 && !known.has(w));
const mk = _debug.morphKnown;
const rec = held.filter(w => mk(w, known)).length;
const bad = []; for (const w of [...known.keys()].filter(w => re.test(w) && w.length >= 6).slice(0, 20000)) for (const [two, one] of [['ın', 'm'], ['in', 'm'], ['rn', 'm'], ['ii', 'ü'], ['li', 'h'], ['cl', 'd']]) { const k = w.indexOf(two); if (k < 0) continue; const b = w.slice(0, k) + one + w.slice(k + two.length); if (!known.has(b) && !full.has(b) && b.length >= 6) bad.push(b); break; }
const badAcc = bad.filter(b => mk(b, known)).length;
console.log(`(A) sozluk disi gecerli ${held.length} kelimenin kok+ek ile taninan: %${(100 * rec / held.length).toFixed(1)} | bozuk OCR bicimi ${bad.length}, yanlislikla gecerli sayilan: %${(100 * badAcc / bad.length).toFixed(2)}`);
// (B)
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const ks = [...known.entries()].filter(([w]) => re.test(w)).sort((a, b) => a[1] - b[1]).map(e => e[0]), hs = held.slice();
const zipf = arr => arr[Math.min(arr.length - 1, Math.floor(Math.pow(arr.length, rnd()) - 1))];
const LOSE = [['ü', 'u'], ['ö', 'o'], ['ş', 's'], ['ç', 'c'], ['ğ', 'g'], ['ı', 'i'], ['i', 'ı']];
const N = 60000, orig = [], obs = []; let injected = 0;
for (let i = 0; i < N; i++) { const w = rnd() < 0.06 ? hs[Math.floor(rnd() * hs.length)] : zipf(ks); orig.push(w); let o = w;
  if (w.length >= 5 && rnd() < 0.04) { const pos = [...w].map((c, j) => LOSE.some(([a]) => a === c) ? j : -1).filter(j => j >= 0); if (pos.length) { const j = pos[Math.floor(rnd() * pos.length)], [, b] = LOSE.find(([a]) => a === w[j]); const cand = w.slice(0, j) + b + w.slice(j + 1); if (!known.has(cand) && !full.has(cand)) { o = cand; injected++; } } }
  obs.push(o); }
const V = { T: new Map(), BG: new Map() }; for (const t of obs) V.T.set(t, (V.T.get(t) || 0) + 1);
let fixedOk = 0, fixedWrong = 0, untouchedChanged = 0, inj = 0; const exW = [];
for (let i = 0; i < N; i++) { const st = { corrected: 0, merged: 0, samples: [], report: [] }; const out = _debug.dictFix(obs[i], V, known, st, 1); const injectedHere = obs[i] !== orig[i];
  if (injectedHere) { inj++; if (out === orig[i]) fixedOk++; else if (out !== obs[i]) fixedWrong++; }
  else if (out !== obs[i]) { untouchedChanged++; if (exW.length < 8) exW.push(obs[i] + '->' + out); } }
console.log(`(B) sahte kitap ${N} kelime, enjekte aksan/ı-i hatasi ${inj}: dogru duzeltilen %${(100 * fixedOk / inj).toFixed(1)}, yanlis duzeltilen %${(100 * fixedWrong / inj).toFixed(2)}; hatasiz kelimelerden degistirilen ${untouchedChanged} (%${(100 * untouchedChanged / (N - inj)).toFixed(3)}) ${exW.join(' ')}`);
const ok = badAcc / bad.length < 0.05 && untouchedChanged / (N - inj) < 0.001 && fixedWrong / Math.max(inj, 1) < 0.01;
console.log(ok ? 'SOZLUK KAPSAMI/KITAP-DAYALI DUZELTME GUVENLIGI: TAMAM' : 'SOZLUK KAPSAMI/KITAP-DAYALI DUZELTME GUVENLIGI: FARK VAR'); process.exit(ok ? 0 : 1);
