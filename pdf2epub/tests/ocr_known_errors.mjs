// Bilinen OCR hata kaliplari: duzeltilmeli; gecerli cumleler degismemeli
import { _debug } from '../../docs/pdf2epub/reflow.mjs';
import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
const d = await loadTrDict(), V = { T: new Map(), BG: new Map() }, bad = [];
const fix = s => { const st = { corrected: 0, merged: 0, samples: [], report: [] }; return _debug.dictFix(s, V, d, st, 1); };
for (const [a, b] of [['Bana karşı sabn asla tükenmeyen', 'Bana karşı sabrı asla tükenmeyen'], ['bu smıflar büyüktür', 'bu sınıflar büyüktür'], ['Kişi çalışmakiçin daha iyi', 'Kişi çalışmak için daha iyi'], ['ama değişrnek ister', 'ama değişmek ister'], ['yaklaşırnlara olan', 'yaklaşımlara olan']]) if (fix(a) !== b) bad.push(`${a} -> ${fix(a)} (beklenen: ${b})`);
for (const ok of ['Bana karşı sabır asla tükenmeyen', 'toplan ve çalış', 'kalem ile yazdı', 'kaldıramıyorum', 'yapamadığım', 'görüşebiliriz', 'dayanamayarak', 'yazabilirsin', 'taşıyalım', 'alamadan']) if (fix(ok) !== ok) bad.push(`gecerli cumle degisti: ${ok} -> ${fix(ok)}`);
// font eslemesi hatasi: "düşündüOünüz" -> "düşündüğünüz" (kitap genelinde kanit varsa), geçerli kelimeler degismez
{ const mk = t => ({ type: 'p', page: 1, runs: [{ t }], text: t }), blocks = [mk('düşündüOünüz zaman'), mk('olduOunuzu söyledi'), mk('çalıştıOınız gün'), mk('niteliOindeki farklar'), mk('AlamayacaOım dedi'), mk('gelecekteOi plan'), mk('yaptıOımız iş'), mk('McOy geldi'), mk('eleştİren kişi')];
  const st = { corrected: 0, samples: [], report: [] }; _debug.fixMidCaps(blocks, d, st, false); const out = blocks.map(b => b.text).join(' | ');
  for (const w of ['düşündüğünüz', 'olduğunuzu', 'çalıştığınız']) if (!out.includes(w)) bad.push('font esleme duzeltilmedi: ' + w + ' -> ' + out);
  if (!out.includes('McOy')) bad.push('ad degisti: McOy'); }
console.log(bad.length ? 'BILINEN OCR HATALARI: FARK VAR\n  ' + bad.join('\n  ') : 'BILINEN OCR HATALARI: TAMAM (sabn->sabrı, smıf->sınıf; gecerli cumleler ayni)'); process.exit(bad.length ? 1 : 0);
