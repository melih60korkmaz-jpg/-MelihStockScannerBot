/* ===== SAVAŞ MASASI (motor) =====
   Yalnızca oyuncunun yönettiği savaşta çalışır (w.ben). Her ay: plan × rakip hamlesi, ağırlık kolu, ikmal, komutan, operasyon.
   w.hdf hedef · w.kom komutan · w.kol ağırlık · w.zy/w.gc rakibin zayıf/güçlü kolu · w.ikm ikmal · w.niy rakip hamlesi · w.thm istihbarat tahmini · w.dok son ayın dökümü */
var SV_HEDEF = {sinirli: ['🎯', 'Sınırlı harekât', 'Üstünlük +45 olunca biter. Yorgunluk daha yavaş artar, Meclis daha kolay ikna olur. Kazancı ölçülüdür.'], tam: ['⚔️', 'Kesin sonuç', 'Üstünlük +80 olunca biter. Kazancı da bedeli de büyüktür.']};
var SV_KOL = {kara: ['🪖', 'Kara'], deniz: ['⚓', 'Deniz'], hava: ['✈️', 'Hava']};
var SV_NIYET = {taarruz: ['⚔️', 'taarruz'], savunma: ['🛡️', 'savunma'], yipratma: ['⏳', 'yıpratma']};
/* plan → rakip hamlesine karşı puan */
var SV_KARSI = {savunma: {taarruz: 7, savunma: 0, yipratma: -4}, denge: {taarruz: -4, savunma: 6, yipratma: 0}, taarruz: {taarruz: 0, savunma: -5, yipratma: 7}};
var SV_KOMUTAN = {
  temkin: ['Org. Nejat Sungur', 'Temkinli', 'Yorgunluk %20 daha yavaş artar, ilerleme biraz yavaşlar.'],
  atak: ['Org. Leyla Karahan', 'Atak', 'Taarruz planı daha etkili, yorgunluk biraz hızlı artar.'],
  ikmalci: ['Org. Cevdet Alkan', 'İkmal ustası', 'İkmal yarı hızda tükenir.'],
  istihbarat: ['Org. Suna Ertekin', 'İstihbaratçı', 'Rakibin hamlesi çok daha doğru tahmin edilir.']
};
var SV_OPS = {
  kesif: ['🛰️', 'Keşif uçuşu', 'Rakibin bu ayki hamlesini ve zayıf kolunu kesin öğrenirsin.'],
  konvoy: ['🚚', 'İkmal konvoyu', 'İkmal +35. Kamu borcu biraz artar.'],
  abluka: ['⚓', 'Deniz ablukası', 'Üç ay boyunca cepheye +4. Enflasyon artar, dünya tepki gösterir.'],
  baskin: ['🌙', 'Sürpriz harekât', 'Tutarsa cephe +14, tutmazsa −9. İkmal ve yorgunluk harcar.']
};
function savasVar(S) {
  var w = disInit(S).savas; if (!w || !w.ben) return w; if (w.ikm !== undefined) return w;
  var K = ['kara', 'deniz', 'hava'], z = Math.floor(drnd(S) * 3); w.hdf = w.hdf || 'tam'; w.kom = null; w.kol = 'kara'; w.zy = K[z]; w.gc = K[(z + 1 + Math.floor(drnd(S) * 2)) % 3]; w.bil = 0; w.ikm = Math.round(55 + disInit(S).hazir * .3); w.abl = 0; w.op = -9; w.dok = []; svNiyet(S, w); return w;
}
function svNiyet(S, w) { var K = Object.keys(SV_NIYET), a = w.cep < -20 ? [.55, .15, .3] : w.cep > 25 ? [.2, .5, .3] : [.36, .32, .32], r = drnd(S), i = r < a[0] ? 0 : r < a[0] + a[1] ? 1 : 2, d = w.kom === 'istihbarat' ? .9 : .65; w.niy = K[i]; w.kesin = 0; w.thm = drnd(S) < d ? w.niy : K[(i + 1 + Math.floor(drnd(S) * 2)) % 3]; }
function svDogruluk(w) { return w.kesin ? 100 : w.kom === 'istihbarat' ? 90 : 65; }
function svEsik(w) { return w.ben && w.hdf === 'sinirli' ? 45 : 80; }
/* Aylık döküm. g: güç+plan+şans toplamı. Dönen değer cepheye eklenir. */
function savasEk(S, w, g) {
  savasVar(S); var u = ulkeBul(w.u), dok = [['Güç dengesi ve plan', g]], ek = function (ad, v) { if (v) { dok.push([ad, v]); t += v; } }, t = 0;
  ek('Rakibin hamlesi: ' + SV_NIYET[w.niy][1], SV_KARSI[w.tak][w.niy]);
  ek(SV_KOL[w.kol][1] + ' ağırlığı', w.kol === w.zy ? 5 : w.kol === w.gc ? -4 : 0); if (w.kol === w.zy) w.bil = 1;
  if (w.kom === 'temkin') ek('Komutan: temkinli', -1); if (w.kom === 'atak' && w.tak === 'taarruz') ek('Komutan: atak', 5);
  if (w.abl > 0) { w.abl--; ek('Deniz ablukası', 4); S.makro.enf = clamp(S.makro.enf + .25, 8, 90); }
  if (w.ikm < 30) ek('İkmal yetersiz', -Math.round((30 - w.ikm) * .2)); else if (w.ikm >= 80) ek('Güçlü ikmal', 2);
  var dus = ({savunma: 4, denge: 8, taarruz: 14}[w.tak] + u.uz * .35) * (w.kom === 'ikmalci' ? .5 : 1); w.ikm = clamp(w.ikm - dus, 0, 100);
  w.dok = dok; return t;
}
function savasYor(w) { return !w.ben ? 1 : (w.hdf === 'sinirli' ? .8 : 1) * (w.kom === 'temkin' ? .8 : w.kom === 'atak' ? 1.1 : 1); }
function komutanSec(S, k) { var w = savasVar(S); if (!w || !w.ben || !disYetki(S) || !SV_KOMUTAN[k] || w.kom === k) return {ok: false, msg: 'Şu an yapılamaz.'}; var ilk = !w.kom, m = SV_KOMUTAN[k][0] + (ilk ? ' komutanlığa atandı.' : ' komutayı devraldı; devir teslim cepheyi biraz sarstı.'); w.kom = k; if (!ilk) w.cep = clamp(w.cep - 5, -79, 79); disKayit(S, '🎖️', m); return {ok: true, msg: m}; }
function kolSec(S, k) { var w = savasVar(S); if (!w || !w.ben || !disYetki(S) || !SV_KOL[k]) return false; w.kol = k; return true; }
function baskinOlas(S) { var w = savasVar(S); return clamp(.42 + (w.kesin ? .2 : 0) + (w.ikm - 50) / 250 + (w.kom === 'atak' ? .06 : 0) + (w.kol === w.zy ? .06 : 0), .15, .85); }
function opEngel(S, o) {
  var w = savasVar(S); if (!w || !w.ben || !disYetki(S) || !SV_OPS[o]) return 'Şu an yapılamaz.'; if (w.op === S.ay) return 'Bu ay bir operasyon yapıldı.'; if (S.aksiyon.kalan <= 0) return 'Bu ay aksiyon hakkın bitti.';
  if (o === 'kesif' && w.kesin) return 'Bilgi zaten kesin.'; if (o === 'konvoy' && w.ikm >= 85) return 'Depolar dolu.'; if (o === 'baskin' && w.ikm < 20) return 'İkmal en az 20 olmalı.';
  if (o === 'abluka') { if (!DUNYA.u[w.u].y) return 'Bu ülkeye deniz yolu yok.'; if (w.abl > 0) return 'Abluka sürüyor (' + w.abl + ' ay).'; } return null;
}
function opYap(S, o) {
  var e = opEngel(S, o); if (e) return {ok: false, msg: e}; var d = disInit(S), w = d.savas, u = ulkeBul(w.u), m, iyi = true; S.aksiyon.kalan--; w.op = S.ay;
  if (o === 'kesif') { w.kesin = 1; w.bil = 1; w.thm = w.niy; m = 'Keşif tamam: rakip ' + SV_NIYET[w.niy][1] + ' hazırlığında, ' + SV_KOL[w.zy][1].toLocaleLowerCase('tr') + ' kolu zayıf.'; }
  else if (o === 'konvoy') { w.ikm = clamp(w.ikm + 35, 0, 100); S.makro.borc = clamp(S.makro.borc + .3, 10, 150); m = 'İkmal konvoyu cepheye ulaştı.'; }
  else if (o === 'abluka') { w.abl = 3; S.makro.enf = clamp(S.makro.enf + .3, 8, 90); ULKE.forEach(function (q) { if (q.id !== w.u && !d.u[q.id].ort) ilDegis(d.u[q.id], -2); }); m = u.ad + ' limanlarına deniz ablukası başladı.'; }
  else { iyi = drnd(S) < baskinOlas(S); w.cep = clamp(w.cep + (iyi ? 14 : -9), -79, svEsik(w)); w.yor = clamp(w.yor + 6, 0, 99); w.ikm = clamp(w.ikm - 15, 0, 100); m = iyi ? 'Sürpriz harekât başarılı oldu; hat ileri taşındı.' : 'Sürpriz harekât beklenen sonucu vermedi; birlikler geri çekildi.'; if (iyi) fxUygula(S, {drift: .05}, 'Sürpriz harekât'); if (w.cep >= svEsik(w)) { disKayit(S, SV_OPS[o][0], m); savasBitir(S, 'cephe'); return {ok: true, msg: m, iyi: iyi}; } }
  disKayit(S, SV_OPS[o][0], m); return {ok: true, msg: m, iyi: iyi};
}
