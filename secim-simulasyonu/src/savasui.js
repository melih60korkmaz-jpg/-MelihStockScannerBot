/* ===== SAVAŞ MASASI (arayüz) ===== */
var TZ_HEDEF = 'sinirli';
function svHtml() {
  var w = savasVar(S), h = '', T = SV_NIYET[w.thm], gor = function (k) { return !w.bil ? '' : k === w.zy ? 'rakip zayıf' : k === w.gc ? 'rakip güçlü' : 'dengeli'; };
  h += '<div class="card"><h3>🛰️ Bu ayki istihbarat<small>doğruluk %' + svDogruluk(w) + '</small></h3><div class="sv-ni"><span>' + T[0] + '</span><div>Rakip ' + (w.kesin ? '' : 'büyük olasılıkla ') + '<b>' + T[1] + '</b> hazırlığında.<div class="small muted">' + {taarruz: 'Savunma planı buna karşı en iyisidir.', savunma: 'Dengeli plan buna karşı en iyisidir.', yipratma: 'Taarruz planı buna karşı en iyisidir.'}[w.thm] + '</div></div></div>' + disOlcu('İkmal', w.ikm, Math.round(w.ikm) + '/100', w.ikm < 30 ? 'var(--bad)' : 'var(--ok)') + (w.ikm < 30 ? '<div class="small badc" style="margin-top:6px">İkmal düşük: cephe geriliyor. Konvoy gönder ya da savunmaya geç.</div>' : '') + '</div>';
  h += '<div class="eyebrow">Bu ayın planı</div><div class="dst">' + Object.keys(TAKTIK).map(function (k) { var t = TAKTIK[k]; return '<button class="cx' + (w.tak === k ? ' on' : '') + '" data-tk="' + k + '" aria-pressed="' + (w.tak === k) + '">' + t[0] + ' ' + t[1] + '</button>'; }).join('') + '</div><div class="small muted" style="margin:8px 2px 12px">' + TAKTIK[w.tak][2] + '</div>';
  h += '<div class="eyebrow">Ağırlık hangi kolda?</div><div class="dst">' + Object.keys(SV_KOL).map(function (k) { return '<button class="cx' + (w.kol === k ? ' on' : '') + '" data-kol="' + k + '" aria-pressed="' + (w.kol === k) + '">' + SV_KOL[k][0] + ' ' + SV_KOL[k][1] + (gor(k) ? '<small>' + gor(k) + '</small>' : '') + '</button>'; }).join('') + '</div><div class="small muted" style="margin:8px 2px 12px">' + (w.bil ? 'Rakibin zayıf koluna yüklenmek her ay +5 kazandırır.' : 'Rakibin zayıf kolunu bilmiyorsun. Keşif uçuşu ortaya çıkarır.') + '</div>';
  h += '<div class="eyebrow">Operasyonlar · ayda bir, 1 aksiyon</div>' + Object.keys(SV_OPS).map(function (o) { var a = SV_OPS[o], e = opEngel(S, o); return '<button class="aks" data-op="' + o + '"' + (e ? ' disabled' : '') + '><b>' + a[0] + ' ' + a[1] + (o === 'baskin' && !e ? ' · başarı %' + Math.round(baskinOlas(S) * 100) : '') + '</b><span>' + esc(e || a[2]) + '</span></button>'; }).join('');
  h += '<div class="eyebrow">Cephe komutanı</div><button class="aks" id="sv-km"><b>🎖️ ' + (w.kom ? SV_KOMUTAN[w.kom][0] + ' · ' + SV_KOMUTAN[w.kom][1] : 'Komutan ata') + '</b><span>' + (w.kom ? SV_KOMUTAN[w.kom][2] : 'Atama ücretsizdir. Her komutanın güçlü yanı farklıdır.') + '</span></button>';
  return h;
}
function svDokum(w) { return w.dok && w.dok.length ? '<details class="sv-dk"><summary>Geçen ay cephede ne oldu?</summary>' + w.dok.map(function (q) { return '<div class="row small"><span>' + q[0] + '</span><b class="' + (q[1] >= 0 ? 'good' : 'badc') + '">' + isaretli(q[1]) + '</b></div>'; }).join('') + '</details>' : ''; }
function komutanSheet() {
  var w = savasVar(S); sheet(sahneHtml('komuta', 'CEPHE KOMUTANLIĞI', 'Komutan seç') + (w.kom ? '<p class="small muted">Değişiklik cepheyi 5 puan geriletir.</p>' : '') + Object.keys(SV_KOMUTAN).map(function (k) { var a = SV_KOMUTAN[k]; return '<button class="opt" data-km2="' + k + '"' + (w.kom === k ? ' disabled' : '') + '><b>' + a[0] + '</b><span class="small muted">' + a[1] + (w.kom === k ? ' · görevde' : '') + '. ' + a[2] + '</span></button>'; }).join('') + '<button class="btn ghost" id="k" style="margin-top:10px">Vazgeç</button>');
  document.querySelectorAll('[data-km2]').forEach(function (b) { b.onclick = function () { disSonuc(komutanSec(S, b.dataset.km2)); }; }); $('#k').onclick = function () { closeSheet(true); };
}
function svBagla() {
  document.querySelectorAll('[data-kol]').forEach(function (b) { b.onclick = function () { kolSec(S, b.dataset.kol); ses('tik'); kayit(); render(); }; });
  document.querySelectorAll('[data-op]').forEach(function (b) { b.onclick = function () { var o = b.dataset.op, uid = S.dis.savas.u, r = opYap(S, o); disSonuc(r); if (r.ok) svSahne(o, uid, r.iyi); }; }); var k = $('#sv-km'); if (k) k.onclick = komutanSheet;
}
/* Operasyonun haritadaki kısa sahnesi */
function svSahne(o, uid, iyi) {
  if (!DM || !DM.el.isConnected || !dmCanli() || TAB !== 'dis' || sheetEl) return; var e = DUNYA.u.TUR.m, q = DUNYA.u[uid], m = q.m, uz = Math.hypot(e[0] - m[0], e[1] - m[1]); DM.el.scrollIntoView({block: 'center', behavior: 'smooth'});
  dmGit({z: clamp(DM.H / (uz * 1.25 + 14), dmEnAz(DM), 7), m: [(e[0] + m[0]) / 2, (e[1] + m[1]) / 2]}, 850, function () {
    if (o === 'kesif') dmUcur(dmYay(e, m), DM_UCAK, 1800, function () { dmSimge(m, '🛰️'); dmDalga(m, '#7dc4ff', 4); }); else if (o === 'konvoy') dmUcur(q.y || dmYay(e, m), q.y ? dmGemi('#ffe3a8') : DM_UCAK, 1900, function () { dmSimge(dmCephe(uid).o, '🚚'); });
    else if (o === 'abluka') { dmDalga(m, '#7dc4ff', 5); dmSimge(m, '⚓'); } else { dmDalga(dmCephe(uid).o, iyi ? '#7dffc0' : '#ff5a2a', 4); dmSimge(dmCephe(uid).o, iyi ? '🌙' : '⚠️'); } });
}
YARDIM.dis[2].push('Savaşta her ay istihbarata bak: savunma taarruzu, dengeli plan savunmayı, taarruz yıpratmayı yener.', 'İkmali 30\'un altına düşürme ve ağırlığı rakibin zayıf koluna ver.');
SOZLUK.push(['İkmal', 'Cephedeki yakıt, gıda ve malzeme. Taarruz ve uzak mesafe hızlı tüketir; 30 altı cepheyi geriletir.'], ['Sınırlı harekât', 'Hedefi küçük savaş. Üstünlük +45 olunca biter; daha az yorar, daha az kazandırır.']);
IPUCU.push('Savaşta sürpriz harekâttan önce keşif yap: başarı ihtimali belirgin artar.');
