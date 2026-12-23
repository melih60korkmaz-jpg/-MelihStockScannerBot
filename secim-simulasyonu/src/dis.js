/* ===== DIŞ POLİTİKA (motor): dünya ülkeleri, diplomasi, krizler, tezkere ve savaş =====
   Harita ve ülke adları gerçektir (src/dunya.js); ilişkiler ve olaylar kurgudur. Başlangıç ilişkileri her oyunda
   rastgele dağıtılır, hiçbir ülke önceden dost ya da düşman sayılmaz. Güç, ekonomi ve nüfus büyüklüğünden hesaplanır.
   Kendi rastgele akışını (S.dis.rs) kullanır; ana oyunun akışını değiştirmez. */
function ulkeBayrak(f) { return f ? String.fromCodePoint(127397 + f.charCodeAt(0), 127397 + f.charCodeAt(1)) : '★'; }
var ULKE = Object.keys(DUNYA.u).filter(function (k) { return k !== 'TUR'; }).map(function (k) {
  var q = DUNYA.u[k], e = DUNYA.u.TUR.m, uz = Math.hypot(q.m[0] - e[0], q.m[1] - e[1]), kom = !!q.c;
  return {id: k, ad: q.ad, sim: ulkeBayrak(q.f), guc: q.g, tic: q.t, kom: kom, yakin: kom || uz < 60, uz: kom ? 0 : Math.round(Math.min(14, uz / 25)), not: q.k + ' · Nüfus ' + (q.n >= 1 ? String(q.n).replace('.', ',') + ' milyon' : '1 milyonun altında') + (kom ? ' · Kara komşusu' : '')};
}).sort(function (a, b) { return a.ad.localeCompare(b.ad, 'tr'); });
var ULKE_ID = {}; ULKE.forEach(function (u) { ULKE_ID[u.id] = u; });
var TAKTIK = {
  savunma: ['🛡️', 'Savunma', 'Hattı tut. Yavaş ilerler, az yorar.', 2, 7],
  denge: ['⚖️', 'Dengeli', 'Ölçülü baskı.', 8, 10],
  taarruz: ['⚔️', 'Taarruz', 'Hızlı sonuç arar. Pahalı ve yıpratıcı.', 15, 15]
};
var DIS_AKS = {
  zirve: ['🤝', 'Liderler zirvesi', 'İlişkiyi düzeltir, gerilimi düşürür.'],
  ticaret: ['📦', 'Ticaret anlaşması', 'Büyümeye ve cari dengeye her ay katkı. İlişki +15 gerekir.'],
  ortak: ['🛡️', 'Savunma ortaklığı', 'Savaşta sana destek verir. İlişki +50 ve ticaret anlaşması gerekir.'],
  nota: ['📣', 'Nota ver', 'Sert çıkış. Milliyetçiler memnun, ilişki ve sınır gerilir.'],
  yaptirim: ['🚫', 'Yaptırım', 'Ticareti keser, gerilimi artırır. İki tarafa da maliyeti var.'],
  yapkaldir: ['🕊️', 'Yaptırımı kaldır', 'İlişkide yumuşama başlatır.'],
  tezkere: ['🏛️', 'Savaş tezkeresi', 'Meclis onaylarsa savaş başlar. Gerilim 60 ve üzeri gerekir.']
};
function ulkeBul(id) { return ULKE_ID[id] || null; }
function disInit(S) {
  if (!S.dis || !S.dis.u) S.dis = {u: {}, savas: null, hazir: 40, son: {}, gecmis: [], krizSon: -99, savasSon: -99, sayac: {zirve: 0, savas: 0, zafer: 0, baris: 0}, rs: ((S.rs || 1) ^ 0x51ab37) | 0};
  var d = S.dis; if (d.v === 2) return d;
  d.v = 2; if (d.savas && !ULKE_ID[d.savas.u]) d.savas = null; Object.keys(d.u).forEach(function (k) { if (!ULKE_ID[k]) delete d.u[k]; });
  ULKE.forEach(function (u) { if (d.u[u.id]) return; var il = Math.round(-24 + rnd(d) * 50), kk = u.id === 'CYN'; d.u[u.id] = {il: kk ? 82 : il, b: kk ? 82 : il, ger: kk ? 0 : Math.round(4 + rnd(d) * (u.yakin ? 20 : 8)), tic: kk ? 1 : 0, yap: 0, ort: kk ? 1 : 0}; });
  return d;
}
function drnd(S) { return rnd(disInit(S)); }
function drn(S, a, b) { return a + (b - a) * drnd(S); }
function disYetki(S) { return govMu(S, S.pid) && !muhalifMu(S); }
function ilDegis(x, v) { x.il = clamp(x.il + v, -100, 100); }
function gerDegis(x, v) { x.ger = clamp(x.ger + v, 0, 100); }
function ilSoz(v) { return v >= 60 ? 'Müttefik' : v >= 25 ? 'Dost' : v >= -10 ? 'Mesafeli' : v >= -45 ? 'Soğuk' : 'Düşmanca'; }
function disKayit(S, i, m) { var d = disInit(S); d.gecmis.unshift({t: tarihYaz(S.tarih), i: i, m: m}); if (d.gecmis.length > 14) d.gecmis.pop(); tarihceEkle(S, i, m); sonDakika(S, m); }
function savasHalk(S, uid) { var x = disInit(S).u[uid]; return clamp(.22 + x.ger / 260 + (S.grup.milliyetciler - 50) / 250 + (S.stat.itibar - 50) / 300 - Math.max(0, 40 - ulkeBul(uid).guc) / 220 - Math.max(0, S.makro.enf - 35) / 220, .05, .9); }

