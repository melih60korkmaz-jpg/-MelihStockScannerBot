/* ===== DIŞ POLİTİKA (arayüz): şematik harita, ülke kartı, savaş masası ===== */
var DSEC = 'valdora';
var DIS_YER = {
  valdora: ['14,28 96,14 140,26 150,72 110,88 60,96 20,74', 78, 56], tarven: ['140,26 176,10 232,16 246,34 252,70 200,78 150,72', 196, 46],
  karvanya: ['246,34 300,12 348,30 350,104 312,122 268,108 252,70', 303, 68], korsena: ['268,108 312,122 350,104 346,186 292,214 240,196 250,146', 299, 163],
  solmira: ['146,148 196,156 250,146 240,196 200,220 150,212 132,186', 192, 187], belmora: ['28,150 62,136 84,156 78,192 44,206 20,184', 51, 173]
};
var DIS_EV = '110,88 150,72 200,78 252,70 268,108 250,146 196,156 146,148 104,140';
function ilRenk(v) { return v >= 60 ? '#2f9e68' : v >= 25 ? '#3f8a6d' : v >= -10 ? '#59617a' : v >= -45 ? '#a5662f' : '#a63a4a'; }
function isaretli(v) { v = Math.round(v); return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v); }
function disHarita() {
  var d = disInit(S), w = d.savas, h = '<svg class="dsh" viewBox="0 0 360 230" role="group" aria-label="Kurgusal bölge haritası"><rect width="360" height="230" rx="14" fill="#101a2b"/>';
  ULKE.forEach(function (u) { var y = DIS_YER[u.id], x = d.u[u.id], sv = w && w.u === u.id; h += '<g class="dsu' + (DSEC === u.id ? ' on' : '') + (sv ? ' sv' : '') + '" data-u="' + u.id + '" role="button" tabindex="0" aria-label="' + u.ad + ', ' + (sv ? 'savaş hâli' : ilSoz(x.il)) + '"><polygon points="' + y[0] + '" fill="' + ilRenk(x.il) + '"/><text x="' + y[1] + '" y="' + y[2] + '">' + u.ad + '</text><text class="dsa" x="' + y[1] + '" y="' + (y[2] + 14) + '">' + (sv ? '⚔️ savaş' : isaretli(x.il) + (x.ort ? ' 🛡️' : '') + (x.tic ? ' 📦' : '') + (x.yap ? ' 🚫' : '') + (x.ger >= 60 ? ' ⚠️' : '')) + '</text></g>'; });
  var on = DIS_YER[DSEC]; h += '<polygon class="dso" points="' + on[0] + '"/>';
  return h + '<polygon points="' + DIS_EV + '" fill="' + S.parti.renk + '" stroke="#fff" stroke-width="1.5"/><text x="184" y="117" class="dse">Ülkemiz</text></svg><div class="chiprow tiny muted" style="gap:10px;margin-top:8px"><span>📦 ticaret</span><span>🛡️ ortak</span><span>🚫 yaptırım</span><span>⚠️ gerilim</span></div>';
}
function disOlcu(ad, v, deger, renk) { return '<div style="margin-top:8px"><div style="display:flex;justify-content:space-between" class="small"><span class="muted">' + ad + '</span><b>' + deger + '</b></div>' + bar(v, renk) + '</div>'; }
function disDugme(tip, uid) { var a = DIS_AKS[tip], e = disEngel(S, tip, uid); return '<button class="aks" data-d="' + tip + '"' + (e ? ' disabled' : '') + '><b>' + a[0] + ' ' + a[1] + '</b><span>' + esc(e || a[2]) + '</span></button>'; }
function cepheHtml() {
  var d = disInit(S), w = d.savas, u = ulkeBul(w.u), gov = disYetki(S), n = w.ciz.length, pts = w.ciz.map(function (v, i) { return (n < 2 ? 0 : i / (n - 1) * 300).toFixed(1) + ',' + (30 - v * .28).toFixed(1); }).join(' ');
  var h = '<div class="card" style="border-color:var(--gold)"><h3>⚔️ ' + u.ad + ' cephesi<small>' + w.ay + '. ay</small></h3><div class="small">' + esc(w.rapor) + '</div>' +
    '<div class="dsc"><i style="left:' + (50 + w.cep / 2) + '%"></i></div><div class="tiny muted" style="display:flex;justify-content:space-between"><span>Geri çekilme</span><b class="' + (w.cep >= 0 ? 'good' : 'badc') + '">Cephe ' + isaretli(w.cep) + '</b><span>Üstünlük</span></div>' +
    (n > 2 ? '<svg viewBox="0 0 300 60" style="width:100%;height:54px;margin-top:6px" aria-hidden="true"><path d="M0 30H300" stroke="#3a4054" stroke-dasharray="4 4"/><polyline points="' + pts + '" fill="none" stroke="var(--gold)" stroke-width="2.5" stroke-linejoin="round"/></svg>' : '') +
    disOlcu('Savaş yorgunluğu', w.yor, Math.round(w.yor) + '/100', w.yor > 60 ? 'var(--bad)' : 'var(--gold)') + disOlcu('Hazırlık', d.hazir, Math.round(d.hazir) + '/100', 'var(--info)') + '<div class="tiny muted" style="margin-top:8px">Savaş her ay enflasyonu ve borcu artırır. İlk iki aydan sonra uzadıkça oy da kaybettirir.</div></div>';
  if (!gov) return h + '<div class="card small muted">Savaşı hükümet yönetiyor. Sonucu hükümet partilerinin oyuna yansır.</div>';
  h += '<div class="eyebrow">Bu ayın planı</div><div class="dst">' + Object.keys(TAKTIK).map(function (k) { var t = TAKTIK[k]; return '<button class="cx' + (w.tak === k ? ' on' : '') + '" data-tk="' + k + '" aria-pressed="' + (w.tak === k) + '">' + t[0] + ' ' + t[1] + '</button>'; }).join('') + '</div><div class="small muted" style="margin:8px 2px 12px">' + TAKTIK[w.tak][2] + '</div>';
  var ge = w.ay < 1 ? 'İlk aydan sonra açılır.' : w.gor === S.ay ? 'Bu ay görüşüldü.' : S.aksiyon.kalan <= 0 ? 'Bu ay aksiyon hakkın bitti.' : null, ye = S.ay - w.yardim < 2 ? 'Yardım koridoru açık.' : S.aksiyon.kalan <= 0 ? 'Bu ay aksiyon hakkın bitti.' : null;
  return h + '<button class="aks" id="ds-bar"' + (ge ? ' disabled' : '') + '><b>🕊️ Barış görüşmesi</b><span>' + (ge || 'Kabul ihtimali yaklaşık %' + Math.round(ateskesOlasilik(S) * 100) + '. Şartları cephedeki durum belirler.') + '</span></button><button class="aks" id="ds-yar"' + (ye ? ' disabled' : '') + '><b>❤️ Sivil destek paketi</b><span>' + (ye || 'Yorgunluğu azaltır, itibarı artırır. Borcu biraz yükseltir.') + '</span></button>';
}
function tDis() {
  var d = disInit(S), gov = disYetki(S), u = ulkeBul(DSEC), x = d.u[DSEC], sv = d.savas && d.savas.u === DSEC, h = '';
  h += '<div class="card"><h3>🌐 Dış politika<small>' + (gov ? 'Kalan hak: ' + S.aksiyon.kalan : muhalifMu(S) ? 'Parti içi muhalefet' : 'Muhalefet') + '</small></h3><div class="small muted">' + (gov ? 'Kararları sen veriyorsun. Haritadan bir ülkeye dokun.' : 'Kararları hükümet veriyor. İktidara gelince zirve, anlaşma, yaptırım ve tezkere açılır.') + '</div></div>';
  if (d.savas) h += cepheHtml();
  h += '<div class="card" style="padding:10px">' + disHarita() + '</div>';
  h += '<div class="card"><h3>' + u.sim + ' ' + u.ad + '<small>' + (sv ? 'Savaş hâli' : ilSoz(x.il)) + '</small></h3><div class="small muted">' + u.not + '</div>' + disOlcu('İlişki', (x.il + 100) / 2, isaretli(x.il), ilRenk(x.il)) + disOlcu('Sınır gerilimi', x.ger, Math.round(x.ger) + '/100', x.ger >= 60 ? 'var(--bad)' : 'var(--gold)') + disOlcu('Askerî güç', u.guc, u.guc + '/100', 'var(--info)') + '</div>';
  if (gov && !sv) h += '<div class="eyebrow">' + u.ad + ' için kararlar</div>' + ['zirve', 'ticaret', 'ortak', 'nota', x.yap ? 'yapkaldir' : 'yaptirim', 'tezkere'].map(function (t) { return disDugme(t, DSEC); }).join('');
  if (gov && !d.savas) h += '<div class="eyebrow">Savunma</div><div class="card">' + '<div class="small muted">Hazırlık savaşta cephe gücünü belirler. Zamanla olağan düzeye döner.</div>' + disOlcu('Hazırlık', d.hazir, Math.round(d.hazir) + '/100', 'var(--info)') + '<button class="btn" id="ds-haz" style="margin-top:12px"' + (S.aksiyon.kalan <= 0 || d.hazir >= 95 ? ' disabled' : '') + '>🛡️ Hazırlığı artır<small>1 aksiyon · kamu borcu yükselir</small></button></div>';
  if (!gov && !muhalifMu(S)) { var te = tavirEngel(S); h += '<div class="eyebrow">Tavrını göster</div>' + (te ? '<div class="small muted" style="margin:0 2px 8px">' + te + '</div>' : '') + Object.keys(DIS_TAVIR).map(function (k) { var a = DIS_TAVIR[k]; return '<button class="aks" data-tv="' + k + '"' + (te ? ' disabled' : '') + '><b>' + a[0] + ' ' + a[1] + '</b><span>' + a[2] + '</span></button>'; }).join(''); }
  h += '<div class="eyebrow">Son gelişmeler</div><div class="card">' + (d.gecmis.length ? d.gecmis.slice(0, 6).map(function (g) { return '<div class="row small" style="align-items:flex-start"><span>' + g.i + ' ' + esc(g.m) + '</span><span class="tiny muted" style="white-space:nowrap">' + g.t + '</span></div>'; }).join('') : '<div class="small muted">Henüz bir gelişme yok.</div>') + '</div>';
  return h + '<p class="tiny muted" style="text-align:center">Bu bölümdeki ülkelerin tamamı kurgusaldır.</p>';
}
var DIS_BILGI = {
  zirve: ['İyi geçerse ilişki belirgin artar, gerilim düşer.', 'Sonuç Dışişleri Bakanı\'nın performansına bağlı.'], ticaret: ['Büyüme ve cari denge her ay katkı görür.', 'Esnaf memnun olur.', 'İlişki bozulursa anlaşma askıya alınır.'],
  ortak: ['Savaşta cephe gücün artar.', 'Aranız soğuk olan ülkeler bundan rahatsız olur.'], nota: ['Milliyetçi seçmen destekler.', 'İlişki düşer, sınır gerilimi artar.'],
  yaptirim: ['Ticaret anlaşması ve ortaklık sona erer.', 'Enflasyon bir miktar yükselir, esnaf zarar görür.', 'Gerilim artar.'], yapkaldir: ['İlişki yumuşar, gerilim düşer.', 'Milliyetçi seçmen eleştirebilir.']
};
function disSonuc(r) { kayit(); ses(r.ok ? 'onay' : 'tik'); if (r.ov) S.kuyruk.unshift({t: 'oylama', id: 'tezkere', ad: r.ad, ov: r.ov, msg: r.msg}); if (S.kz && S.kz.length) { S.kuyruk = S.kz.concat(S.kuyruk); S.kz = []; } if (!r.ov) toast(r.msg); closeSheet(true); render(); if (S.kuyruk.length) queue(); kayit(); }
function disOnay(tip, uid) {
  var a = DIS_AKS[tip], u = ulkeBul(uid), L = DIS_BILGI[tip], ek = '';
  if (tip === 'tezkere') { var t = tezkereSay(S, uid), g = disInit(S), fark = Math.round(60 + (g.hazir - 40) * .4 + ULKE.filter(function (o) { return g.u[o.id].ort; }).length * 5 - u.guc); L = ['Meclis onaylarsa savaş hemen başlar.', 'Destek ilk iki ay artar, sonra yorgunluk başlar.', 'Enflasyon ve borç her ay yükselir.', 'Ret, itibarına ve parti birliğine zarar verir.']; ek = '<div class="card"><div class="row small"><span>Beklenen evet oyu</span><b>~' + t.evet + ' / 600</b></div><div class="row small"><span>Halk desteği</span><b>%' + Math.round(t.halk * 100) + '</b></div><div class="row small"><span>Güç dengesi</span><b class="' + (fark >= 0 ? 'good' : 'badc') + '">' + isaretli(fark) + '</b></div></div>'; }
  sheet('<div class="lab">DIŞ POLİTİKA · ' + u.ad.toLocaleUpperCase('tr') + '</div><h2>' + a[0] + ' ' + a[1] + '</h2><div class="card"><ul class="yd-ul">' + L.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>' + ek + '<button class="btn pri" id="ds-ok">' + (tip === 'tezkere' ? 'Meclis\'e gönder' : 'Uygula') + '<small>1 aksiyon</small></button><button class="btn ghost" id="k" style="margin-top:8px">Vazgeç</button>');
  $('#k').onclick = function () { closeSheet(true); }; $('#ds-ok').onclick = function () { disSonuc(disYap(S, tip, uid)); };
}
function disBagla() {
  document.querySelectorAll('.dsu').forEach(function (g) { var f = function () { DSEC = g.dataset.u; ses('tik'); render(); }; g.onclick = f; g.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }; });
  document.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { disOnay(b.dataset.d, DSEC); }; });
  document.querySelectorAll('[data-tk]').forEach(function (b) { b.onclick = function () { taktikSec(S, b.dataset.tk); ses('tik'); kayit(); render(); }; });
  document.querySelectorAll('[data-tv]').forEach(function (b) { b.onclick = function () { disSonuc(tavirYap(S, b.dataset.tv)); }; });
  var h = $('#ds-haz'), p = $('#ds-bar'), y = $('#ds-yar'); if (h) h.onclick = function () { disSonuc(hazirlikYap(S)); }; if (p) p.onclick = function () { disSonuc(ateskesIste(S)); }; if (y) y.onclick = function () { disSonuc(sivilYardim(S)); };
}
YARDIM.dis = ['Dış Politika', 'Kurgusal komşu ülkelerle ilişkiler, anlaşmalar ve krizler.', ['Haritadan bir ülkeye dokun; ilişki, gerilim ve gücünü gör.', 'İktidardaysan zirve, ticaret, ortaklık, nota, yaptırım ve savaş tezkeresi kararı verirsin. Her biri 1 aksiyon harcar.', 'Muhalefetteysen krizlerde ve tezkerede tavır alır, 3 ayda bir açıklama yaparsın.', 'Savaşta plan seç, sivil desteği unutma ve barışı doğru zamanda iste.'], 'Savaş en pahalı yoldur: ilk iki ay oy getirir, uzadıkça götürür.'];
SOZLUK.push(['Tezkere', 'Hükümetin savaş için Meclis\'ten istediği yetki. Kabul edilirse savaş başlar.'], ['Savaş yorgunluğu', 'Savaş uzadıkça artar. 100 olunca iki ülke de masaya oturur. Sivil destek paketi azaltır.']);
SSS.push(['Başka ülkelere savaş açabilir miyim?', 'Evet, iktidardaysan. "Dış" sekmesinde sınır gerilimi 60 ve üzerindeki bir ülke için Meclis\'e tezkere gönderirsin. Ülkelerin tamamı kurgusaldır.']);
IPUCU.push('Savaşa girmeden önce hazırlığı artır ve bir savunma ortağı bul.');
HK_OZ.push(['dis', 'Dış politika', 'Kurgusal komşular, anlaşmalar ve krizler.']);
ROZET.push(['dp1', '🤝', 'Diplomat', '5 liderler zirvesi', function () { return !!(S.dis && S.dis.sayac.zirve >= 5); }], ['dp2', '🌐', 'Bölgenin Dostu', '4 ülkeyle ticaret anlaşması', function () { return !!(S.dis && ULKE.filter(function (u) { return S.dis.u[u.id].tic; }).length >= 4); }], ['dp3', '🕊️', 'Barışı Kuran', 'Bir savaşı bitir', function () { return !!(S.dis && S.dis.sayac.baris >= 1); }]);
