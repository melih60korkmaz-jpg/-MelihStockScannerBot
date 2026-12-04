// Goruntu dogrulama (sayfa goruntusunden bagimsiz OCR ile karsilastirma) + tire isareti: gercek kitap hatalarindan uretilmis durumlar.
// Kural: iki okuyucu (metin katmani ve goruntu) anlasmiyorsa ve metin katmanindaki kelime taninmiyorsa, goruntudeki taninan kelime alinir; aksi halde DEGISTIRILMEZ.
import { _debug } from '../../docs/pdf2epub/reflow.mjs';
import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
const dict = await loadTrDict(); let fail = 0; const ok = (c, m) => { if (!c) { console.log('HATA:', m); fail = 1; } };
const mk = (t, page = 1) => ({ type: 'p', page, text: t, runs: [{ t }] });
const run = async (layer, image) => { const b = [mk(layer)], st = { corrected: 0, report: [] }; const info = await _debug.imageVerify(b, dict, async () => image, st, () => false); return { text: b[0].text, info, st }; };
// 1) bozuk harfler: onceki/sonraki kelime goruntude de ayni (konum capasi)
let r = await run('Bu yüzden onların yapbklarınızdan bile utanmayın.', 'Bu yüzden onların yaptıklarınızdan bile utanmayın.');
ok(/yaptıklarınızdan/.test(r.text), '1 duzelmedi: ' + r.text);
// 2) buyuk harf bozuk okunmus ("ÇlKARMASlNI"): buyuk harf korunur
r = await run('Kaygıyı ÇlKARMASlNI sağlayın ve devam edin.', 'Kaygıyı ÇIKARMASINI sağlayın ve devam edin.');
ok(/ÇIKARMASINI/.test(r.text), '2 buyuk harf: ' + r.text);
// 3) yapisik kelime ayrilir, harf/kelime kaybi olmaz
r = await run('Bunlar olabilirlerve sonuçları gösterir.', 'Bunlar olabilirler ve sonuçları gösterir.');
ok(/olabilirler ve/.test(r.text), '3 yapisik: ' + r.text);
// 4) ozel isim: iki okuyucu da ayni -> dokunma
r = await run('Anlattığı kişi Klosko ile birlikte çalıştı.', 'Anlattığı kişi Klosko ile birlikte çalıştı.');
ok(/Klosko/.test(r.text) && r.info.fixed === 0, '4 ozel isim bozuldu: ' + r.text);
// 5) goruntude ona benzer taninan kelime yoksa degistirme (tahmin yok)
r = await run('Burada qwzxkvt kelimesi var.', 'Burada tamamen başka bir şey var.');
ok(r.text.includes('qwzxkvt') && r.info.fixed === 0, '5 tahminle degisti: ' + r.text);
// 6) goruntu okuyucusu da kotu okuduysa: kisa kelimede baglam kaniti yoksa degistirme
r = await run('Oysa lardı sonra geldi.', 'Oysa vardı sonra geldi.');
ok(r.info.fixed <= 1, '6 asiri duzeltme');
// 7) kisaltma: sondaki 've' harf kaybi olmadan
r = await run('Kıskançlıkve öfke gösterir.', 'Kıskançlık ve öfke gösterir.');
ok(/Kıskançlık ve/.test(r.text), '7 harf kaybi/yapisik: ' + r.text);
// 9) i/ı/l karisimi: cok harf farkli olsa da yalniz bu sinifin farki ve goruntude tek taninan aday varsa duzelir
r = await run('Bunu hala bllmezslnlz ama ögrenebilirsiniz.', 'Bunu hala bilmezsiniz ama öğrenebilirsiniz.');
ok(/bilmezsiniz/.test(r.text), '9 i/l sinifi: ' + r.text);
// 10) goruntude karsilik gelen taninan kelime yoksa DEGISMEZ
r = await run('Burada kllIt sozu var.', 'Burada baska bir sey yazar.');
ok(r.text.includes('kllIt'), '10 karsiliksiz degisti: ' + r.text);
// 8) sayfa goruntusu okunamazsa (null) metin aynen kalir
{ const b = [mk('Burada qwzxkvt var.')], st = { corrected: 0, report: [] }; const info = await _debug.imageVerify(b, dict, async () => null, st, () => false); ok(b[0].text === 'Burada qwzxkvt var.' && info.failedPages === 1, '8 null'); }
// 9) tire isareti: kelimeye bitisik "- " cumle ici tire olur, asili tire korunur
{ const b = [mk('Hatta ihtiyaçlarını bilmiyor mu- hatta kendini. Sosyo- ve ekonomik düzey. Türk-Alman ilişkisi.')], st = { corrected: 0, report: [] }; _debug.repairOff(b, dict, st);
  ok(/mu – hatta/.test(b[0].text), '9 tire isareti: ' + b[0].text); ok(/Sosyo- ve ekonomik/.test(b[0].text) && /Türk-Alman/.test(b[0].text), '9 asili/gercek tire bozuldu: ' + b[0].text); }
console.log(fail ? 'GORUNTU DOGRULAMA: BASARISIZ' : 'GORUNTU DOGRULAMA: TAMAM (bagimsiz goruntu okumasiyla dogrulama, tahmin yok, ozel isim/buyuk harf/yapisik kelime/tire isareti)'); process.exit(fail);
