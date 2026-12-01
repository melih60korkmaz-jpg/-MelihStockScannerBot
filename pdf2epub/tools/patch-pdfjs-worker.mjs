// pdf.js (4.10.x, legacy) sayfa işçisini iki yerden yamalar.
//
// YAMA 2 (çift yönlü metin): pdf.js her metin parçasına Unicode çift yönlü algoritmayı (bidi) uygular. Yalnızca rakam/sembol içeren
// parçaları bazen sağdan sola sanıp metni TERS çevirir ("0123456789 (1) [2]" -> "9;8 … }3{ ]2[ )1( 0123456789") ve bazı karakterleri düşürür.
// Yama: metinde Arapça/İbranice/Süryanice vb. (U+0590–08FF, FB1D–FDCF, FDF0–FDFF, FE70–FEFC; FDD0–FDEF kelime-boşluk işaretleridir, hariç) harf yoksa bidi uygulanmaz, parça soldan sağa kalır.
//
// YAMA 1 (sahte boşluk): kelime ici "sahte boşluk" yerine boşluğun genişliğini taşıyan işaret karakteri koyar.
//
// Neden: pdf.js, iki yazı parçası arasındaki boşluk yazı boyutunun %10,2'si ile %60'ı arasındaysa metne kendisi bir " " ekler.
// Harf aralığı (tracking) verilmiş / iki yana yaslanmış dizgilerde (InDesign vb.) bu, kelimelerin ortasına boşluk sokar:
// "uçuyordu" -> "uçuyor du". Gerçek boşlukla sahte boşluk ayırt edilemediği için işaret karakteri kullanılır:
//   U+FDD0 + round((boşluk/yazı_boyutu - 0,1) / 0,5 * 31)      (0,10 em -> U+FDD0 ... 0,60 em -> U+FDEF; 32 kademe)
// U+FDD0–FDEF Unicode'un "karakter olmayan" aralığıdır: hiçbir font bunlara glif eşlemez. (İlk denemede U+E000+ kullandım; pdf.js
// eşlenemeyen glifleri tam o aralığa atadığı için çakışma oldu ve gerçek karakterler boşluk sanıldı.)
// (Fontun kendi boşluk genişliği denendi ama pdf.js bazı fontlarda onu yanlış hesaplıyor; mutlak oran güvenilir.)
// reflow.mjs bu işaretleri belgenin kendi dağılımına bakarak boşluğa ya da hiçliğe çevirir.
//
// Kullanım: node patch-pdfjs-worker.mjs <özgün pdf.worker.min.mjs> <çıktı>
import fs from 'node:fs';
const [,, src, dst] = process.argv;
let s = fs.readFileSync(src, 'utf8');
const needle = 'resetLastChars();u.str.push(" ")}return!1}';
const count = s.split(needle).length - 1;
if (count !== 1) throw new Error(`Yama noktası ${count} kez bulundu (1 bekleniyordu); pdf.js sürümü farklı olabilir.`);
const repl = 'resetLastChars();u.str.push(String.fromCharCode(64976+Math.min(31,Math.max(0,Math.round((Math.abs(e)/(u.spaceInFlowMin/.102)-.1)/.5*31)))))}return!1}';
s = s.replace(needle, repl);
const bidiNeedle = 'const i=bidi(t,-1,e.vertical);return{str:i.str,dir:i.dir,';
if (s.split(bidiNeedle).length !== 2) throw new Error('bidi yama noktasi bulunamadi (pdf.js surumu farkli olabilir).');
s = s.replace(bidiNeedle, 'const i=/[\\u0590-\\u08FF\\uFB1D-\\uFDCF\\uFDF0-\\uFDFF\\uFE70-\\uFEFC]/.test(t)?bidi(t,-1,e.vertical):{str:t,dir:"ltr"};return{str:i.str,dir:i.dir,');
if (!s.startsWith('/* patched')) s = '/* patched by pdf2epub: fake-space markers + no bidi for non-RTL text (see pdf2epub/tools/patch-pdfjs-worker.mjs) */\n' + s;
fs.writeFileSync(dst, s);
console.log('Yama uygulandi:', dst);
