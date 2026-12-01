// pdf.js (4.10.x, legacy) sayfa işçisini yamalar: kelime ici "sahte boşluk" yerine boşluğun genişliğini taşıyan işaret karakteri koyar.
//
// Neden: pdf.js, iki yazı parçası arasındaki boşluk yazı boyutunun %10,2'si ile %60'ı arasındaysa metne kendisi bir " " ekler.
// Harf aralığı (tracking) verilmiş / iki yana yaslanmış dizgilerde (InDesign vb.) bu, kelimelerin ortasına boşluk sokar:
// "uçuyordu" -> "uçuyor du". Gerçek boşlukla sahte boşluk ayırt edilemediği için işaret karakteri kullanılır:
//   U+E000 + round(boşluk / yazı_boyutu * 250)      (boşluk %10,2 -> U+E01A ... %60 -> U+E096)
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
const repl = 'resetLastChars();u.str.push(String.fromCharCode(57344+Math.min(255,Math.round(Math.abs(e)/(u.spaceInFlowMin/.102)*250))))}return!1}';
s = s.replace(needle, repl);
if (!s.startsWith('/* patched')) s = '/* patched by pdf2epub: fake-space markers (see pdf2epub/tools/patch-pdfjs-worker.mjs) */\n' + s;
fs.writeFileSync(dst, s);
console.log('Yama uygulandi:', dst);
