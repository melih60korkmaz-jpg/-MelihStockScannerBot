// Yapay zeka denetimi dogrulayicisi (sahte yapay zeka ile): harf/bosluk duzeltmesi ve en fazla 1 eksik kelime kabul; yeniden yazma/ekleme/ceviri reddedilir
import { _debug } from '../../docs/pdf2epub/reflow.mjs';
import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
const d = await loadTrDict(), bad = [];
const V = { T: new Map(), BG: new Map() };
const mk = t => ({ type: 'p', page: 1, cls: '', runs: [{ t }], text: t });
const blocks = [
  mk('Hastaların çoğu te rapiye bu temel şernaların semptom şeklinde yansıması ile gelir.'),            // bolunmus + rn->m  -> kabul
  mk('Bana karşı sabn asla tükenmeyen editörüm bu kitabın yazılmasına yardım etti.'),                      // harf -> kabul
  mk('Bu kitap çok güzel bir kitaptır ve herkes için faydalı olacaktır.'),          // zaten dogru (sozluk disi kelime yok) -> gonderilmez
  mk('Zorlu bir qxzvb durumda danışan çok sıkıntı yaşar ve terapi gerekir.'),                              // yeniden yazma -> reddedilmeli
  mk('Bu kitap okuyucuların şema ile kendini ilişkilendirmesine yardımcı olacaktır xyzqk.'),               // kelime ekleme (>1) -> reddedilmeli
  mk('Sorun o kişiye doğal gelir ve hastalar bunu qwrtz olarak yaşarlar ama değişmek isterler.'),         // +1 kelime -> kabul
];
const answers = new Map([
  ['Hastaların çoğu te rapiye bu temel şernaların semptom şeklinde yansıması ile gelir.', 'Hastaların çoğu terapiye bu temel şemaların semptom şeklinde yansıması ile gelir.'],
  ['Bana karşı sabn asla tükenmeyen editörüm bu kitabın yazılmasına yardım etti.', 'Bana karşı sabrı asla tükenmeyen editörüm bu kitabın yazılmasına yardım etti.'],
  ['Zorlu bir qxzvb durumda danışan çok sıkıntı yaşar ve terapi gerekir.', 'Hayat zor bir süreçtir ve insanlar herkes için çok farklı deneyimler yaşar, bu yüzden dikkatli olmak gerekir.'],
  ['Bu kitap okuyucuların şema ile kendini ilişkilendirmesine yardımcı olacaktır xyzqk.', 'Bu kitap okuyucuların şema ile kendini ilişkilendirmesine yardımcı olacaktır ve ayrıca birçok yeni konuyu da aydınlatacaktır tamamen.'],
  ['Sorun o kişiye doğal gelir ve hastalar bunu qwrtz olarak yaşarlar ama değişmek isterler.', 'Sorun o kişiye doğal gelir ve hastalar bunu çok olarak yaşarlar ama değişmek isterler.'],
]);
const sent = []; const st = {};
await _debug.aiApply(blocks, d, V, async xs => { sent.push(...xs); return xs.map(x => answers.get(x) ?? null); }, st);
const t = blocks.map(b => b.text);
if (!t[0].includes('terapiye') || !t[0].includes('şemaların')) bad.push('bolunmus/harf hatasi duzeltilmedi: ' + t[0]);
if (!t[1].includes('sabrı')) bad.push('sabn duzeltilmedi');
if (t[3].includes('Hayat zor')) bad.push('yeniden yazma kabul edildi');
if (t[4].includes('aydınlatacaktır')) bad.push('fazla kelime ekleme kabul edildi');
if (sent.some(x => x.startsWith('Bu kitap çok güzel'))) bad.push('dogru cumle gereksiz gonderildi');
if (st.aiInfo.rejected < 2) bad.push('reddedilenler sayilmadi: ' + JSON.stringify(st.aiInfo));
if (_debug.aiValid('a b c d e f', 'a b c d e f g h').ok) bad.push('+2 kelime kabul edildi');
if (_debug.aiValid('Yıl 1998 idi.', 'Yıl 1999 idi.').ok) bad.push('sayi degisikligi kabul edildi');
console.log(bad.length ? 'YAPAY ZEKA DENETIMI: FARK VAR\n  ' + bad.join('\n  ') : `YAPAY ZEKA DENETIMI: TAMAM (${st.aiInfo.changed} duzeltme kabul, ${st.aiInfo.rejected} reddedildi, ${st.aiInfo.added} eksik kelime eklendi)`); process.exit(bad.length ? 1 : 0);
