// Kalan hata siniflari: harf yerine rakam, rn->m, stil parcasina bolunmus kelime, kelime sonu buyuk İ, tireli satir sonu gorsel kaniti
import { _debug } from '../../docs/pdf2epub/reflow.mjs';
import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
const dict = await loadTrDict(); let bad = 0;
const chk = (n, got, want) => { if (got !== want) { bad++; console.log('  HATA', n, '->', JSON.stringify(got), 'beklenen', JSON.stringify(want)); } };
const mk = (...t) => [{ type: 'p', page: 1, text: t.join(''), runs: t.map(x => ({ t: x })) }];
// 1) rn->m + stil parcasina bolunmus kelime; gorsel metin dogru yazimi veriyor
{ const b = mk('Bu şerna', 'ları ve şernalarına bakın.'); const st = { corrected: 0, report: [] };
  await _debug.imageVerify(b, dict, async () => 'Bu şemaları ve şemalarına bakın.', st, () => false); chk('parca+rn', b[0].text, 'Bu şemaları ve şemalarına bakın.'); }
// 2) bitisik yazim: yalniz gorselde ayri yazilmissa bolunur; satir sonu tiresiyle bolunmus kelime bolunmez
{ const b = mk('Kıskançlıkve kıskançlık geliştirebildim.'); const st = { corrected: 0, report: [] };
  await _debug.imageVerify(b, dict, async () => 'Kıskançlık ve kıskançlık geliştire-\nbildim.', st, () => false); chk('glue', b[0].text, 'Kıskançlık ve kıskançlık geliştirebildim.'); }
// 3) ozel isim bitisik harf buyuklugu korunur
{ const b = mk('Dan veTara gitti.'); const st = { corrected: 0, report: [] };
  await _debug.imageVerify(b, dict, async () => 'Dan ve Tara gitti.', st, () => false); chk('isim', b[0].text, 'Dan ve Tara gitti.'); }
// 4) kelime sonu İ (kitapta kanitlanan eslesme)
{ const T = 'iyileştiricİ bir süreç. eleştİren gerİlim sevİyor bİlmek yazİyor ödemekİ gerİlmiş sevİm.'; const b = mk(T); _debug.fixMidCaps(b, dict, { corrected: 0, report: [], samples: [] });
  chk('final İ', b[0].text.split(' ')[0], 'iyileştirici'); }
// 5) harf yerine rakam
{ const b = mk('YAŞAM TUZAĞINA D0ŞM0Ş. b1ldi A4 H2O 3M.'); const st = { corrected: 0, report: [] }; _debug.fixDigitInWord(b, dict, st); chk('rakam', b[0].text, 'YAŞAM TUZAĞINA DÜŞMÜŞ. bildi A4 H2O 3M.'); }
// 6) karisan harf sinifi (9->ğ/g, 1->ş, qeç->geç); gecerli kelimelere ve ozel isimlere dokunulmaz
{ const T = 'bir di9er şey, olmadı9ını söyledi. ba1ladınız. qeçlldl. kav9a. Patrick geldi. küçültmekle ve misilleme tetikleniyor.'; const b = mk(T); const st = { corrected: 0, report: [] }; _debug.fixConfusableClass(b, dict, st);
  chk('sinif', b[0].text, 'bir diğer şey, olmadığını söyledi. başladınız. geçildi. kavga. Patrick geldi. küçültmekle ve misilleme tetikleniyor.'); }
// 7) sure siniri: yavas okuma motorunda dogrulama sinirda biter, en cok suphe iceren sayfa once okunur
{ const mkp = (pg, n) => ({ type: 'p', page: pg, text: Array(n).fill('qutluzz').join(' ') + ' son.', runs: [{ t: Array(n).fill('qutluzz').join(' ') + ' son.' }] });
  const b = [mkp(1, 1), mkp(2, 5), mkp(3, 2), mkp(4, 1), mkp(5, 1), mkp(6, 1)]; const order = []; const st = { corrected: 0, report: [] }; let chain = Promise.resolve();
  const T = Date.now(); const info = await _debug.imageVerify(b, dict, pg => { order.push(pg); chain = chain.then(() => new Promise(r => setTimeout(r, 300))); return chain.then(() => 'qutluzz son.'); }, st, () => false, 700);
  chk('sure-ilk', order[0], 2); chk('sure-sinir', info.timeLimit === true && info.skipped > 0, true); chk('sure-kisa', Date.now() - T < 1500, true); }
console.log(bad ? 'KALAN SINIFLAR: BASARISIZ' : 'KALAN SINIFLAR: TAMAM (rn->m, parcalanmis kelime, bitisik yazim guvenligi, kelime sonu İ)'); process.exit(bad ? 1 : 0);
