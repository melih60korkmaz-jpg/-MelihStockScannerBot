/* ===== PARTİ: program, birimler, parti olayları =====
   S.prt = {prog: [3 başlık], progAy, lv: {birim: 0-5}, sonAy}. Eski kayıtta yoksa boş başlar; hiçbir etki yapmaz. */
var PROGRAM = {
  sosyal: ['🤲', 'Sosyal devlet', {emekliler: .3, isciler: .3}, 'girisim'], girisim: ['🏪', 'Girişim ve esnaf', {esnaf: .4, ciftciler: .15}, 'sosyal'],
  ozgur: ['🗽', 'Özgürlükler', {gencler: .35, ogrenciler: .25}, 'guven'], guven: ['🛡️', 'Güvenlik', {milliyetciler: .4, muhafazakarlar: .15}, 'ozgur'],
  aile: ['👨‍👩‍👧', 'Aile ve değerler', {muhafazakarlar: .4, emekliler: .15}, null], tarim: ['🌾', 'Tarım ve kırsal', {ciftciler: .5}, null],
  kamu: ['🏛️', 'Güçlü kamu', {memurlar: .5}, null], egitim: ['🎓', 'Eğitim atılımı', {ogrenciler: .4, memurlar: .15}, null], teknoloji: ['💡', 'Teknoloji ve iş', {gencler: .3, isciler: .2}, null]
};
var BIRIM = {
  genclik: ['🏕️', 'Gençlik Kampları', 'Gençler ve öğrenciler her ay yakınlaşır.'], akademi: ['📚', 'Parti Akademisi', 'Kadronun yeteneği zamanla artar, parti birliği güçlenir.'],
  saha: ['🚪', 'Kapı Kapı Ekibi', 'Her ay yeni üye kazandırır.'], dijital: ['📱', 'Dijital Ekip', 'Anketlere küçük ama sürekli katkı verir.'],
  etik: ['⚖️', 'Etik Kurulu', 'İtibarını her ay biraz yükseltir.'], mali: ['💳', 'Küçük Bağış Ağı', 'Kasaya düzenli gelir getirir. Bakım gideri yoktur.']
};
var BIRIM_FIYAT = [1.5, 3, 5, 8, 12];
function prtInit(S) { if (!S.prt) S.prt = {prog: [], progAy: -99, lv: {}, sonAy: -99}; return S.prt; }
function prtOlcek(S) { return (1 + Math.min(3, S.stat.uye / 4e5)) * S.makro.fiyat / 100; }
function birimLv(S, b) { return (S.prt && S.prt.lv[b]) || 0; }
function birimFiyat(S, b) { return BIRIM_FIYAT[birimLv(S, b)] * 1e6 * prtOlcek(S); }
function birimBakim(S) { return Object.keys(BIRIM).reduce(function (a, b) { return a + (b === 'mali' ? 0 : birimLv(S, b)); }, 0) * .06e6 * prtOlcek(S); }
function birimEngel(S, b) { prtInit(S); if (muhalifMu(S)) return 'Genel başkan olmadığın için parti bütçesini kullanamazsın.'; if (!BIRIM[b]) return 'Geçersiz seçim.'; if (birimLv(S, b) >= 5) return 'En üst seviyede.'; if (S.prt.sonAy === S.ay) return 'Bu ay bir birim geliştirildi.'; if (S.aksiyon.kalan <= 0) return 'Bu ay aksiyon hakkın bitti.'; if (S.stat.kasa < birimFiyat(S, b)) return 'Kasa yetersiz: ' + para(birimFiyat(S, b)) + ' gerekir.'; return null; }
function birimYap(S, b) { var e = birimEngel(S, b); if (e) return {ok: false, msg: e}; S.stat.kasa -= birimFiyat(S, b); S.aksiyon.kalan--; S.prt.sonAy = S.ay; S.prt.lv[b] = birimLv(S, b) + 1; var m = BIRIM[b][1] + (S.prt.lv[b] === 1 ? ' kuruldu.' : ' ' + S.prt.lv[b] + '. seviyeye çıktı.'); tarihceEkle(S, BIRIM[b][0], m); return {ok: true, msg: m}; }
function progCelisik(L) { return L.some(function (a) { return PROGRAM[a] && PROGRAM[a][3] && L.indexOf(PROGRAM[a][3]) >= 0; }); }
function progEngel(S) { var p = prtInit(S); if (muhalifMu(S)) return 'Programı genel başkan belirler.'; if (p.prog.length && S.ay - p.progAy < 12) return 'Program ' + (12 - (S.ay - p.progAy)) + ' ay sonra yenilenebilir.'; return null; }
function progSec(S, L) {
  var e = progEngel(S), p = prtInit(S); if (e) return {ok: false, msg: e}; L = L.filter(function (a, i) { return PROGRAM[a] && L.indexOf(a) === i; }); if (L.length !== 3) return {ok: false, msg: 'Üç başlık seçmelisin.'};
  var ilk = !p.prog.length, fark = L.filter(function (a) { return p.prog.indexOf(a) < 0; }).length; p.prog = L; p.progAy = S.ay; if (!ilk && fark) fxUygula(S, {birlik: -1.5 * fark, itibar: -.8 * fark}, 'Program değişikliği'); else if (ilk) fxUygula(S, {itibar: 1, birlik: 1}, 'Parti programı');
  var m = 'Parti programı ' + (ilk ? 'açıklandı' : 'yenilendi') + ': ' + L.map(function (a) { return PROGRAM[a][1]; }).join(', ') + '.'; tarihceEkle(S, '📜', m); return {ok: true, msg: m};
}
function partiTick(S) {
  var p = S.prt, st = S.stat, out = []; if (!p || S.bitti || muhalifMu(S)) return out; var k = progCelisik(p.prog) ? .5 : 1, g = function (id, v) { S.grup[id] = clamp(S.grup[id] + v * clamp((85 - S.grup[id]) / 40, 0, 1), 0, 100); };
  p.prog.forEach(function (a) { var q = PROGRAM[a]; if (q) Object.keys(q[2]).forEach(function (id) { g(id, q[2][id] * k); }); });
  var L = function (b) { return birimLv(S, b); }, bk = birimBakim(S); st.kasa += L('mali') * .16e6 * prtOlcek(S);
  if (bk > 0 && st.kasa < bk) { if (S.ay % 3 === 0) out.push('Kasa yetmediği için parti birimleri bu ay çalışamadı.'); return out; } st.kasa -= bk;
  g('gencler', L('genclik') * .18); g('ogrenciler', L('genclik') * .18); st.uye = Math.round(st.uye * (1 + L('saha') * .0012) + L('saha') * 60); st.itibar = clamp(st.itibar + L('etik') * .14, 0, 100); st.birlik = clamp(st.birlik + L('akademi') * .06, 0, 100);
  if (L('dijital')) { var v = L('dijital') * .016; st.drift += v; S.ayEtki.push({ad: 'Dijital ekip', v: v}); }
  if (L('akademi')) S.kadro.forEach(function (q) { if (q.yet !== undefined) q.yet = Math.min(92, +(q.yet + L('akademi') * .07).toFixed(2)); });
  return out;
}
var _derinTick0 = derinTick; derinTick = function (S) { var o = _derinTick0(S); try { o = o.concat(partiTick(S)); } catch (e) { /* oyunu durdurma */ } return o; };
var PRC = function (b, lv) { return function (S) { return !muhalifMu(S) && birimLv(S, b) >= lv; }; };
KARTLAR_E.push(
  C('xpr_kamp', 'parti', 'Kampta Yıldızı Parlayan Genç', 'Gençlik kampında konuşan 22 yaşındaki bir üye sosyal medyada milyonlara ulaştı.', PRC('genclik', 1), [['Ona parti sözcülüğünde görev ver', {birlik: -1, drift: .06, grup: {gencler: 3, ogrenciler: 2}}, 'Genç yüz ilgi topladı; eskiler sıra bekliyordu.'], ['Akademide yetişmesini iste', {birlik: 1.5, grup: {gencler: 1}}, 'Adımlar sakin ama sağlam atıldı.'], ['Doğal akışına bırak', {grup: {gencler: -1}}, 'İlgi birkaç haftada söndü.']]),
  C('xpr_akademi', 'parti', 'Akademinin İlk Mezunları', 'Parti akademisinden mezun olanlar il yönetimlerinde görev istiyor.', PRC('akademi', 2), [['Mezunları illere dağıt', {itibar: 1, birlik: -1, uye: 1500}, 'Teşkilatlar tazelendi.'], ['Tecrübeli isimlerin yanına yardımcı yap', {birlik: 2}, 'Usta çırak düzeni işe yaradı.'], ['Önce sınavla ele', {itibar: 1.5, stres: 1}, 'Liyakat vurgusu takdir topladı.']]),
  C('xpr_dijital', 'medya', 'Dijital Ekibin Videosu', 'Ekibin hazırladığı esprili video hızla yayılıyor. Rakipler tepki gösterdi.', PRC('dijital', 1), [['Seriye devam edin', {drift: .08, itibar: -.5, grup: {gencler: 2}}, 'Yeni bölümler de çok izlendi.'], ['Ciddi bir çizgiye dön', {itibar: 1}, 'Ekip daha bilgilendirici içeriklere yöneldi.'], ['Videoyu kaldır', {drift: -.03, grup: {gencler: -1}}, 'Kaldırma kararı videodan çok konuşuldu.']]),
  C('xpr_etik', 'parti', 'Etik Kurulu Rapor Verdi', 'Kurul, bir il yöneticisinin çıkar ilişkisini raporladı. Karar senin.', PRC('etik', 1), [['Görevden al, raporu açıkla', {itibar: 2.5, birlik: -1.5}, 'Şeffaf tavır örnek gösterildi.'], ['İstifasını sessizce iste', {birlik: .5, itibar: -.3}, 'Konu büyümeden kapandı.'], ['Raporu beklet', {itibar: -2, stres: 2}, 'Rapor basına sızdı.']]),
  C('xpr_bagis', 'ekonomi', 'Binlerce Küçük Bağış', 'Bağış ağı bu ay rekor kırdı. Bağışçılar paranın nereye gittiğini soruyor.', PRC('mali', 1), [['Bütün hesapları yayımla', {itibar: 2, kasa: 1}, 'Güven arttı, bağışlar sürdü.'], ['Bağışçılara özel buluşma düzenle', {kasa: 2, stres: 1}, 'Buluşma yeni bağışlar getirdi.'], ['Teşekkür mesajı yeter', {kasa: 1, itibar: -.3}, 'Bazı bağışçılar daha fazlasını bekliyordu.']]),
  C('xpr_saha', 'secmen', 'Kapıda Söylenenler', 'Saha ekibi binlerce hanenin derdini not etti: geçim, ulaşım ve gençlerin işi.', PRC('saha', 1), [['Notları meydanda oku', {drift: .07, grup: {isciler: 2, emekliler: 2}}, 'İnsanlar kendi cümlelerini duydu.'], ['İllere özel plan hazırla', {itibar: 1.5, stres: 1}, 'Planlar yerel basında yer buldu.'], ['Ekibe daha çok kapı hedefi ver', {uye: 3000, birlik: -1}, 'Üye arttı, ekip yoruldu.']]),
  C('xpr_celiski', 'parti', 'Programda Çelişki Tartışması', 'Gazeteciler programındaki iki başlığın birbiriyle çeliştiğini yazıyor.', function (S) { return !muhalifMu(S) && !!S.prt && progCelisik(S.prt.prog); }, [['İkisini bağlayan bir metin yayımla', {itibar: 1, stres: 2}, 'Açıklama tartışmayı yatıştırdı.'], ['Eleştirileri ciddiye alma', {itibar: -1.5}, 'Tartışma birkaç hafta sürdü.'], ['Kadroyla ortak toplantı yap', {birlik: 1.5, stres: 1}, 'Parti içinde ortak dil bulundu.']])
);
/* ---- arayüz ---- */
function partiEk() {
  var p = prtInit(S), h = '<div class="eyebrow">Parti programı</div>', e = progEngel(S), c = progCelisik(p.prog);
  h += '<div class="card">' + (p.prog.length ? '<div class="pr-g">' + p.prog.map(function (a) { var q = PROGRAM[a]; return '<div><span>' + q[0] + '</span><b>' + q[1] + '</b><small>' + Object.keys(q[2]).map(grupAdi).join(', ') + '</small></div>'; }).join('') + '</div>' + (c ? '<div class="small warnc" style="margin-top:8px">⚠️ İki başlık çelişiyor: program yarı güçle çalışıyor.</div>' : '') : '<div class="small muted">Henüz bir programın yok. Üç öncelik seç; ilgili seçmen grupları her ay sana biraz daha yakınlaşsın.</div>') + '<button class="btn' + (p.prog.length ? '' : ' pri') + '" id="pr-sec" style="margin-top:12px"' + (e ? ' disabled' : '') + '>' + (p.prog.length ? 'Programı yenile' : 'Programı belirle') + '<small>' + (e || (p.prog.length ? 'değişen her başlık birliği ve itibarı düşürür' : 'ücretsiz · sonra 12 ay değişmez')) + '</small></button></div>';
  var bk = birimBakim(S); h += '<div class="eyebrow">Parti birimleri · ayda bir geliştirme</div>' + Object.keys(BIRIM).map(function (b) { var q = BIRIM[b], lv = birimLv(S, b), en = birimEngel(S, b); return '<button class="aks pr-b" data-brm="' + b + '"' + (en ? ' disabled' : '') + '><b>' + q[0] + ' ' + q[1] + '<i class="pr-l" aria-label="Seviye ' + lv + ' / 5">' + [1, 2, 3, 4, 5].map(function (i) { return '<u' + (i <= lv ? ' class="on"' : '') + '></u>'; }).join('') + '</i></b><span>' + q[2] + '</span><span class="pr-f">' + (en || (lv ? 'Geliştir' : 'Kur') + ' · ' + para(birimFiyat(S, b)) + ' · 1 aksiyon') + '</span></button>'; }).join('') + (bk ? '<div class="small muted" style="margin:4px 2px 12px">Aylık bakım gideri: ' + para(bk) + '. Kasa yetmezse birimler o ay çalışmaz.</div>' : '');
  return h;
}
function progSheet() {
  var L = prtInit(S).prog.slice(), ciz = function () {
    sheet('<div class="lab">PARTİ PROGRAMI</div><h2>Üç öncelik seç</h2><p class="small muted">Seçilen: ' + L.length + '/3' + (progCelisik(L) ? ' · <b class="warnc">Çelişen iki başlık var, etki yarıya iner.</b>' : '') + '</p><div class="pr-s">' + Object.keys(PROGRAM).map(function (a) { var q = PROGRAM[a], on = L.indexOf(a) >= 0; return '<button class="opt' + (on ? ' pr-on' : '') + '" data-pg="' + a + '" aria-pressed="' + on + '"' + (!on && L.length >= 3 ? ' disabled' : '') + '><b>' + q[0] + ' ' + q[1] + '</b><span class="small muted">' + Object.keys(q[2]).map(grupAdi).join(', ') + '</span></button>'; }).join('') + '</div><button class="btn pri" id="pg-ok" style="margin-top:10px"' + (L.length === 3 ? '' : ' disabled') + '>Programı açıkla</button><button class="btn ghost" id="k" style="margin-top:8px">Vazgeç</button>');
    document.querySelectorAll('[data-pg]').forEach(function (b) { b.onclick = function () { var i = L.indexOf(b.dataset.pg), s = $('.sh').scrollTop; if (i >= 0) L.splice(i, 1); else L.push(b.dataset.pg); ses('tik'); ciz(); var y = $('.sh'); y.style.animation = 'none'; y.scrollTop = s; }; });
    $('#k').onclick = function () { closeSheet(true); }; $('#pg-ok').onclick = function () { prtSonuc(progSec(S, L)); };
  }; ciz();
}
function prtSonuc(r) { closeSheet(true); if (r.ok) kayit(); ses(r.ok ? 'onay' : 'tik'); toast(r.msg); render(); }
function partiBagla() { var p = $('#pr-sec'); if (p) p.onclick = progSheet; document.querySelectorAll('[data-brm]').forEach(function (b) { b.onclick = function () { prtSonuc(birimYap(S, b.dataset.brm)); }; }); }
YARDIM.parti[2].push('Parti programında üç öncelik seç: ilgili gruplar her ay sana yakınlaşır. Program 12 ay değişmez.', 'Birimler uzun vadeli yatırımdır: her ay bir tanesini geliştir, bakım giderini kasadan ayır.');
IPUCU.push('Parti birimlerine erken yatırım yap: etkileri her ay birikir.');
ROZET.push(['pr1', '📜', 'Programı Olan Parti', 'Parti programını açıkla', function () { return !!(S.prt && S.prt.prog.length === 3); }], ['pr2', '🏗️', 'Kurumsal Parti', 'Birimlerde toplam 15 seviye', function () { return !!S.prt && Object.keys(S.prt.lv).reduce(function (a, b) { return a + S.prt.lv[b]; }, 0) >= 15; }], ['sv1', '🎯', 'Ölçülü Güç', 'Sınırlı harekâtı hedefe ulaştır', function () { return !!(S.dis && S.dis.sinirli); }]);
