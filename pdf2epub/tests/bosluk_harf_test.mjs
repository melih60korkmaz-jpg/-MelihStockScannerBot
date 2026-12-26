// Yapisik/bolunmus kelime, "fı" okunan fi, buyuk harfte Ğ/İ/I, iki satirli baslik, liste boyu. Yanlis duzeltme yapilmadigi da denetlenir.
import fs from 'node:fs';
import { _debug as D } from '../../docs/pdf2epub/reflow.mjs'; import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
const d = await loadTrDict(); let hata = 0;
const run = parca => { const runs = [].concat(parca).map((t, k) => ({ t, i: k % 2 === 1 })), b = [{ type: 'p', page: 1, runs, text: runs.map(r => r.t).join('') }]; D.repairBlocks(b, 'safe', d, 0, ''); return b[0].runs.map(r => r.t).join(''); };
const esit = (g, w) => { if (g !== w) { hata++; console.log('  HATA:', JSON.stringify(g), 'beklenen', JSON.stringify(w)); } };
for (const [g, w] of [
  ['çıkmalı ve tepkigöstermeliyiz.', 'çıkmalı ve tepki göstermeliyiz.'], ['bu muhakemeyeteneğimizigeliştirmeyi ister', 'bu muhakeme yeteneğimizi geliştirmeyi ister'],
  ['tam olarakyönetmekteyiz.', 'tam olarak yönetmekteyiz.'], ['hayattakigerilemelere karşı', 'hayattaki gerilemelere karşı'], ['Bunlar gerçekgüvenlik sağlar', 'Bunlar gerçek güvenlik sağlar'],
  ['Orada yapacak n e var ki?', 'Orada yapacak ne var ki?'], ['tarzı ile da ha çok', 'tarzı ile daha çok'], ['İkisinin bir ka rışı mı da olabilirsi n iz, ancak', 'İkisinin bir karışımı da olabilirsiniz, ancak'],
  ['sanırım fıkri kavradınız', 'sanırım fikri kavradınız'], ['BAŞARI, ÖGRENMEKLE Mİ YOKSA AKiLLi OLDUGUNUZU', 'BAŞARI, ÖĞRENMEKLE Mİ YOKSA AKILLI OLDUĞUNUZU'],
]) esit(run(g), w);
esit(run(['orada ', 'yapacak n', ' e var ki']), 'orada yapacak ne var ki');
// degismemesi gerekenler
for (const t of ['geliştirebilirsiniz ve değerlendirilebilecek işler', 'onu salıvererek büyükannemden kaçındı', 'endişelendiklerini incelenecek konularda gördü', 'beyanatlar gözlemlenebilen fikriyatın içinde', 'özellikle olduğımu ileri sürer', 'o da ha geldi ha gelecek', 'bir ka kuşu gördü', 'fırsat ve sınıfı tanıdı', 'ALGILARI DEĞİŞEN KADIN VE KIZLAR']) esit(run(t), t);
{ const p = t => ({ type: 'p', cls: 'q', page: 3, text: t, runs: [{ t }] }), B = [{ ...p('Önceki paragraf.') }, p('BAŞARI, ÖĞRENMEKLE Mİ YOKSA AKILLI'), p('OLDUĞUNUZU KANITLAMAKLA MI İLGİLİDİR?'), p('Sonraki paragraf.')];
  D.buyukBaslikBirlestir(B); if (B.length !== 3 || B[1].type !== 'h' || B[1].text !== 'BAŞARI, ÖĞRENMEKLE Mİ YOKSA AKILLI OLDUĞUNUZU KANITLAMAKLA MI İLGİLİDİR?') { hata++; console.log('  HATA baslik', B); }
  const C = [p('AHMET YILMAZ'), p('KÜÇÜK YAYINEVİ')]; D.buyukBaslikBirlestir(C); if (C.length !== 2) { hata++; console.log('  HATA: kapak satirlari birlesti'); } }
if (!/ol\.nl\{font-size:\.74em/.test(fs.readFileSync(new URL('../../docs/pdf2epub/reflow.mjs', import.meta.url), 'utf8'))) { hata++; console.log('  HATA: numarali liste yazisi govdeden buyuk'); }
console.log('BOSLUK/HARF: ' + (hata ? 'FARK VAR' : 'TAMAM')); process.exit(hata ? 1 : 0);
