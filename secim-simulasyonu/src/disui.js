/* ===== DIŞ POLİTİKA (arayüz): dünya haritası, ülke kartı, savaş masası ===== */
var DSEC = 'DEU';
function ilRenk(v) { return v >= 60 ? '#2f9e68' : v >= 25 ? '#3f8a6d' : v >= -10 ? '#59617a' : v >= -45 ? '#a5662f' : '#a63a4a'; }
function isaretli(v) { v = Math.round(v); return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v); }
function disOlcu(ad, v, deger, renk) { return '<div style="margin-top:8px"><div style="display:flex;justify-content:space-between" class="small"><span class="muted">' + ad + '</span><b>' + deger + '</b></div>' + bar(v, renk) + '</div>'; }
function disDugme(tip, uid) { var a = DIS_AKS[tip], e = disEngel(S, tip, uid); return '<button class="aks" data-d="' + tip + '"' + (e ? ' disabled' : '') + '><b>' + a[0] + ' ' + a[1] + '</b><span>' + esc(e || a[2]) + '</span></button>'; }
/* Sahne görseli: karar pencerelerinin, krizlerin ve cephe kartının başlığı. */
var DIS_SAHNE = {zirve: 'zirve', ticaret: 'ticaret', ortak: 'zirve', nota: 'basin', yaptirim: 'sinir', yapkaldir: 'baris', tezkere: 'meclis'};
var KRIZ_SAHNE = {xd_sinir_g: 'sinir', xd_sinir_m: 'sinir', xd_gemi_g: 'gemi', xd_gemi_m: 'gemi', xd_tutuklu_g: 'basin', xd_tutuklu_m: 'basin', xd_tezkere: 'meclis', xd_baris_m: 'baris'};
function sahneHtml(k, ust, baslik) { return SAHNE[k] ? '<div class="shn"><i style="background-image:url(' + SAHNE[k] + ')"></i>' + (baslik ? '<div>' + (ust ? '<small>' + ust + '</small>' : '') + '<b>' + baslik + '</b></div>' : '') + '</div>' : ''; }
function cepheHtml() {
  var d = disInit(S), w = d.savas, u = ulkeBul(w.u), gov = disYetki(S), n = w.ciz.length, pts = w.ciz.map(function (v, i) { return (n < 2 ? 0 : i / (n - 1) * 300).toFixed(1) + ',' + (30 - v * .28).toFixed(1); }).join(' ');
  var h = '<div class="card shn-k" style="border-color:var(--gold)">' + sahneHtml('komuta') + '<h3>⚔️ ' + u.ad + ' cephesi<small>' + (w.ay ? w.ay + '. ay' : 'yeni başladı') + '</small></h3><div class="small">' + esc(w.rapor) + '</div>' +
    '<div class="dsc"><i style="left:' + (50 + w.cep / 2) + '%"></i></div><div class="tiny muted" style="display:flex;justify-content:space-between"><span>Geri çekilme</span><b class="' + (w.cep >= 0 ? 'good' : 'badc') + '">Cephe ' + isaretli(w.cep) + '</b><span>Üstünlük</span></div>' +
    (n > 2 ? '<svg viewBox="0 0 300 60" style="width:100%;height:54px;margin-top:6px" aria-hidden="true"><path d="M0 30H300" stroke="#3a4054" stroke-dasharray="4 4"/><polyline points="' + pts + '" fill="none" stroke="var(--gold)" stroke-width="2.5" stroke-linejoin="round"/></svg>' : '') +
    disOlcu('Savaş yorgunluğu', w.yor, Math.round(w.yor) + '/100', w.yor > 60 ? 'var(--bad)' : 'var(--gold)') + disOlcu('Hazırlık', d.hazir, Math.round(d.hazir) + '/100', 'var(--info)') + '<div class="tiny muted" style="margin-top:8px">Savaş her ay enflasyonu ve borcu artırır. İlk iki aydan sonra uzadıkça oy da kaybettirir.</div></div>';
  if (!gov) return h + '<div class="card small muted">Savaşı hükümet yönetiyor. Sonucu hükümet partilerinin oyuna yansır.</div>';
  h += '<div class="eyebrow">Bu ayın planı</div><div class="dst">' + Object.keys(TAKTIK).map(function (k) { var t = TAKTIK[k]; return '<button class="cx' + (w.tak === k ? ' on' : '') + '" data-tk="' + k + '" aria-pressed="' + (w.tak === k) + '">' + t[0] + ' ' + t[1] + '</button>'; }).join('') + '</div><div class="small muted" style="margin:8px 2px 12px">' + TAKTIK[w.tak][2] + '</div>';
  var ge = w.ay < 1 ? 'İlk aydan sonra açılır.' : w.gor === S.ay ? 'Bu ay görüşüldü.' : S.aksiyon.kalan <= 0 ? 'Bu ay aksiyon hakkın bitti.' : null, ye = S.ay - w.yardim < 2 ? 'Yardım koridoru açık.' : S.aksiyon.kalan <= 0 ? 'Bu ay aksiyon hakkın bitti.' : null;
  return h + '<button class="aks" id="ds-bar"' + (ge ? ' disabled' : '') + '><b>🕊️ Barış görüşmesi</b><span>' + (ge || 'Kabul ihtimali yaklaşık %' + Math.round(ateskesOlasilik(S) * 100) + '. Şartları cephedeki durum belirler.') + '</span></button><button class="aks" id="ds-yar"' + (ye ? ' disabled' : '') + '><b>❤️ Sivil destek paketi</b><span>' + (ye || 'Yorgunluğu azaltır, itibarı artırır. Borcu biraz yükseltir.') + '</span></button>';
}
function disDetay() {
  var d = disInit(S), gov = disYetki(S), u = ulkeBul(DSEC), x = d.u[DSEC], sv = d.savas && d.savas.u === DSEC, h = '';
  h += '<div class="card"><h3>' + u.sim + ' ' + u.ad + '<small>' + (sv ? 'Savaş hâli' : ilSoz(x.il)) + '</small></h3><div class="small muted">' + u.not + '</div>' + disOlcu('İlişki', (x.il + 100) / 2, isaretli(x.il), ilRenk(x.il)) + disOlcu('Sınır gerilimi', x.ger, Math.round(x.ger) + '/100', x.ger >= 60 ? 'var(--bad)' : 'var(--gold)') + disOlcu('Güç', u.guc, u.guc + '/100', 'var(--info)') + '</div>';
  if (gov && !sv) h += '<div class="eyebrow">' + u.ad + ' için kararlar</div>' + ['zirve', 'ticaret', 'ortak', 'nota', x.yap ? 'yapkaldir' : 'yaptirim', 'tezkere'].map(function (t) { return disDugme(t, DSEC); }).join('');
  return h;
}
function tDis() {
  var d = disInit(S), gov = disYetki(S), h = '';
  h += '<div class="card"><h3>🌐 Dış politika<small>' + (gov ? 'Kalan hak: ' + S.aksiyon.kalan : muhalifMu(S) ? 'Parti içi muhalefet' : 'Muhalefet') + '</small></h3><div class="small muted">' + (gov ? 'Kararları sen veriyorsun. Haritadan ya da listeden bir ülke seç.' : 'Kararları hükümet veriyor. İktidara gelince zirve, anlaşma, yaptırım ve tezkere açılır.') + '</div></div>';
  h += dmKart() + (d.savas ? cepheHtml() : '') + '<select id="ds-sec" class="ds-sec" aria-label="Ülke seç">' + ULKE.map(function (u) { return '<option value="' + u.id + '"' + (u.id === DSEC ? ' selected' : '') + '>' + u.sim + ' ' + u.ad + '</option>'; }).join('') + '</select><div id="ds-det">' + disDetay() + '</div>';
  if (gov && !d.savas) h += '<div class="eyebrow">Savunma</div><div class="card">' + '<div class="small muted">Hazırlık savaşta cephe gücünü belirler. Zamanla olağan düzeye döner.</div>' + disOlcu('Hazırlık', d.hazir, Math.round(d.hazir) + '/100', 'var(--info)') + '<button class="btn" id="ds-haz" style="margin-top:12px"' + (S.aksiyon.kalan <= 0 || d.hazir >= 95 ? ' disabled' : '') + '>🛡️ Hazırlığı artır<small>1 aksiyon · kamu borcu yükselir</small></button></div>';
  if (!gov && !muhalifMu(S)) { var te = tavirEngel(S); h += '<div class="eyebrow">Tavrını göster</div>' + (te ? '<div class="small muted" style="margin:0 2px 8px">' + te + '</div>' : '') + Object.keys(DIS_TAVIR).map(function (k) { var a = DIS_TAVIR[k]; return '<button class="aks" data-tv="' + k + '"' + (te ? ' disabled' : '') + '><b>' + a[0] + ' ' + a[1] + '</b><span>' + a[2] + '</span></button>'; }).join(''); }
  h += '<div class="eyebrow">Son gelişmeler</div><div class="card">' + (d.gecmis.length ? d.gecmis.slice(0, 6).map(function (g) { return '<div class="row small" style="align-items:flex-start"><span>' + g.i + ' ' + esc(g.m) + '</span><span class="tiny muted" style="white-space:nowrap">' + g.t + '</span></div>'; }).join('') : '<div class="small muted">Henüz bir gelişme yok.</div>') + '</div>';
  return h + '<p class="tiny muted" style="text-align:center">Harita ve ülke adları gerçektir. İlişkiler, krizler ve savaşlar tamamen kurgusaldır; her oyunda farklı başlar.</p>';
}
var DIS_BILGI = {
  zirve: ['İyi geçerse ilişki belirgin artar, gerilim düşer.', 'Sonuç Dışişleri Bakanı\'nın performansına bağlı.'], ticaret: ['Büyüme ve cari denge her ay katkı görür.', 'Esnaf memnun olur.', 'İlişki bozulursa anlaşma askıya alınır.'],
  ortak: ['Savaşta cephe gücün artar.', 'Aranız soğuk olan ülkeler bundan rahatsız olur.'], nota: ['Milliyetçi seçmen destekler.', 'İlişki düşer, sınır gerilimi artar.'],
  yaptirim: ['Ticaret anlaşması ve ortaklık sona erer.', 'Enflasyon bir miktar yükselir, esnaf zarar görür.', 'Gerilim artar.'], yapkaldir: ['İlişki yumuşar, gerilim düşer.', 'Milliyetçi seçmen eleştirebilir.']
};
function disSonuc(r, olay, uid) { kayit(); ses(r.ok ? 'onay' : 'tik'); if (r.ov) S.kuyruk.unshift({t: 'oylama', id: 'tezkere', ad: r.ad, ov: r.ov, msg: r.msg}); if (S.kz && S.kz.length) { S.kuyruk = S.kz.concat(S.kuyruk); S.kz = []; } if (!r.ov) toast(r.msg); closeSheet(true); render(); if (S.kuyruk.length) queue(); kayit(); if (r.ok && olay) { var kk = $('#k'); if (r.ov) { if (r.ov.kabul && kk) kk.addEventListener('click', function () { setTimeout(function () { dmOlay('savas', uid); }, 60); }); } else dmOlay(olay, uid); } }
function disOnay(tip, uid) {
  var a = DIS_AKS[tip], u = ulkeBul(uid), L = DIS_BILGI[tip], ek = '';
  if (tip === 'tezkere') { var t = tezkereSay(S, uid), g = disInit(S), fark = Math.round(disTemel(S) - u.guc - u.uz); L = ['Meclis onaylarsa savaş hemen başlar.', 'Destek ilk iki ay artar, sonra yorgunluk başlar.', 'Enflasyon ve borç her ay yükselir.', 'Ret, itibarına ve parti birliğine zarar verir.'].concat(u.guc < 40 ? ['Rakip senden çok zayıf: dünya tepki gösterir, zafer az şey kazandırır.'] : []); ek = '<div class="card"><div class="row small"><span>Beklenen evet oyu</span><b>~' + t.evet + ' / 600</b></div><div class="row small"><span>Halk desteği</span><b>%' + Math.round(t.halk * 100) + '</b></div><div class="row small"><span>Güç dengesi' + (u.uz ? ' (mesafe −' + u.uz + ')' : '') + '</span><b class="' + (fark >= 0 ? 'good' : 'badc') + '">' + isaretli(fark) + '</b></div></div>'; }
  sheet(sahneHtml(DIS_SAHNE[tip], u.sim + ' ' + u.ad.toLocaleUpperCase('tr'), a[1]) + '<div class="card"><ul class="yd-ul">' + L.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>' + ek + '<button class="btn pri" id="ds-ok">' + (tip === 'tezkere' ? 'Meclis\'e gönder' : 'Uygula') + '<small>1 aksiyon</small></button><button class="btn ghost" id="k" style="margin-top:8px">Vazgeç</button>');
  $('#k').onclick = function () { closeSheet(true); }; $('#ds-ok').onclick = function () { disSonuc(disYap(S, tip, uid), tip, uid); };
}
function disDetBagla() { document.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { disOnay(b.dataset.d, DSEC); }; }); }
function ulkeSec(id) { DSEC = id; ses('tik'); var e = $('#ds-det'); if (e) { e.innerHTML = disDetay(); disDetBagla(); } var l = $('#ds-sec'); if (l) l.value = id; dmGuncelle(); }
function disBagla() {
  dmBagla(); disDetBagla(); var ss = $('#ds-sec'); if (ss) ss.onchange = function () { dmSec(ss.value); };
  document.querySelectorAll('[data-tk]').forEach(function (b) { b.onclick = function () { taktikSec(S, b.dataset.tk); ses('tik'); kayit(); render(); }; });
  document.querySelectorAll('[data-tv]').forEach(function (b) { b.onclick = function () { disSonuc(tavirYap(S, b.dataset.tv)); }; });
  var h = $('#ds-haz'), p = $('#ds-bar'), y = $('#ds-yar'); if (h) h.onclick = function () { disSonuc(hazirlikYap(S)); }; if (p) p.onclick = function () { disSonuc(ateskesIste(S)); }; if (y) y.onclick = function () { disSonuc(sivilYardim(S)); };
}
YARDIM.dis = ['Dış Politika', 'Dünyadaki bütün ülkelerle ilişkiler, anlaşmalar ve krizler.', ['Haritayı iki parmakla yakınlaştır ya da ⛶ ile tam ekran aç. Bir ülkeye dokun; ilişki, gerilim ve gücünü gör.', 'İktidardaysan zirve, ticaret, ortaklık, nota, yaptırım ve savaş tezkeresi kararı verirsin. Her biri 1 aksiyon harcar.', 'Muhalefetteysen krizlerde ve tezkerede tavır alır, 3 ayda bir açıklama yaparsın.', 'Savaşta plan seç, sivil desteği unutma ve barışı doğru zamanda iste.'], 'Savaş en pahalı yoldur: ilk iki ay oy getirir, uzadıkça götürür.'];
SOZLUK.push(['Tezkere', 'Hükümetin savaş için Meclis\'ten istediği yetki. Kabul edilirse savaş başlar.'], ['Savaş yorgunluğu', 'Savaş uzadıkça artar. 100 olunca iki ülke de masaya oturur. Sivil destek paketi azaltır.']);
SSS.push(['Başka ülkelere savaş açabilir miyim?', 'Evet, iktidardaysan. "Dış" sekmesinde sınır gerilimi 60 ve üzerindeki bir ülke için Meclis\'e tezkere gönderirsin. İlişkiler ve savaşlar tamamen kurgusaldır.']);
IPUCU.push('Savaşa girmeden önce hazırlığı artır ve bir savunma ortağı bul.');
HK_OZ.push(['dis', 'Dış politika', 'Bütün dünya: anlaşmalar, krizler, savaş ve barış.']);
ROZET.push(['dp1', '🤝', 'Diplomat', '5 liderler zirvesi', function () { return !!(S.dis && S.dis.sayac.zirve >= 5); }], ['dp2', '🌐', 'Bölgenin Dostu', '8 ülkeyle ticaret anlaşması', function () { return !!(S.dis && ULKE.filter(function (u) { return S.dis.u[u.id].tic; }).length >= 8); }], ['dp3', '🕊️', 'Barışı Kuran', 'Bir savaşı bitir', function () { return !!(S.dis && S.dis.sayac.baris >= 1); }]);
