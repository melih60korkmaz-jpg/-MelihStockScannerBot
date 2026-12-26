// Italik (harf egiminden, yazi tipi basina) ve dipnot numarasi (sayfadaki dipnot sirasindan) kurallari
import { _debug as D } from '../../docs/pdf2epub/reflow.mjs';
let fail = 0; const ok = (c, m) => { if (!c) { console.log('HATA:', m); fail = 1; } };
// 1) egim: 12 derece yatik cubuklar italik, dik cubuklar duz
const cubuk = derece => { const w = 90, h = 24, p = new Uint8Array(w * h), t = Math.tan(derece * Math.PI / 180); for (let y = 0; y < h; y++) for (let k = 0; k < 6; k++) for (let d = 0; d < 3; d++) { const x = Math.round(8 + k * 12 + d + (h - 1 - y) * t); if (x < w) p[y * w + x] = 1; } return D.egimAcisi(p, w, h); };
ok(Math.abs(cubuk(0)) <= 1, 'dik: ' + cubuk(0)); ok(Math.abs(cubuk(12) - 12) <= 1, 'yatik: ' + cubuk(12));
ok(D.egimKarari([[10, 20], [11, 9], [3, 4]]) === true, 'italik karari'); ok(D.egimKarari([[0, 20], [1, 30], [12, 5]]) === false, 'duz karari'); ok(D.egimKarari([[4, 40]]) === false, 'arada kalan italik sayilmaz'); ok(D.egimKarari([[12, 5]]) === false, 'az harf');
// 2) italik yazma: metin degismez, onarilmis kelime de eslenir
const blok = (t, page = 1) => ({ type: 'p', cls: '', page, text: t, runs: [{ t }] }), duz = b => b.runs.map(r => r.t).join(''), it = b => b.runs.filter(r => r.ie).map(r => r.t).join('|');
const satir = (...p) => ({ fw: D.harfTipleri(p) }), I = new Set(['Fd2']);
{ const b = blok("Burada Die Welt als Wille kitabından ve Topika'nın sonuçlarına bakılır."), pages = [{ n: 1, lines: [satir(['Burada ', 'Fd1'], ['Die Welt als Wi', 'Fd2']), satir(['Burada', 'Fd1'])] }];
  pages[0].lines = [satir(['Burada ', 'Fd1'], ['Die Welt als Wil-', 'Fd2']), satir(['le', 'Fd2'], [' kitabından ve ', 'Fd1'], ['Topika', 'Fd2'], ["'nın sonuçlanna bakılır.", 'Fd1'])]; const t = duz(b); D.italikYaz([b], pages, I); ok(duz(b) === t, 'metin degisti: ' + duz(b)); ok(it(b) === "Die Welt als Wille|Topika'nın", 'italik: ' + it(b)); }
{ const b = blok('Hiç italik olmayan düz bir cümle.'), p = [{ n: 1, lines: [satir(['Hiç italik olmayan düz bir cümle.', 'Fd1'])] }]; D.italikYaz([b], p, I); ok(!it(b), 'duz cumle'); }
{ const b = { ...blok('Başlık Olan Bir Satır'), type: 'h' }, p = [{ n: 1, lines: [satir(['Başlık Olan Bir Satır', 'Fd2'])] }]; D.italikYaz([b], p, I); ok(!it(b), 'baslik duz kalir'); }
// 3) dipnot
const sup = bs => bs.flatMap(b => b.runs.filter(r => r.sup).map(r => r.t)).join(',');
{ const bs = [blok('Eristik Diyalektik"46 diyeceğim dik başlılığı47 ele alan diyalektik4B tartışma sanatıdır, nefas49 savunmayı amaçlar.so Bir kimse 1995 yılında.'), blok('46 (Bkz. Ekler bölümü.)'), blok('47 Bu sözcük eskidir.'), blok('48 Mantık ve diyalektik.'), blok('49 (: haklı haksız.)'), blok('50 Eristik aynı şeydir.')], st = { report: [] }, r = D.dipnotNo(bs, st);
  ok(sup(bs) === '46,47,48,49,50', 'dipnot: ' + sup(bs)); ok(r.duz === 2 && st.report.length === 2, 'dipnot kaydi'); ok(duz(bs[0]).startsWith('Eristik Diyalektik"46 diyeceğim dik başlılığı47 ele alan diyalektik48 tartışma') && duz(bs[0]).includes('1995 yılında.'), 'dipnot metni: ' + duz(bs[0])); }
{ const bs = [blok('Covid19 salgını ve MP3 dosyası; B12 vitamini de alınmalı, böylece so diye biter.'), blok('Ayrı bir paragraf.')], t = duz(bs[0]); D.dipnotNo(bs, {}); ok(!sup(bs) && duz(bs[0]) === t, 'dipnot olmayan sayi'); }
{ const bs = [blok('Bu kelime48 bir kez, şu kelime48 bir kez daha geçer.'), blok('48 Mantık ve diyalektik.'), blok('49 Başka not.')]; D.dipnotNo(bs, {}); ok(!sup(bs), 'iki aday varsa dokunulmaz'); }
console.log(fail ? 'ITALIK/DIPNOT: BASARISIZ' : 'ITALIK/DIPNOT: TAMAM (egim olcumu, metin degismez, dipnot sirasi)'); process.exit(fail);
