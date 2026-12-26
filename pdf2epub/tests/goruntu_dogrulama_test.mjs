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
// 10) sayfadaki siraya gore esleme: bolunmus/yapisik kelime, gercek kelime gibi duran yanlis, yabanci kelimede l/i, buyuk harf
for (const [p0, o0, b0] of [
  ['bu konuda haklı olduktan için hemen gitti qlarak', 'bu konuda haklı oldukları için hemen gitti olarak', 0], ['bilgi edinme ve hakikate ulaşc ma yönünde samimi', 'bilgi edinme ve hakikate ulaşma yönünde samimi', 0], ['bu konuda haklı olduktan sonra hemen gitti qlarak', 'bu konuda haklı olduktan sonra hemen gitti olarak', 0], ['yirminci yüzyılın özellik le ikinci yarısında', 'yirminci yüzyılın özellikle ikinci yarısında', 0],
  ['yirminci yüzyılın özellik.le ikinci yarısında qlarak', 'yirminci yüzyılın özellikle ikinci yarısında olarak', 0], ['tek şey sözü ayağa düşünnemekti ve sonra gitti', 'tek şey sözü ayağa düşürmemekti ve sonra gitti', 0], ['bunun için evet ve/veya hayır demek qlarak', 'bunun için evet ve/veya hayır demek olarak', 0],
  ['verilen bütün ceva lar doğru kabul edildi', 'verilen bütün cevaplar doğru kabul edildi', 0], ['küçük ve a blasını gölgede bırakan kız', 'küçük ve ablasını gölgede bırakan kız', 0],
  ['en önemli şey güzel şeylerte meşgul olmak', 'en önemli şey güzel şeylerle meşgul olmak', 0], ['onun eseri olan Freihelt adlı kitap var', 'onun eseri olan Freiheit adlı kitap var', 0],
  ['onun davranışları n hareketi gösterir ve qwzxk', 'onun davranışları hareketi gösterir ve olur', 1], ['küçük bir limbik sistem var ve çalışır', 'küçük bir Iimbik sistem var ve çalışır', 1], ['orada duran tezgâhtar bize baktı ve güldü', 'orada duran tezgâhlar bize baktı ve güldü', 1],
  ['ne dediğini işittiniz ve hemen gittiniz', 'ne dediğini işitiniz ve hemen gittiniz', 1], ['yazar Erlbaum bunu söyledi ve gitti', 'yazar Eribaum bunu söyledi ve gitti', 1], ['bazı kişi Weltanschauung der sonra gider', 'bazı kişi Weltanschauung der sonra gider', 1]]) {
  r = await run(p0, o0); ok(r.text === (b0 ? p0 : o0), '10 sira: ' + r.text); }
// 11) siir satirlari: blok metnindeki duzeltme satirlara da yazilir
{ const b = mk('gücünü Jçinde barındıran ve eski düşünce'); b.verse = true; b.lines = [{ runs: [{ t: 'gücünü Jçinde barındıran' }] }, { runs: [{ t: 've eski düşünce' }] }]; b.runs = [{ t: 'gücünü içinde barındıran ve eski düşünce' }]; _debug.siirEsitle([b]); ok(b.lines[0].runs[0].t === 'gücünü içinde barındıran' && b.lines[1].runs[0].t === 've eski düşünce', '11 siir: ' + b.lines[0].runs[0].t); }
// 12) resim olarak konan okunamaz satir: goruntu satiri butunuyle taniniyorsa yaziya cevrilip paragrafa katilir, yoksa resim kalir
{ const kur = (once, ham, sonra) => [mk(once), { type: 'fig', fig: 'x.jpg', page: 1, satir: { t: ham, bas: false, kisa: false } }, mk(sonra)];
  const dene = async (a, img) => { const info = {}; _debug.satirYaziya(a, new Map([[a[0].page, img]]), dict, info); return a.map(b => b.type === 'fig' ? '[RESIM]' : b.text).join('|'); };
  let a = kur('Bunu duyunca onu konudan uzak', 'lştırıp başka konulara geçti ve bir şeye teş', 'vik etti.'); a.forEach(b => { b.page = 1; });
  let c = await dene(a, 'Bunu duyunca onu konudan uzak-\nlaştırıp başka konulara geçti ve bir şeye teş-\nvik etti.'); ok(c === 'Bunu duyunca onu konudan uzaklaştırıp başka konulara geçti ve bir şeye teşvik etti.', '12 satir: ' + c);
  a = kur('Bu kelime eskiden', 'gelen A.oyEff ve karşılıklı konuşmak için', 'kullanılırdı.'); a.forEach(b => { b.page = 1; }); c = await dene(a, 'Bu kelime eskiden\ngelen Aoyifeodat ve karşılıklı konuşmak için\nkullanılırdı.'); ok(c.includes('[RESIM]'), '12 yunanca resim kalmali: ' + c); }