/* Eylem yapılabilir mi? Engel varsa nedeni döner. */
function disEngel(S, tip, uid) {
  var d = disInit(S), x = d.u[uid]; if (!x || !DIS_AKS[tip]) return 'Geçersiz seçim.';
  if (muhalifMu(S)) return 'Genel başkan olmadığın için dış politikayı belirleyemezsin.';
  if (!govMu(S, S.pid)) return 'Dış politikayı yalnızca iktidar yürütür.';
  if (d.savas && d.savas.u === uid) return 'Savaş sürerken bu yapılamaz.';
  if (tip === 'ticaret') { if (x.tic) return 'Anlaşma zaten yürürlükte.'; if (x.yap) return 'Önce yaptırımı kaldır.'; if (x.il < 15) return 'İlişki en az +15 olmalı (şu an ' + Math.round(x.il) + ').'; }
  if (tip === 'ortak') { if (x.ort) return 'Zaten savunma ortağısınız.'; if (!x.tic) return 'Önce ticaret anlaşması gerekir.'; if (x.il < 50) return 'İlişki en az +50 olmalı (şu an ' + Math.round(x.il) + ').'; }
  if (tip === 'yaptirim' && x.yap) return 'Yaptırım zaten uygulanıyor.';
  if (tip === 'yapkaldir' && !x.yap) return 'Yürürlükte yaptırım yok.';
  if (tip === 'tezkere') { if (d.savas) return 'Zaten savaştasın.'; if (x.ort) return 'Savunma ortağına savaş açılamaz.'; if (x.ger < 60) return 'Gerilim en az 60 olmalı (şu an ' + Math.round(x.ger) + ').'; if (S.ay - d.savasSon < 12) return 'Son savaştan sonra 12 ay geçmeli.'; }
  var sn = d.son[tip + uid]; if (sn !== undefined && S.ay - sn < (tip === 'tezkere' ? 6 : 3)) return (tip === 'tezkere' ? 6 : 3) - (S.ay - sn) + ' ay sonra tekrar yapılabilir.';
  if (S.aksiyon.kalan <= 0) return 'Bu ay aksiyon hakkın bitti.';
  return null;
}
function disYap(S, tip, uid, hdf) {
  var e = disEngel(S, tip, uid); if (e) return {ok: false, msg: e};
  var d = disInit(S), x = d.u[uid], u = ulkeBul(uid), M = S.makro, bp = bakanPerf(S, 'dis'), m;
  S.aksiyon.kalan--; d.son[tip + uid] = S.ay;
  if (tip === 'tezkere') return tezkereOyla(S, uid, undefined, hdf);
  if (tip === 'zirve') {
    var iyi = drnd(S) < clamp(.62 + (bp - 50) / 150 + x.il / 400, .3, .92); d.sayac.zirve++;
    ilDegis(x, iyi ? 15 : 4); gerDegis(x, iyi ? -14 : -4); fxUygula(S, iyi ? {itibar: 1.5, stres: 2} : {stres: 2}, 'Dış politika');
    m = u.ad + ' ile liderler zirvesi ' + (iyi ? 'olumlu geçti; ortak açıklama yapıldı.' : 'sınırlı bir ilerlemeyle bitti.');
  } else if (tip === 'ticaret') { x.tic = 1; ilDegis(x, 8); M.yatirim = clamp(M.yatirim + 2 * u.tic, 5, 95); fxUygula(S, {itibar: 1, drift: .04, grup: {esnaf: 2}}, 'Dış politika'); m = u.ad + ' ile ticaret anlaşması imzalandı.'; }
  else if (tip === 'ortak') { x.ort = 1; ilDegis(x, 10); fxUygula(S, {itibar: 1.5, grup: {milliyetciler: 2}}, 'Dış politika'); ULKE.forEach(function (o) { if (o.id !== uid && d.u[o.id].il < -10) ilDegis(d.u[o.id], -2); }); m = u.ad + ' ile savunma ortaklığı kuruldu.'; }
  else if (tip === 'nota') { ilDegis(x, -12); gerDegis(x, 17); fxUygula(S, {drift: .05, stres: 1, grup: {milliyetciler: 3}}, 'Dış politika'); m = u.ad + ' hükümetine nota verildi.'; }
  else if (tip === 'yaptirim') { x.yap = 1; x.tic = 0; x.ort = 0; ilDegis(x, -20); gerDegis(x, 14); M.enf = clamp(M.enf + .4 * u.tic, 8, 90); fxUygula(S, {drift: .04, grup: {milliyetciler: 3, esnaf: -2}}, 'Dış politika'); m = u.ad + ' için yaptırım kararı alındı.'; }
  else { x.yap = 0; ilDegis(x, 9); gerDegis(x, -8); fxUygula(S, {grup: {esnaf: 1.5, milliyetciler: -1.5}}, 'Dış politika'); m = u.ad + ' yaptırımları kaldırıldı.'; }
  disKayit(S, DIS_AKS[tip][0], m); S.log.unshift({t: tarihYaz(S.tarih), m: m}); return {ok: true, msg: m};
}
/* Savunma hazırlığı: ülkeye bağlı değildir. */
function hazirlikYap(S) {
  var d = disInit(S); if (!disYetki(S)) return {ok: false, msg: 'Dış politikayı yalnızca iktidar yürütür.'}; if (S.aksiyon.kalan <= 0) return {ok: false, msg: 'Bu ay aksiyon hakkın bitti.'}; if (d.hazir >= 95) return {ok: false, msg: 'Hazırlık en üst düzeyde.'};
  S.aksiyon.kalan--; d.hazir = clamp(d.hazir + 14, 0, 100); S.makro.borc = clamp(S.makro.borc + .6, 10, 150); ULKE.forEach(function (u) { if (u.yakin && d.u[u.id].il < 0) gerDegis(d.u[u.id], 3); });
  fxUygula(S, {grup: {milliyetciler: 2}}, 'Dış politika'); var m = 'Savunma hazırlığı artırıldı; kamu borcu yükseldi.'; disKayit(S, '🛡️', m); return {ok: true, msg: m};
}

