// Kok neden testi: font eslemesi hatasi (g-breve yerine O) onarim 'kapali' kararinda da kelimeyi BOLMEMELI, kanitlanmissa duzeltilmeli.
// Gercek kitaptaki tani raporu: "düşündüOünüz -> düşündü Oünüz", "hissettiğİnize -> hissettiğ İnize", "eleştİren -> eleşt İren"
import { _debug, convertReflowable } from '../../docs/pdf2epub/reflow.mjs';
import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
const dict = await loadTrDict(); let fail = 0; const ok = (c, m) => { if (!c) { console.log('HATA:', m); fail = 1; } };
const mk = t => ({ type: 'p', page: 1, text: t, runs: [{ t }] });
const sent = ['Bunu bulduOunuz zaman bize söyleyin.', 'Onu gördüOünüz yerde bekleyin.', 'Eve geldiOinde herkes uyuyordu.', 'Dün gittiOimiz yerde yağmur vardı.', 'Sevdiğimizi sevdiOimiz kadar korur.', 'Okuduğunuzu okuduOunuz gibi anlatın.', 'Bildiğini bildiOini söyle.', 'Gördüğümüz gerçeği gördüOümüz için yazdık.'];
// 1) 'kapali' yolu: splitCamel kelimeyi bolmemeli (bozuk harfi kelimeden ayirmamali)
{ const blocks = sent.map(mk), st = { merged: 0, corrected: 0, camel: 0, samples: [], report: [] };
  _debug.repairOff(blocks, dict, st);
  const all = blocks.map(b => b.text).join(' ');
  ok(!/\p{Ll}{3,} [OİI]\p{Ll}{2,}/u.test(all), 'kelime bolundu: ' + all.match(/\p{Ll}+ [OİI]\p{Ll}+/u));
  ok(/bulduğunuz/.test(all) && /gördüğünüz/.test(all) && /geldiğinde/.test(all), 'kanitlanmis eslesme duzeltilmedi: ' + all.slice(0, 120));
  ok(st.report.every(x => x.seviye), 'duzeltme seviyesi yok');
  console.log('  kapali yol:', all.slice(0, 90), '| duzeltilen=' + st.corrected); }
// 2) kanit yetersizse (az sayida) kelime BOLUNMEMELI, degismeden kalmali (supheli)
{ const blocks = [mk('Bunu bulduOunuz zaman gelin.')], st = { merged: 0, corrected: 0, camel: 0, samples: [], report: [] };
  _debug.repairOff(blocks, dict, st);
  ok(blocks[0].text.includes('bulduOunuz'), 'az kanitta kelime degistirildi/bolundu: ' + blocks[0].text);
  ok(st.report.some(x => /şüpheli/.test(x.act) && x.from === 'bulduOunuz'), 'supheli olarak isaretlenmedi'); }
// 3) gercek buyuk-harf kelimeler (ozel isim, kisaltma) dokunulmaz
{ const blocks = [mk('Oktay ve ONUR ile OCR hakkında konuştuk, DüşünceTarzı değil.')], st = { merged: 0, corrected: 0, camel: 0, samples: [], report: [] };
  _debug.repairOff(blocks, dict, st); ok(/Oktay ve ONUR ile OCR/.test(blocks[0].text), 'ozel isim/kisaltma bozuldu: ' + blocks[0].text); }
// 4) ince/kalin unlu uyumu: "tarafİnı" -> "tarafını" (i degil), "hissettiğİnizi" -> "hissettiğinizi", "eleştİren" -> "eleştiren"
{ const t = ['Bunu hissettiğİnizi söyleyin.', 'Onu hissettiğİnize bağlayın.', 'Sizi hissettiğİnizde arayın.', 'Bu eleştİren kişi geldi.', 'Her eleştİren kişi haklı değil.', 'Bir eleştİren ses duydum.', 'Bu tarafİnı seçtim.', 'O tarafİnı bildi.', 'Bir tarafİnı gördü.', 'Bu karİyer iyi.', 'Her karİyer güzel.', 'Bir karİyer seçti.'];
  const blocks = t.map(mk), st = { merged: 0, corrected: 0, camel: 0, samples: [], report: [] }; _debug.repairOff(blocks, dict, st);
  const all = blocks.map(b => b.text).join(' ');
  ok(!/tarafinı/.test(all), 'tarafİnı -> tarafinı (yanlis unlu): ' + all.match(/taraf\p{L}+/u));
  ok(/hissettiğinizi/.test(all) && /eleştiren/.test(all), 'ince unlu duzeltmesi yok: ' + all.slice(0, 100));
  console.log('  unlu uyumu:', all.match(/taraf\p{L}+/gu)); }
console.log(fail ? 'FONT ESLEME: BASARISIZ' : 'FONT ESLEME: TAMAM (kapali yolda bolme yok, kanitli duzeltme + seviye, supheli isaretleme, ozel isimler duruyor)'); process.exit(fail);