// 13) Yunanca: ikinci okuma yalniz komsu kelimeler tutarsa ve guven yuksekse yazilir
{ const S = (c, ...l) => l.map(x => x.split(' ').map(t => ({ t, c: /[\u0370-\u1FFF]/.test(t) ? c : 95 })));
  const dene = (text, s) => { const b = mk(text), info = { log: [], fixed: 0 }, st = { corrected: 0, report: [] }; _debug.yunancaYaz([b], s, dict, info, st, 1); return { t: b.text, st, info }; };
  let r = dene("insan bilgelerin kanaatine (Evavtiwç of 7toA.A.oi t0iç crocjıotç) ya da çoğu", S(93, 'insan bilgelerin kanaatine (ἐναντίως οἱ πολλοὶ', 'τοῖς σοφοῖς) ya da çoğu')); ok(r.t === 'insan bilgelerin kanaatine (ἐναντίως οἱ πολλοὶ τοῖς σοφοῖς) ya da çoğu', '13 yunanca: ' + r.t); ok(r.st.report[0] && r.st.report[0].guven === 93 && r.st.report[0].from.startsWith('(Evav'), '13 kayit');
  const ayni = (ad, text, s) => { const q = dene(text, s); ok(q.t === text, '13 ' + ad + ': ' + q.t); };
  ayni('dusuk guven', 'bu kelime anlamına gelen ôtaAf:yEcr bir sözdür', S(60, 'bu kelime anlamına gelen διαλέγεσθαι bir sözdür'));
  ayni('komsu tutmuyor', 'bu kelime anlamına gelen ôtaAf:yEcr bir sözdür', S(95, 'şu cümle içinde geçen διαλέγεσθαι başka yerdedir'));
  ayni('turkce kelime silinmez', 'bu kelime anlamına gelen düşünce bir sözdür', S(95, 'bu kelime anlamına gelen διαλέγεσθαι bir sözdür'));
  ayni('kisa tek kelime', 'bu kelime anlamına gelen ğe bir sözdür', S(95, 'bu kelime anlamına gelen ἄς bir sözdür'));
  ayni('saglam yunanca', 'bu kelime anlamına gelen λόγος bir sözdür', S(95, 'bu kelime anlamına gelen λόγου bir sözdür'));
  ayni('iki yerde', 'anlamına gelen A.6yoç bir sözdür ve anlamına gelen A.6yoç bir sözdür', S(95, 'anlamına gelen λόγος bir sözdür')); }
// 14) Yunanca satir baslik/paragraf sanilmissa cumle birlestirilir; gercek baslik ve paragraf ayrimi korunur
{ const B = (type, text) => Object.assign(mk(text), { type, page: 1, verse: false }), dene = a => { _debug.yabanciSatirBirlestir(a); return a.map(b => b.text); };
  let r = dene([B('p', 'Bu durumda herhangi bir kimse çoğu zaman bilgelerin kanaatine'), B('h', '(Evavtiwç of 7toA.A.oi t0iç crocjıotç) ya da bilgelerin çoğu'), B('p', 'kimsenin kanaatine karşıt bir kanaat benimser.')]); ok(r.length === 1 && / kanaatine \(Evav.* çoğu kimsenin /.test(r[0]), '14 birlesmeli: ' + r.join('|'));
  r = dene([B('p', 'Bu durumda herhangi bir kimse çoğu zaman bilgelerin kanaatine uyar.'), B('h', 'Eristik DiyA.ektik'), B('p', 'Yeni bölümün ilk paragrafı burada başlar.')]); ok(r.length === 3, '14 baslik korunmali');
  r = dene([B('p', 'Bu durumda herhangi bir kimse çoğu zaman bilgelerin kanaatine'), B('p', 'uyar ve böylece konu kapanır.')]); ok(r.length === 2, '14 belirtisiz birlesmez'); }
// 15) sapkali harf: yalniz goruntude ayni yerde sapkaliysa geri konur
{ const dene = (p, g) => { const b = mk(p), r = _debug.siraDuzelt(b, [...g.matchAll(/\p{L}+/gu)].map(m => m[0]), dict, { T: new Map(), BG: new Map() }); let t = b.text; for (const [s, e, y] of [...r.edits].sort((a, c) => c[0] - a[0])) t = t.slice(0, s) + y + t.slice(e); return t; };
  const tut = (ad, p, g, bek) => { const r = dene(p, g); ok(r === bek, '15 ' + ad + ': ' + r); };
  tut('geri konur', 'adamın zekası hala aynı yerde ve imkanı yoktu', 'adamın zekâsı hâlâ aynı yerde ve imkânı yoktu', 'adamın zekâsı hâlâ aynı yerde ve imkânı yoktu');
  tut('sayfada sapka yoksa', 'babamın kız kardeşi olan hala bize geldi ve kar yağdı', 'babamın kız kardeşi olan hala bize geldi ve kar yağdı', 'babamın kız kardeşi olan hala bize geldi ve kar yağdı');
  tut('almanca', 'karşılıklı konuşmak (Gesprach) sözcüğü ile anlatılır', 'karşılıklı konuşmak (Gesprâch) sözcüğü ile anlatılır', 'karşılıklı konuşmak (Gesprach) sözcüğü ile anlatılır');
  tut('ö yanlis okunmus', 'bunu ona söylemekten başka çare yoktu', 'bunu ona sâylemekten başka çare yoktu', 'bunu ona söylemekten başka çare yoktu');
  tut('PDF sapkasi silinmez', 'bu imkân ona hiç verilmedi', 'bu imkan ona hiç verilmedi', 'bu imkân ona hiç verilmedi');
  tut('bozuk hâlâ', 'kendisini bala boyun eğmiş ve öfkeli', 'kendisini hâlâ boyun eğmiş ve öfkeli', 'kendisini hâlâ boyun eğmiş ve öfkeli');
  tut('buyuk harf', 'BU KIZ HALA ÇOK MUTLU', 'BU KIZ HÂLÂ ÇOK MUTLU', 'BU KIZ HÂLÂ ÇOK MUTLU'); }
console.log(fail ? 'GORUNTU DOGRULAMA: BASARISIZ' : 'GORUNTU DOGRULAMA: TAMAM (bagimsiz goruntu okumasiyla dogrulama, tahmin yok, ozel isim/buyuk harf/yapisik kelime/tire isareti)'); process.exit(fail);