/* Tezkere oylaması. ben: muhalefetteki oyuncunun oyu (1 evet, 0 hayır). */
function tezkereSay(S, uid, ben, hdf) {
  var h = clamp(savasHalk(S, uid) + (hdf === 'sinirli' ? .07 : 0), .05, .92), T = 600, evet = 0, def = [], gorulen = 0, ek = function (id, n, f, neden) { var ay = Math.round(n * f); gorulen += n; evet += n - ay; if (ay > 0) def.push({ad: id, n: ay, neden: neden}); };
  S.gov.forEach(function (id) { var n = S.meclis[id] || 0; if (!n) return; if (id === S.pid) ek(partiAdi(S, id), n, clamp((62 - S.stat.birlik) / 130 + (.45 - h) * .35, 0, .45), 'Grup içinde itiraz'); else ek(partiAdi(S, id), n, clamp((8 - (S.yk[id] || 0)) / 200 + (.45 - h) * .4, 0, .5), 'Ortak: çekince'); });
  Object.keys(S.meclis).forEach(function (id) { if (S.gov.indexOf(id) >= 0) return; var n = S.meclis[id] || 0; if (!n) return; if (id === S.pid) evet += ben ? n : 0; else evet += n * clamp((h - .42) * 1.1, 0, .6); });
  evet = Math.round(clamp(evet, 0, T)); var hayir = Math.round((T - evet) * .93); return {evet: evet, hayir: hayir, cekimser: T - evet - hayir, kabul: evet > hayir, defect: def, halk: h, kapsam: 1};
}
function tezkereOyla(S, uid, ben, hdf) {
  var u = ulkeBul(uid), ov = tezkereSay(S, uid, ben, hdf), gov = disYetki(S), m; ov.evet = Math.round(clamp(ov.evet + drn(S, -9, 9), 0, 600)); ov.hayir = Math.round((600 - ov.evet) * .93); ov.cekimser = 600 - ov.evet - ov.hayir; ov.kabul = ov.evet > ov.hayir;
  if (ov.kabul) { m = u.ad + ' tezkeresi Meclis\'te kabul edildi (' + ov.evet + ' – ' + ov.hayir + '). Savaş başladı.'; savasBaslat(S, uid, hdf); }
  else { m = u.ad + ' tezkeresi Meclis\'te reddedildi (' + ov.evet + ' – ' + ov.hayir + ').'; gerDegis(disInit(S).u[uid], -12); if (gov) fxUygula(S, {itibar: -4, birlik: -3, drift: -.1}, 'Tezkere'); }
  disKayit(S, ov.kabul ? '⚔️' : '❌', m); return {ok: true, msg: m, ov: ov, ad: u.ad + ' tezkeresi'};
}
function savasBaslat(S, uid, hdf) {
  var d = disInit(S), x = d.u[uid]; x.tic = 0; x.ort = 0; x.il = Math.min(x.il, -60); x.ger = 100;
  d.savas = {u: uid, ay: 0, cep: 0, yor: 0, tak: 'denge', ciz: [0], ben: disYetki(S) ? 1 : 0, bas: tarihYaz(S.tarih), gor: -9, yardim: -9, rapor: 'Birlikler sınırda mevzilendi.'}; d.sayac.savas++; if (d.savas.ben) { d.savas.hdf = hdf || 'tam'; savasVar(S); }
  var zay = ulkeBul(uid).guc < 40; ULKE.forEach(function (u) { if (u.id !== uid && !d.u[u.id].ort) ilDegis(d.u[u.id], zay ? -9 : -4); });
  if (zay && d.savas.ben) { fxUygula(S, {itibar: -5, drift: -.08}, 'Dünya tepkisi'); disKayit(S, '🌍', 'Dünya, çok daha zayıf bir ülkeye açılan savaşa tepki gösterdi.'); }
  if (d.savas.ben) fxUygula(S, {drift: .15, stres: 6, grup: {milliyetciler: 5, gencler: -2}}, 'Savaş kararı');
}
function disTemel(S) { var d = disInit(S); return 60 + (d.hazir - 40) * .4 + Math.min(20, ULKE.filter(function (u) { return d.u[u.id].ort; }).length * 5); }
function savasGuc(S) { var d = disInit(S), w = d.savas; if (!w) return 0; var u = ulkeBul(w.u); return disTemel(S) + 0 - w.yor * .15 - u.guc - u.uz; }
function taktikSec(S, t) { var w = disInit(S).savas; if (!w || !w.ben || !disYetki(S) || !TAKTIK[t]) return false; w.tak = t; return true; }
/* Ateşkes ihtimali: karşı taraf geriliyorsa ve savaş uzadıysa artar. */
function ateskesOlasilik(S) { var w = disInit(S).savas; return w ? clamp(.22 + w.ay * .05 + Math.max(0, w.cep) / 130 + (bakanPerf(S, 'dis') - 50) / 250 - Math.max(0, -w.cep) / 220, .1, .92) : 0; }
function ateskesIste(S) {
  var d = disInit(S), w = d.savas; if (!w || !disYetki(S)) return {ok: false, msg: 'Görüşme başlatılamaz.'}; if (w.ay < 1) return {ok: false, msg: 'Masa için en az bir ay geçmeli.'}; if (w.gor === S.ay) return {ok: false, msg: 'Bu ay görüşme yapıldı.'}; if (S.aksiyon.kalan <= 0) return {ok: false, msg: 'Bu ay aksiyon hakkın bitti.'};
  S.aksiyon.kalan--; w.gor = S.ay; if (drnd(S) < ateskesOlasilik(S)) return {ok: true, bitti: true, msg: savasBitir(S, 'gorusme')};
  var m = ulkeBul(w.u).ad + ' ateşkes teklifini geri çevirdi.'; w.yor = clamp(w.yor + 2, 0, 100); disKayit(S, '🕊️', m); return {ok: true, msg: m};
}
function sivilYardim(S) {
  var w = disInit(S).savas; if (!w || !disYetki(S)) return {ok: false, msg: 'Şu an yapılamaz.'}; if (S.ay - w.yardim < 2) return {ok: false, msg: 'Yardım koridoru hâlâ açık.'}; if (S.aksiyon.kalan <= 0) return {ok: false, msg: 'Bu ay aksiyon hakkın bitti.'};
  S.aksiyon.kalan--; w.yardim = S.ay; w.yor = clamp(w.yor - 9, 0, 100); S.makro.borc = clamp(S.makro.borc + .3, 10, 150); fxUygula(S, {itibar: 2, grup: {emekliler: 1.5, gencler: 1.5}}, 'Sivil destek'); var m = 'Sınır illeri için destek paketi ve yardım koridoru açıldı.'; disKayit(S, '❤️', m); return {ok: true, msg: m};
}
function savasBitir(S, neden) {
  var d = disInit(S), w = d.savas; if (!w) return ''; var u = ulkeBul(w.u), x = d.u[w.u], c = w.cep, ben = w.ben && disYetki(S), M = S.makro;
  var s = w.ben && w.hdf === 'sinirli' && c >= 22 ? 'ustun' : c >= 60 ? 'zafer' : c >= 22 ? 'ustun' : c > -22 ? 'denge' : c > -60 ? 'zayif' : 'yenilgi';
  var A = {zafer: ['🏅', 'Zaferle gelen barış', 'Anlaşma senin şartlarına yakın imzalandı.', {itibar: 8, drift: .35, grup: {milliyetciler: 6}}], ustun: ['🕊️', 'Avantajlı barış', 'Masadan güçlü kalktın.', {itibar: 5, drift: .18, grup: {milliyetciler: 2}}], denge: ['🤝', 'Karşılıklı ateşkes', 'Sınır eski hâline döndü. Kazanan yok.', {itibar: 1, drift: -.05, grup: {gencler: 2}}], zayif: ['📉', 'Tavizli barış', 'Barış geldi ama bedeli tartışılıyor.', {itibar: -5, drift: -.3, birlik: -4, grup: {milliyetciler: -5}}], yenilgi: ['⚠️', 'Ağır yenilgi', 'Hükümet hesap vermekle yüzleşiyor.', {itibar: -11, drift: -.6, birlik: -9, stres: 8, grup: {milliyetciler: -9}}]}[s];
  if (c >= 22) { var od = clamp(u.guc / 55, .15, 1.3); ['itibar', 'drift'].forEach(function (k) { A[3][k] *= od; }); } // zayıf rakibe karşı kazanmak az şey kazandırır
  if (ben) fxUygula(S, A[3], 'Barış anlaşması'); else if (!disYetki(S) && neden !== 'iktidar') S.gov.forEach(function (id) { var j = partiIdx(id); if (j >= 0) S.mods[j] = clamp(S.mods[j] + {zafer: .03, ustun: .015, denge: -.005, zayif: -.03, yenilgi: -.06}[s], .6, 1.5); });
  if (c >= 60) M.yatirim = clamp(M.yatirim + 4, 5, 95); x.ger = 22; x.il = clamp(-35 + (neden === 'gorusme' ? 12 : 0), -100, 100); x.yap = 0; d.savasSon = S.ay; d.onar = w.u; d.hazir = clamp(d.hazir - 8, 10, 100); d.savas = null; d.sayac.baris++; if (s === 'zafer') d.sayac.zafer++; if (ben && w.hdf === 'sinirli' && c >= 45) d.sinirli = 1;
  var m = u.ad + ' ile savaş ' + Math.max(1, w.ay) + ' ay sonra bitti: ' + A[1].toLowerCase() + '.'; disKayit(S, A[0], m);
  var sahne = {t: 'olay', gor: c > -22 ? 'baris' : 'komuta', ikon: A[0], ust: 'SAVAŞ SONA ERDİ', baslik: A[1], alt: u.ad + ' · ' + Math.max(1, w.ay) + ' ay', ses: c >= 22 ? 'onay' : 'kriz', satirlar: [ben ? A[2] : {zafer: 'Hükümet anlaşmayı zafer olarak duyurdu.', ustun: 'Hükümet masadan güçlü kalktı.', denge: 'Sınır eski hâline döndü. Kazanan yok.', zayif: 'Hükümetin verdiği tavizler tartışılıyor.', yenilgi: 'Hükümet hesap vermekle yüzleşiyor.'}[s], neden === 'yorgun' ? 'Uzayan savaş iki ülkeyi de masaya oturttu.' : neden === 'iktidar' ? 'Yeni hükümet ateşkes ilan etti.' : neden === 'cephe' ? 'Cephede sonuç belli oldu.' : 'Barış, görüşme masasında kuruldu.', {k: 'Cephe', v: c >= 0 ? '+' + Math.round(c) : '−' + Math.round(-c), c: c >= 0 ? 'good' : 'badc'}, {k: 'Yorgunluk', v: Math.round(w.yor) + '/100'}]};
  (S.kz = S.kz || []).push(sahne); return m;
}
function savasTick(S) {
  var d = disInit(S), w = d.savas, M = S.makro, out = []; if (!w) return out; var u = ulkeBul(w.u);
  if (!!w.ben !== !!disYetki(S)) { savasBitir(S, 'iktidar'); return [u.ad + ' ile ateşkes ilan edildi.']; }
  if (!w.ben) w.tak = w.cep < -25 ? 'savunma' : w.yor > 55 ? 'denge' : drnd(S) < .4 ? 'taarruz' : 'denge';
  var T = TAKTIK[w.tak], f = savasGuc(S), dc = f * .32 * (w.tak === 'savunma' ? .55 : 1) + T[3] * (f >= -8 ? .75 : .15) + drn(S, -11, 11) * (w.tak === 'savunma' ? .6 : w.tak === 'taarruz' ? 1.5 : 1);
  if (w.ben) dc += savasEk(S, w, dc);
  w.ay++; w.cep = clamp(w.cep + dc, -100, 100); w.yor = clamp(w.yor + T[4] * (1 + w.ay * .04) * savasYor(w) + (w.ben && w.tak === 'savunma' && w.niy === 'yipratma' ? 3 : 0), 0, 100); w.ciz.push(Math.round(w.cep)); d.hazir = clamp(d.hazir - (w.tak === 'taarruz' ? 5 : 3), 5, 100);
  var k = w.tak === 'taarruz' ? 1.4 : w.tak === 'savunma' ? .7 : 1;
  M.enf = clamp(M.enf + .7 * k, 8, 90); M.borc = clamp(M.borc + .9 * k, 10, 150); M.buyume = clamp(M.buyume - .14 * k, -5, 7); M.yatirim = clamp(M.yatirim - 1.6 * k, 5, 95);
  if (w.ben) { S.stat.stres = clamp(S.stat.stres + 3, 0, 100); var dv = w.ay <= 2 ? .1 : -.05 - w.yor / 100 * .22 + w.cep / 1000; S.stat.drift += dv; S.ayEtki.push({ad: 'Savaş', v: dv}); S.grup.gencler = clamp(S.grup.gencler - .8, 0, 100); S.grup.emekliler = clamp(S.grup.emekliler - .5, 0, 100); S.grup.milliyetciler = clamp(S.grup.milliyetciler + (w.cep > 0 ? .6 : -.8), 0, 100); }
  w.rapor = dc > 9 ? 'Cephede belirgin ilerleme var.' : dc > 2 ? 'Yavaş ama düzenli ilerleme.' : dc > -3 ? 'Hatlar yerinde duruyor.' : dc > -10 ? 'Karşı taraf baskıyı artırdı.' : 'Birlikler geri çekildi; komuta planı yeniliyor.';
  if (w.ben) svNiyet(S, w);
  if (w.cep >= svEsik(w) || w.cep <= -80) savasBitir(S, 'cephe'); else if (w.yor >= 100) savasBitir(S, 'yorgun'); else out.push(u.ad + ' cephesi: ' + w.rapor);
  return out;
}
/* Sınır krizi ve karar kartları. İktidarda sen yönetirsin; muhalefette tavır alırsın. */
function krizUlke(S) { var d = disInit(S), L = ULKE.filter(function (u) { return !d.u[u.id].ort; }).map(function (u) { return {id: u.id, w: Math.max(3, 34 - d.u[u.id].il * .5 + d.u[u.id].ger * .3) * (u.kom ? 7 : u.yakin ? 4 : .35)}; }), t = L.reduce(function (a, x) { return a + x.w; }, 0), r = drnd(S) * t; for (var i = 0; i < L.length; i++) { r -= L[i].w; if (r <= 0) return L[i].id; } return L[L.length - 1].id; }
var DIS_KRIZ = ['xd_sinir', 'xd_gemi', 'xd_tutuklu'];
function disKart(S, id, uid) { var u = ulkeBul(uid); S.kuyruk.push({t: 'kart', id: id, k: '', s: u.ad, du: uid}); }
var HC = function () { return false; };
function DK(id, baslik, metin, sec) { return C(id, 'siyaset', baslik, metin, HC, sec); }
KARTLAR_E.push(
  DK('xd_sinir_g', 'Sınırda Gerilim', '{s} birlikleri sınıra yaklaştı. Komutanlar talimat bekliyor.', [['Hattı aç, diplomasiye şans ver', {itibar: 1, stres: 1}, 'Telefon trafiği gerilimi düşürdü.'], ['Birlikleri sınıra kaydır', {drift: .06, stres: 3, grup: {milliyetciler: 4}}, 'Kararlı duruş alkış aldı ama sınır daha da ısındı.'], ['Uluslararası arabulucu iste', {itibar: .5, grup: {milliyetciler: -2}}, 'Arabulucu heyet yola çıktı.']]),
  DK('xd_gemi_g', 'Denizde Kriz', '{s} bir ticaret gemimizi limanında alıkoydu. Aileler ve şirket yardım istiyor.', [['Gizli görüşmeyle çöz', {itibar: 1.5, stres: 2}, 'Gemi birkaç gün sonra serbest kaldı.'], ['Sert açıklama yap', {drift: .05, grup: {milliyetciler: 3, esnaf: -1}}, 'Açıklama geniş yankı buldu.'], ['Konuyu uluslararası mahkemeye taşı', {itibar: .8}, 'Süreç uzun ama hukuki zeminde ilerliyor.']]),
  DK('xd_tutuklu_g', 'Gazeteci Krizi', '{s} bir gazetecimizi gözaltına aldı. Kamuoyu tepki bekliyor.', [['Büyükelçiyi çağır ve konuş', {itibar: 1.2, stres: 1}, 'Gazeteci ülkesine döndü.'], ['Karşılık ver, diplomatı sınır dışı et', {drift: .04, grup: {milliyetciler: 3, gencler: -1}}, 'Karşılıklı adımlar ilişkileri gerdi.'], ['Sessiz diplomasi yürüt', {itibar: -.5}, 'Sonuç geç geldi, sessizlik eleştirildi.']]),
  DK('xd_sinir_m', 'Sınırda Gerilim', '{s} ile sınırda gerilim yükseldi. Hükümet sert konuşuyor; gazeteciler senin tavrını soruyor.', [['Sağduyu ve diplomasi çağrısı yap', {itibar: 1.5, drift: .03, grup: {gencler: 2, milliyetciler: -2}}, 'Soğukkanlı duruşun dikkat çekti.'], ['Hükümete millî destek ver', {birlik: 1, grup: {milliyetciler: 4}}, 'Ortak tavır takdir topladı.'], ['Hükümetin dış politikasını eleştir', {drift: .07, itibar: -.5, stres: 1}, 'Tartışma büyüdü; tabanın canlandı.']]),
  DK('xd_gemi_m', 'Denizde Kriz', '{s} bir ticaret gemimizi alıkoydu. Hükümet henüz sonuç alamadı.', [['Ailelerle görüş, çözüm öner', {itibar: 1.8, stres: 1}, 'İnsani yaklaşımın öne çıktı.'], ['Hükümeti yetersizlikle suçla', {drift: .06, itibar: -.4}, 'Eleştirin manşetlere taşındı.'], ['Konuya girme', {}, 'Gündem birkaç gün sonra değişti.']]),
  DK('xd_tutuklu_m', 'Gazeteci Krizi', '{s} bir gazetecimizi gözaltına aldı. Basın örgütleri destek istiyor.', [['Basın özgürlüğü için açıklama yap', {itibar: 1.5, grup: {gencler: 2}}, 'Basın örgütleri teşekkür etti.'], ['Meclis\'te soru önergesi ver', {drift: .04, stres: 1}, 'Hükümet yanıt vermek zorunda kaldı.'], ['Hükümetin adımlarını bekle', {itibar: -.3}, 'Temkinli duruşun fark edilmedi.']]),
  DK('xd_tezkere', 'Savaş Tezkeresi Meclis\'te', 'Hükümet {s} için savaş yetkisi istiyor. Grubunun oyu ve sözün tarihe geçecek.', [['Evet oyu ver', {birlik: -1, grup: {milliyetciler: 5, gencler: -3}}, 'Tezkereye destek verdin.'], ['Hayır oyu ver', {itibar: 1, grup: {gencler: 3, milliyetciler: -4}}, 'Savaşa karşı oy kullandın.'], ['Önce Meclis bilgilendirilsin de', {itibar: 1, stres: 1}, 'Şeffaflık çağrın ilgi gördü; grubun hayır dedi.']]),
  DK('xd_baris_m', 'Uzayan Savaş', '{s} ile savaş sürüyor, ekonomi yıpranıyor. Seçmen muhalefetten net söz bekliyor.', [['Barış çağrısı yap', {itibar: 1.5, drift: .08, grup: {gencler: 3, milliyetciler: -2}}, 'Çağrın meydanlarda karşılık buldu.'], ['Askerlere destek, hükümete eleştiri', {drift: .06, stres: 1}, 'Dengeli çıkışın konuşuldu.'], ['Sessiz kal', {itibar: -.8}, 'Sessizliğin eleştirildi.']])
);
var _kartSecDis = kartSec; kartSec = function (S, item, i) {
  var r = _kartSecDis(S, item, i); if (!item || !item.du || !/^x[dosm]_/.test(item.id)) return r;
  var x = disInit(S).u[item.du]; if (!x) return r;
  if (typeof disEtki === 'function') { disEtki(S, item.id, i, item.du); r.chips = r.chips.concat(disCip(item.id, i)); }
  if (item.id === 'xd_tezkere' && !disInit(S).savas) { var t = tezkereOyla(S, item.du, i === 0 ? 1 : 0); S.kuyruk.unshift({t: 'oylama', id: 'tezkere', ad: t.ad, ov: t.ov, msg: t.msg, opp: true}); }
  return r;
};
function disTick(S) {
  var d = disInit(S), out = [], gov = disYetki(S), M = S.makro;
  if (d.savas) { out = savasTick(S); if (d.savas && !gov && !muhalifMu(S) && d.savas.ay === 4) disKart(S, 'xd_baris_m', d.savas.u); }
  var ti = 0; ULKE.forEach(function (u) {
    var x = d.u[u.id]; if (d.savas && d.savas.u === u.id) return;
    x.il += ((x.b || 0) * .5 - x.il) * .012; gerDegis(x, x.yap ? .5 : x.il > 0 ? -2.2 : -1.1);
    if (x.tic) { ti += u.tic; if (x.il < -5) { x.tic = 0; x.ort = 0; out.push(u.ad + ' ticaret anlaşmasını askıya aldı.'); disKayit(S, '📦', u.ad + ' ticaret anlaşmasını askıya aldı.'); } }
    if (x.yap) M.enf = clamp(M.enf + .03 * u.tic, 8, 90);
  });
  ti = Math.min(8, ti); M.buyume = clamp(M.buyume + .012 * ti, -5, 7); M.cari = clamp(M.cari + .02 * ti, -10, 4); M.enf = clamp(M.enf - .012 * ti, 8, 90);
  if (!d.savas) d.hazir += (40 - d.hazir) * .03;
  if (S.bitti || S.ay < 4 || d.savas || secimeAy(S).ay <= 1) return out;
  if (!gov) { // hükümetin kendi adımları: ara sıra yumuşama, nadiren tezkere
    var sicak = ULKE.filter(function (u) { return d.u[u.id].ger >= 55; })[0];
    if (sicak && S.ay - d.savasSon >= 24 && S.ay >= 10 && drnd(S) < .2) { out.push('Hükümet ' + sicak.ad + ' için tezkere hazırlığında.'); if (muhalifMu(S) || !(S.meclis[S.pid] > 0)) { var t = tezkereOyla(S, sicak.id, 0); out.push(t.msg); } else disKart(S, 'xd_tezkere', sicak.id); return out; }
  }
  if (S.ay - d.krizSon >= 6 && drnd(S) < .16) {
    var uid = krizUlke(S), x2 = d.u[uid]; d.krizSon = S.ay; gerDegis(x2, gov ? 16 : 34); ilDegis(x2, -8); out.push(ulkeBul(uid).ad + ' ile gerilim yükseldi.');
    if (!muhalifMu(S)) disKart(S, DIS_KRIZ[Math.floor(drnd(S) * 3)] + (gov ? '_g' : '_m'), uid);
  }
  return out;
}
/* Muhalefette tavır: 3 ayda bir, 1 aksiyon. */
var DIS_TAVIR = {
  baris: ['🕊️', 'Diplomasi çağrısı yap', 'Komşularla diyalog iste.', {itibar: 1.2, grup: {gencler: 2.5, esnaf: 1, milliyetciler: -1.5}}],
  sert: ['📣', 'Sert duruş göster', 'Hükümetten kararlı adım iste.', {drift: .04, grup: {milliyetciler: 3.5, gencler: -1}}],
  ticaret: ['📦', 'Ticaret planını anlat', 'Yeni pazar ve ihracat sözü ver.', {itibar: .6, grup: {esnaf: 3, isciler: 1}}]
};
function tavirEngel(S) { var d = disInit(S); if (muhalifMu(S)) return 'Genel başkan olmadığın için parti adına açıklama yapamazsın.'; if (govMu(S, S.pid)) return 'İktidardasın; doğrudan karar verebilirsin.'; if (d.son.tavir !== undefined && S.ay - d.son.tavir < 3) return 3 - (S.ay - d.son.tavir) + ' ay sonra yeniden açıklama yapabilirsin.'; if (S.aksiyon.kalan <= 0) return 'Bu ay aksiyon hakkın bitti.'; return null; }
function tavirYap(S, t) { var e = tavirEngel(S), a = DIS_TAVIR[t]; if (e || !a) return {ok: false, msg: e || 'Geçersiz seçim.'}; S.aksiyon.kalan--; disInit(S).son.tavir = S.ay; fxUygula(S, a[3], 'Dış politika açıklaması'); var m = {baris: 'Komşularla diyalog çağrın gündeme girdi.', sert: 'Dış politikada kararlı duruş çağrısı yaptın.', ticaret: 'İhracat ve yeni pazar planını açıkladın.'}[t]; disKayit(S, a[0], m); return {ok: true, msg: m}; }
