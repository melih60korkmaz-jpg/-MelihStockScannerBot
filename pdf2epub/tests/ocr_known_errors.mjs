// Bilinen OCR hata kaliplari: duzeltilmeli; gecerli cumleler degismemeli
import { _debug } from '../../docs/pdf2epub/reflow.mjs';
import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
const d = await loadTrDict(), V = { T: new Map(), BG: new Map() }, bad = [];
const fix = s => { const st = { corrected: 0, merged: 0, samples: [], report: [] }; return _debug.dictFix(s, V, d, st, 1); };
for (const [a, b] of [['Bana karşı sabn asla tükenmeyen', 'Bana karşı sabrı asla tükenmeyen'], ['bu smıflar büyüktür', 'bu sınıflar büyüktür'], ['Kişi çalışmakiçin daha iyi', 'Kişi çalışmak için daha iyi'], ['ama değişrnek ister', 'ama değişmek ister'], ['yaklaşırnlara olan', 'yaklaşımlara olan']]) if (fix(a) !== b) bad.push(`${a} -> ${fix(a)} (beklenen: ${b})`);
for (const ok of ['Bana karşı sabır asla tükenmeyen', 'toplan ve çalış', 'kalem ile yazdı', 'kaldıramıyorum', 'yapamadığım', 'görüşebiliriz', 'dayanamayarak', 'yazabilirsin', 'taşıyalım', 'alamadan']) if (fix(ok) !== ok) bad.push(`gecerli cumle degisti: ${ok} -> ${fix(ok)}`);
console.log(bad.length ? 'BILINEN OCR HATALARI: FARK VAR\n  ' + bad.join('\n  ') : 'BILINEN OCR HATALARI: TAMAM (sabn->sabrı, smıf->sınıf; gecerli cumleler ayni)'); process.exit(bad.length ? 1 : 0);
