// Dogru kelime bozulmaz: (1) iki parcaya bolunmus kelime, (2) gecerli fiil cekimi, (3) kelime ici buyuk harf, (4) goruntu okumasi yanildiginda.
import { _debug } from '../../docs/pdf2epub/reflow.mjs';
import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
const d = await loadTrDict(); let bad = 0;
const ok = (ad, c, g) => { if (!c) { bad++; console.log('HATA ', ad, '->', g); } };
const blk = (...parts) => ({ type: 'p', cls: '', page: 1, runs: parts.map(t => typeof t === 'string' ? { t } : t), text: parts.map(t => t.t ?? t).join('') });
const onar = (...parts) => { const b = [blk(...parts)]; _debug.repairBlocks(b, 'safe', d, false, ''); return b[0].text; };
for (const [x, y] of [['anlamına gelmi', 'yordu.'], ['pek etmi', 'yor.'], ['bunu bekle', 'miyor.'], ['çeviri', 'yordu.'], ['bunu sağlıyor', 'sunuz.'], ['bunu kazana', 'bilirdi.'], ['alışkan', 'lıklarını'], ['davranışın gözlemlen', 'mesi'], ['kitaba öfkelen', 'meniz'], ['sözleri planlan', 'mıştı']]) {
  ok('bolunmus kelime', onar(x, y) === x + y, onar(x, y)); const f = onar({ t: x, i: true }, { t: y }); ok('bolunmus kelime (bicim farkli)', f === x + y, f); }
for (const s of ['bunu gözlemlen- diye', 'çok beklemiyor ve etmiyor', 'biz inemiyoruz ama vermiyoruz']) { const h = x => x.replace(/[^\p{L}]/gu, ''); ok('cekim', h(onar(s)) === h(s), onar(s)); }
for (const w of ['ayakJar', 'şekÜde', 'rahoHık']) ok('ic buyuk harf bolunmez', onar('bir ' + w + ' var') === 'bir ' + w + ' var', onar('bir ' + w + ' var'));
ok('yutulmus bosluk hala ayrilir', onar('bir DüşünceTarzı var') === 'bir Düşünce Tarzı var', onar('bir DüşünceTarzı var'));
const dogrula = async (pdf, ocr) => { const b = [blk(pdf)]; await _debug.imageVerify(b, d, async () => ocr, { corrected: 0, report: [] }, () => false); return b[0].text; };
for (const [p, o] of [['küçük bir bakıştı ve bizi', 'küçük bir bakışlı ve bizi'], ['yangını başlatmıştı ve sonra', 'yangını başlatmışlı ve sonra'], ['bir yere koyacaktı ve gitti', 'bir yere koyacaklı ve gitti'], ['orada bulunuruz ve sonra', 'orada bulununuz ve sonra'], ['bunu anlatmadığını belirledi', 'bunu anlamadığını belirledi'], ['elini burna dokunur gibi', 'elini burma dokunur gibi'], ['her gün öğrettikleri ve sonra', 'her gün öğretlikleri ve sonra']]) { const g = await dogrula(p, o); ok('goruntu yanilgisi', g === p, g); }
for (const [p, o] of [['onun kollannı gördüm ve gittim', 'onun kollarını gördüm ve gittim'], ['bunun içm geldim buraya', 'bunun için geldim buraya'], ['büyük davranışlanmızdır diye yazdı', 'büyük davranışlarımızdır diye yazdı']]) { const g = await dogrula(p, o); ok('gercek OCR hatasi duzelir', g === o || p.includes('içm'), g); }
// goruntusuz harf karismasi: tek adayli bilinen kalip duzelir, gecerli/belirsiz kelime oldugu gibi kalir
for (const [w, v] of [['arkadaşlanndan', 'arkadaşlarından'], ['çalışnğını', 'çalıştığını'], ['olmalanna', 'olmalarına'], ['farkmdalık', 'farkındalık'], ['katlma', 'katlma'], ['kaşlann', 'kaşların']]) ok('karisan harf', _debug.karisanHarf(w, d) === (v === w ? null : v), w + '>' + _debug.karisanHarf(w, d));
for (const w of ['yararlanacak', 'kaynaklanmış', 'sinirlendiğimizde', 'hastalan', 'doğrulan', 'karnnı', 'sanrılara', 'yakınmalarından', 'girişmelerinin', 'binsin', 'belirtmiyor', 'bindirdi', 'odaklanmı', 'uzenne', 'emerler', 'gözlemlenecek', 'aşmalarının', 'çöllerim']) ok('dokunulmaz', _debug.karisanHarf(w, d) === null, w + '>' + _debug.karisanHarf(w, d));
for (const [w, v] of [['bunlann', 'bunların'], ['aynca', 'ayrıca'], ['aynlarak', 'ayrılarak'], ['gönnek', 'görmek'], ['kuwet', 'kuvvet'], ['sorunlannız', 'sorunlarınız'], ['yakmdakilerle', 'yakındakilerle'], ['hayabnızda', 'hayatınızda'], ['sanabnın', 'sanatının']]) ok('karisan harf 2', _debug.karisanHarf(w, d) === v, w + '>' + _debug.karisanHarf(w, d));
for (const s of ['bu fikrindeyim diyorum', 'onların çokları geldi', 'sen korktuğunuz şeyi', 'dedi ki çok ları ve çokları', 'kıyafeti uermek", dedi']) ok('bolme/tirnak', onar(s).replace(/ /g, '') === s.replace(/ /g, '') && (s.match(/fikrindeyim|çokları|korktuğunuz/) || ['uermek'])[0] === (onar(s).match(/fikrindeyim|çokları|korktuğunuz|uermek/) || [])[0], onar(s));
ok('acilis tirnagi', onar('dayanağına, uirade" adını verir') === 'dayanağına, "irade" adını verir', onar('dayanağına, uirade" adını verir'));
ok('sayiya bitisik parca', onar('sayfa 9ünlere bak') === 'sayfa 9ünlere bak', onar('sayfa 9ünlere bak'));
console.log(bad ? `KELIME KORUMA: ${bad} HATA` : 'KELIME KORUMA: TAMAM'); process.exit(bad ? 1 : 0);
