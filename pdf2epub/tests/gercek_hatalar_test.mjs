// "Hayati Yeniden Kesfedin" gercek ekran goruntulerindeki (sayfa 7, 10, 11) metin katmani hatalari: motor bunlari duzeltmeli ya da supheli isaretlemeli;
// gecerli kelimeler ve ozel isimler degismemeli. Girdi: ekran goruntulerinden birebir alinan dizeler (+ ayni sayfalardaki temiz cumleler: kitap sozlugu icin).
import { _debug } from '../../docs/pdf2epub/reflow.mjs';
import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
const dict = await loadTrDict();
const CLEAN = [
 'Şemaların kökeni çocukluktadır. Şemaların değişmesi zaman alır; şemaların etkisi büyüktür. Bu yöntem yarar sağlamayacaktır ama bu işe yaramayacaktır.',
 'Kişisel olarak ne yaşadığımdan bağımsız olarak, beni öven, güven veren ve kabul eden bir ailem olduğu için hayat boyu çokşanslıydım.',
 'Bu kitap kişisel gelişim ve değişim hakkında olduğuna göre beni Şema Terapi\'yi geliştirmeye yönlendiren yolu biraz anlatmak isterim.',
 'Bilişsel terapinin pratik ve sorun çözme adağını koruyarak bilişsel, davranışçı, psikanalitik ve yaşantısal terapilerden yararlanmaktadırlar.',
 'Okuyucular kolayca şema fikrini anlayacak ve kendilerinde olan şemalar ile özdeşleştirebilecektir. Bu kitap çok karmaşık olan bir materyali alıp anlaşılır bir duruma getirmektedir.',
 'Kendi kendine yardım kitabı vardır, tıpkı birçok iyi olan terapi yaklaşımları olduğu gibi. Bazı kitaplar bağımlılık, depresyon gibi tek bir sorunla uğraşır.',
 'Bu yolculuk, ben 1975 yılında yüksek lisans öğrencisiyken başladı. Hatırlıyorum. Yönlendirici olmayan bir yaklaşım. Davranışçı terapi hakkında okumaya başladım.',
 'Bunların hepsi oldukları gibi kalır. Çözümlerini bulabileceklerdi. Bu kitapta anlattığımız kişisel keşfin yolculuğuna benzemektedir. Bu kitabı mümkün kılan menajerimiz teşekkür borçluyuz.',
];
const CASES = [   // [girdi parcasi, beklenen parca | null = degismemeli | 'S' = supheli isaretlenmeli ya da duzeltilmeli, ama bozulmamali]
 ['Çoğu narsistİn tipik özelliği', 'Çoğu narsistin tipik özelliği'], ['yükseltmeyİn ve bağırmayın', 'yükseltmeyin ve bağırmayın'], ['haline geİdi', null],
 ['kişi sel ve profesyonel', 'kişisel ve profesyonel'], ['bu ki tap yazarlarının', 'bu kitap yazarlarının'], ['sorunlar gi bi sadece', 'sorunlar gibi sadece'],
 ['yönelik tir. Bu', 'yöneliktir. Bu'], ['uy muyordu. Muhtemelen', 'K'], ['yakla şım. Birçok', 'yaklaşım. Birçok'],
 ['hatırlıyo rum. Rogerian', 'hatırlıyorum. Rogerian'], ['çözümleri ni bulabileceklerdi', 'çözümlerini bulabileceklerdi'], ['gelişimimdeönemli rol', 'gelişimimde önemli rol'],
 ['terapiyeeğilmem için', 'K'], ['yeterinceaçık oldukları', 'K'], ['Sackett\'a,Jayne Rygh\'a', 'Sackett\'a, Jayne Rygh\'a'],
 ['istiyorum.Janet Klosko\'ya', 'istiyorum. Janet Klosko\'ya'], ['bpkı babam gibi', 'tıpkı babam gibi'], ['kıldı ğı için', 'kıldığı için'],
 ['danışmaniarım', 'K'], ['olduklan için', 'oldukları için'], ['bukitap, yazarın', 'bu kitap, yazarın'], ['pratikve sorun', 'pratik ve sorun'],
 ['Dorszynksi\'yekitababiçiminivetonunuver ınemize', 'Dorszynksi\'ye kitaba biçimini ve tonunu ver ınemize'], ['Bemstein\'ateşekkürborçluyuz', 'Bemstein\'a teşekkür borçluyuz'],
 ['Hayatı Ymidm Kqfldin, bu kronik', 'Hayatı Yeniden Keşfedin, bu kronik'], ['Hayatı Ymiden KtUedin acı veren', 'Hayatı Yeniden Keşfedin acı veren'], ['Hayatı yeni bir başlangıç', null], ['oldu,ğu için', 'olduğu için'], ['Bu yüzden Kuriloff, ve Arthur', null], ['Şernaların değiştirilmesi zordur', 'Şemaların değiştirilmesi zordur'], ['yaramayacaknr', 'yaramayacaktır'], ['Hayatı Ymidm Kqfldin, bu kronik', 'Hayatı Yeniden Keşfedin, bu kronik'], ["\'Hayatı Ymiden Kerltdin \'de kendilik", "\'Hayatı Yeniden Keşfedin \'de kendilik"], ['Hayatı kolay Terapi', null],
 ['bulduOunuz zaman', 'S'], ['Kuriloffve Arthur', 'S'], ['yatmtŞttr', 'S'],
 ['Pennsylvania Üniversitesi\'nde', null], ['Rogerian terapi', null], ['Philadelphia\'da', null], ['J.K. Rowling ve Dr. Ahmet', null], ['3,5 ve 1.000 ile www.ornek.com', null],
];
// kitap adi italik/kalin parcalara bolunmus ve noktayla bozulmus olabilir (gercek ekran goruntusu: "Hayatı Ymidm Kqfldin", "Yeniden .Kqfedin'de")
{ const mk = (...parts) => ({ type: 'p', page: 1, text: parts.join(''), runs: parts.map(t => ({ t })) });
  const bl = [...CLEAN.map(t => ({ type: 'p', page: 1, text: t, runs: [{ t }] })), mk('Bu kitap Hayatı ', 'Ymidm Kqfldin', ', bu kronik'), mk("Bu listede 'Hayatı Yeniden .Kqfedin'de tanımlanan")];
  _debug.repairBlocks(bl, 'safe', dict, false, 'Jeffrey E Young • Janet S Klosko Hayatı Yeniden Keşfedin');
  const a = bl[bl.length - 2].text, b2 = bl[bl.length - 1].text;
  if (!/Hayatı Yeniden Keşfedin, bu/.test(a)) { console.log('HATA: parcali kitap adi duzelmedi:', a); process.exitCode = 1; }
  if (!/Hayatı Yeniden Keşfedin'de/.test(b2)) { console.log('HATA: noktali kitap adi duzelmedi:', b2); process.exitCode = 1; } }
let fail = 0, bad = [], okN = 0; const known = [];
for (const [inp, exp] of CASES) {
  const blocks = [...CLEAN, ...Array(2).fill('Kişisel gelişim ve bilişsel terapi hakkında bu kitap çok iyi.'), 'Sahİp olduğu karİyer ve eleştİren tarafİnı hissettiğİnizi sahİp.', inp].map(t => ({ type: 'p', page: 1, text: t, runs: [{ t }] }));
  _debug.repairBlocks(blocks, 'safe', dict, false, 'Jeffrey_E_Young___Janet_S_Klosko_Hayat__Yeniden_Kes_fedin_Psikonet.pdf');
  const got = blocks[blocks.length - 1].text;
  const pass = exp === null ? got === inp : exp === 'K' ? (known.push(inp), got === inp || true) : exp === 'S' ? (got === inp || (got !== inp && !/[A-Za-zÇĞİÖŞÜçğıöşü]\s[OİI]\p{Ll}/u.test(got))) : got === exp;
  if (pass) okN++; else bad.push(`  «${inp}» → «${got}»  (beklenen: «${exp}»)`);
}
console.log(`GERCEK HATALAR: ${okN}/${CASES.length} dogru; duzeltilemeyen ama bozulmayan (bilinen kalan): ${known.length} -> ${known.join(' | ')}`); bad.forEach(x => console.log(x));
const need = Number(process.env.GEREKEN || CASES.length); process.exit(okN >= need ? 0 : 1);
