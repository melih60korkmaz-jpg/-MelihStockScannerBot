/* ===== DÜNYA HARİTASI =====
   Katmanlar: tuval (kabartma, ülke renkleri, sınırlar, adlar) · bulut ve gece gölgesi · SVG (gemi, uçak, yol, cephe).
   Dünya DUNYA.w x DUNYA.h birimdir. DMV: görünüm (z = birim başına piksel). */
var DM = null, DMV = null, DM_TAM = null, DM_P = null, DM_G = null, DM_EN = 14;
function dmCanli() { return !RM && ANIM !== 'kapali'; }
function dmYollar() { if (!DM_P) { DM_P = {}; Object.keys(DUNYA.u).forEach(function (k) { var u = DUNYA.u[k]; DM_P[k] = new Path2D(u.d + (u.e || '')); }); } return DM_P; }
function dmKart() { return '<div class="card dm-kart"><div class="dm" id="dm" role="img" aria-label="Dünya haritası. Ülke seçmek için alttaki listeyi de kullanabilirsin."></div><div class="dm-alts"><div class="dm-lj tiny muted"><span>📦 ticaret</span><span>🛡️ ortak</span><span>🚫 yaptırım</span><span>⚠️ gerilim</span></div>' + dmDugme(false) + '</div></div>'; }
function dmDugme(tam) { return '<div class="dm-d"><button data-z="-" aria-label="Uzaklaştır">−</button><button data-z="+" aria-label="Yakınlaştır">+</button><button data-z="tam" aria-label="' + (tam ? 'Tam ekranı kapat' : 'Tam ekran') + '">' + (tam ? '✕' : '⛶') + '</button></div>'; }
var DM_UCAK = '<path d="M6 0 2.500-.9.200-5.500H-1.200L.100-.900-3.200-.700-4.600-2.500H-5.600L-4.900 0-5.600 2.500H-4.600L-3.200.700.100.900-1.200 5.500H.200L2.500.9Z" fill="#fff" stroke="#1b2a44" stroke-width=".8"/>';
function dmIc(ic, b) { return '<g class="dm-ic" data-b="' + (b || 1) + '">' + ic + '</g>'; }
function dmGit2(ic, yol, sn, bas, geri, b) { return '<g>' + dmIc(ic, b) + '<animateMotion dur="' + sn.toFixed(1) + 's" begin="-' + bas.toFixed(1) + 's" repeatCount="indefinite" rotate="' + (geri ? 'auto-reverse' : 'auto') + '" path="' + yol + '"' + (geri ? ' keyPoints="1;0" keyTimes="0;1" calcMode="linear"' : '') + '/></g>'; }
function dmGemi(c) { return '<path d="M-6-2.300H2.500L6.500 0 2.500 2.300H-6Z" fill="' + (c || '#fff') + '" stroke="#12213a" stroke-width=".9"/><path d="M-4.500-1.100H-.7V1.100H-4.500Z" fill="#e0344c"/>'; }
function dmYay(a, b, k) { var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1]; k = (k || .2) * (dx < 0 ? -1 : 1); return 'M' + a[0] + ',' + a[1] + ' Q' + (mx + dy * k).toFixed(1) + ',' + (my - dx * k).toFixed(1) + ' ' + b[0] + ',' + b[1]; }
function dmNokta(d) { return d.slice(1).split(' ').map(function (q) { return q.split(',').map(Number); }); }
function dmBoy(n) { var t = 0; for (var i = 1; i < n.length; i++) t += Math.hypot(n[i][0] - n[i - 1][0], n[i][1] - n[i - 1][1]); return t; }
/* Cephe hattı: kara komşusunda ortak sınır, uzakta ülkenin önünde bir hat. Durum değiştikçe kayar. */
function dmCephe(id) {
  var w = disInit(S).savas, q = DUNYA.u[id], e = DUNYA.u.TUR.m, m = q.m, n;
  if (q.c) n = dmNokta(q.c); else { var L = Math.hypot(m[0] - e[0], m[1] - e[1]) || 1, vx = (m[0] - e[0]) / L, vy = (m[1] - e[1]) / L, g = Math.min(q.a * .5 + 2, L * .45), g2 = Math.max(3, Math.min(q.a * .45, 14)); n = [-2, -1, 0, 1, 2].map(function (t) { return [m[0] - vx * g - vy * g2 * t / 2 - vx * Math.abs(t) * .5, m[1] - vy * g + vx * g2 * t / 2 - vy * Math.abs(t) * .5]; }); }
  var o = n[Math.floor(n.length / 2)], t = w && w.u === id ? w.cep / 100 * .5 : 0, h = t >= 0 ? m : e, k = Math.abs(t), uz = Math.hypot(h[0] - o[0], h[1] - o[1]); if (uz * k > 14) k = 14 / uz;
  return {n: n, d: 'M' + n.map(function (a) { return a[0].toFixed(1) + ',' + a[1].toFixed(1); }).join(' '), o: [o[0] + (h[0] - o[0]) * k, o[1] + (h[1] - o[1]) * k], dx: (h[0] - o[0]) * k, dy: (h[1] - o[1]) * k};
}
function dmSvg() {
  var d = disInit(S), U = DUNYA.u, w = d.savas, c = dmCanli(), h = '', ust = '', e = U.TUR.m, i, say = 0;
  [1, 2, 3].forEach(function (b) { h += '<path class="dm-s" style="stroke-width:' + [0, 1.3, 2, 3][b] + 'px;animation-delay:-' + b * 1.3 + 's" d="' + DUNYA.sehir.filter(function (q) { return q[2] === b; }).map(function (q) { return 'M' + q[0] + ',' + q[1] + 'h.01'; }).join('') + '"/>'; });
  ULKE.forEach(function (u) { var x = d.u[u.id], q = U[u.id]; if (w && w.u === u.id) return;
    if (x.yap) h += '<path class="dm-yap" d="' + q.d + '"/>';
    if (x.ger >= 60) h += q.c ? '<path class="dm-ger" d="' + q.c + '"/>' : '<path class="dm-ger" style="stroke-width:2px" d="' + q.d + '"/>';
    if (x.ort) h += '<path class="dm-ort" d="' + dmYay(e, q.m, .14) + '"/>';
    if (x.tic) { var y = q.y || dmYay(e, q.m, .18), L = q.y ? dmBoy(dmNokta(q.y)) : Math.hypot(e[0] - q.m[0], e[1] - q.m[1]); h += '<path class="dm-yol' + (q.y ? '' : ' k') + '" d="' + y + '"/>'; if (c && say++ < 14) { var sn = clamp(L * .32, 9, 60); ust += q.y ? dmGit2(dmGemi(), y, sn, sn * .3, 0) + dmGit2(dmGemi('#ffe3a8'), y, sn * 1.15, sn * .7, 1) : dmGit2(DM_UCAK, y, clamp(L * .16, 7, 26), 3, 0); } }
  });
  if (c) [['USA', 'JPN', 95], ['GBR', 'ZAF', 80], ['BRA', 'AUS', 120], ['CAN', 'FRA', 70], ['CHN', 'DEU', 88]].forEach(function (a, j) { ust += '<g opacity=".8">' + dmGit2(DM_UCAK, dmYay(U[a[0]].m, U[a[1]].m, .16), a[2] * .6, 11 + j * 13, 0, .62) + '</g>'; });
  if (c) ['BRA', 'CHN', 'USA', 'AUS', 'IND'].forEach(function (k, j) { if (U[k].y && !d.u[k].tic) ust += '<g opacity=".75">' + dmGit2(dmGemi('#c9d4e4'), U[k].y, 85 + j * 9, 20 + j * 17, j % 2, .62) + '</g>'; });
  if (w) {
    var f = dmCephe(w.u), m = U[w.u].m; h += '<path class="dm-sv" d="' + U[w.u].d + '"/><g transform="translate(' + f.dx.toFixed(2) + ' ' + f.dy.toFixed(2) + ')"><path class="dm-cg" d="' + f.d + '"/><path class="dm-c" d="' + f.d + '"/></g>';
    for (i = -1; i <= 1; i++) { var nk = f.n[Math.round((f.n.length - 1) * (.5 + i * .34))], hx = nk[0] + f.dx, hy = nk[1] + f.dy;
      [[e, S.parti.renk], [m, '#ff4a3d']].forEach(function (t, k) { var bx = t[0][0] + (hx - t[0][0]) * .22, by = t[0][1] + (hy - t[0][1]) * .22, sx = hx - (hx - t[0][0]) * .06, sy = hy - (hy - t[0][1]) * .06, p = 'M' + bx.toFixed(2) + ',' + by.toFixed(2) + 'L' + sx.toFixed(2) + ',' + sy.toFixed(2), kc = U[w.u].a < 9, ok = '<path d="M-5-5.500 4 0-5 5.500-2 0Z" fill="' + t[1] + '" stroke="#fff" stroke-width="1.300"/>', an = Math.atan2(sy - by, sx - bx) * 180 / Math.PI;
        if (!c) { ust += '<g transform="translate(' + (bx + sx) / 2 + ' ' + (by + sy) / 2 + ') rotate(' + an + ')">' + dmIc(ok) + '</g>'; return; }
        for (var r = 0; r < (kc && k ? 1 : 3); r++) { var bg = (r * 1.2 + k * .5 + (i + 1) * .3).toFixed(1); ust += '<g>' + dmIc(ok, kc && k ? .7 : 1) + '<animateMotion dur="3.6s" begin="-' + bg + 's" repeatCount="indefinite" rotate="auto" path="' + p + '"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.8;1" dur="3.6s" begin="-' + bg + 's" repeatCount="indefinite"/></g>'; } });
      if (c) ust += '<g transform="translate(' + hx + ' ' + hy + ')">' + dmIc('<circle r="2" fill="none" stroke="#ffd27a" stroke-width="1.600"><animate attributeName="r" values="2;24" dur="2.1s" begin="-' + (.7 * (i + 1)) + 's" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="2.1s" begin="-' + (.7 * (i + 1)) + 's" repeatCount="indefinite"/></circle>') + '</g>'; }
  }
  h += '<g transform="translate(' + e[0] + ' ' + e[1] + ')">' + dmIc((c ? '<circle r="4" fill="none" stroke="#fff" stroke-width="1.500"><animate attributeName="r" values="4;20" dur="2.6s" repeatCount="indefinite"/><animate attributeName="opacity" values=".9;0" dur="2.6s" repeatCount="indefinite"/></circle>' : '') + '<circle r="3.600" fill="#fff" stroke="' + S.parti.renk + '" stroke-width="2"/>') + '</g>';
  return '<svg preserveAspectRatio="none" aria-hidden="true"><g id="dm-secg"></g>' + h + '<g>' + ust + '</g></svg>';
}
function dmKur(el, tam) {
  var d = disInit(S), c = dmCanli(); el.classList.toggle('savas', !!d.savas);
  el.innerHTML = '<canvas></canvas>' + (c ? '<div class="dm-k"><div class="dm-gece"></div><div class="dm-bl" style="background-image:url(' + DUNYA_BULUT + ')"></div></div>' : '') + dmSvg() + '<canvas class="dm-ad"></canvas><div class="dm-v"></div><div class="dm-h">' + (d.savas ? '⚔️ ' + ulkeBul(d.savas.u).ad + ' ile savaş · ' + (d.savas.ay ? d.savas.ay + '. ay' : 'yeni başladı') : '🌍 ' + tarihYaz(S.tarih)) + '</div>' + (tam ? dmDugme(true) : '');
  var m = {el: el, cv: el.querySelector('canvas'), sv: el.querySelector('svg'), k: el.querySelector('.dm-k'), W: el.clientWidth, H: el.clientHeight, tam: tam, rf: 0}; DM = m; m.cx = m.cv.getContext('2d'); m.av = el.querySelector('.dm-ad'); m.ax = m.av.getContext('2d'); dmBoyut(m);
  if (!DM_G) { DM_G = new Image(); DM_G.onload = function () { DM_G.hazir = 1; dmYerles(); }; DM_G.src = DUNYA_IMG; }
  if (!DMV || DMV.tam !== !!tam) DMV = dmGenel(m); DMV.tam = !!tam; dmSecCiz(); dmYerles();
  if (typeof IntersectionObserver !== 'undefined') { var io = new IntersectionObserver(function (a) { if (!el.isConnected || DM !== m) { io.disconnect(); return; } var g = a[a.length - 1].isIntersecting; try { if (g) m.sv.unpauseAnimations(); else m.sv.pauseAnimations(); } catch (e) { /* yok say */ } }); io.observe(el); }
  // sürükle · iki parmakla yakınlaş · dokun
  var P = {}, sur = 0, on = null, kay = false, cok = false;
  el.onpointerdown = function (e) { if (e.target.closest('.dm-d')) return; if (!Object.keys(P).length) { sur = 0; cok = false; } P[e.pointerId] = [e.clientX, e.clientY]; on = null; if (Object.keys(P).length > 1) cok = true; dmDur(); };
  el.onpointermove = function (e) { if (!P[e.pointerId]) return; var q = P[e.pointerId], dx = e.clientX - q[0], dy = e.clientY - q[1], k = Object.keys(P); P[e.pointerId] = [e.clientX, e.clientY]; sur += Math.abs(dx) + Math.abs(dy);
    if (k.length === 2) { var a = P[k[0]], b = P[k[1]], u = Math.hypot(a[0] - b[0], a[1] - b[1]), r = el.getBoundingClientRect(); if (on) dmZum(DMV.z * u / on, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); on = u; return; }
    if (sur > 8 && k.length === 1) { if (!kay) { kay = true; try { el.setPointerCapture(e.pointerId); } catch (z) { /* yok say */ } } DMV.x += dx; DMV.y += dy; dmYerles(); } };
  el.onpointerup = function (e) { if (P[e.pointerId] && sur <= 8 && !cok) { var r = el.getBoundingClientRect(), id = dmBul(e.clientX - r.left, e.clientY - r.top); if (id) dmSec(id); } delete P[e.pointerId]; on = null; kay = false; };
  el.onpointercancel = function (e) { delete P[e.pointerId]; on = null; kay = false; };
  (tam ? el : el.parentNode).querySelectorAll('[data-z]').forEach(function (b) { b.onclick = function () { var z = b.dataset.z; ses('tik'); if (z === 'tam') { if (tam) dmKapat(); else dmTam(); } else dmGit({z: DMV.z * (z === '+' ? 1.9 : 1 / 1.9)}, 320); }; });
}
function dmBoyut(m) { m.r = Math.min(3, window.devicePixelRatio || 1); m.cv.width = Math.round(m.W * m.r); m.cv.height = Math.round(m.H * m.r); m.av.width = m.cv.width; m.av.height = m.cv.height; }
function dmEnAz(m) { return Math.min(m.H / DUNYA.h, m.W / DUNYA.w); }
/* Açılış: küçük haritada dünyanın tamamı, tam ekranda yüksekliği dolduran görünüm */
function dmGenel(m) { var z = m.tam ? Math.max(m.H / DUNYA.h, m.W / DUNYA.w) : dmEnAz(m), e = DUNYA.u.TUR.m; return {z: z, x: m.W / 2 - e[0] * z, y: m.H / 2 - DUNYA.h / 2 * z}; }
function dmSinir(v, g, w) { return w * 1 <= g ? (g - w) / 2 : clamp(v, g - w, 0); }
function dmYerles() {
  var m = DM, v = DMV; if (!m || !v) return; v.z = clamp(v.z, dmEnAz(m), DM_EN); var ww = DUNYA.w * v.z, wh = DUNYA.h * v.z; v.x = dmSinir(v.x, m.W, ww); v.y = dmSinir(v.y, m.H, wh);
  m.sv.setAttribute('viewBox', [-v.x / v.z, -v.y / v.z, m.W / v.z, m.H / v.z].map(function (q) { return q.toFixed(3); }).join(' '));
  if (m.sz !== v.z) { m.sz = v.z; var k = clamp(.62 + v.z * .16, .62, 1.35) / v.z; m.sv.querySelectorAll('.dm-ic').forEach(function (e) { e.setAttribute('transform', 'scale(' + (k * e.dataset.b).toFixed(4) + ')'); }); if (m.k) { m.k.style.display = v.z > 2.6 ? 'none' : ''; m.k.style.width = ww + 'px'; m.k.style.height = wh + 'px'; } }
  if (m.k) m.k.style.transform = 'translate(' + v.x.toFixed(1) + 'px,' + v.y.toFixed(1) + 'px)';
  if (!m.cz) { m.cz = 1; requestAnimationFrame(function () { m.cz = 0; if (DM === m) dmCiz(); }); }
}
function dmCiz() {
  var m = DM, v = DMV, c = m.cx, U = DUNYA.u, Y = dmYollar(), d = disInit(S), z = v.z, r = m.r, kutu = [], gx0 = -v.x / z, gy0 = -v.y / z, gx1 = gx0 + m.W / z, gy1 = gy0 + m.H / z;
  c.setTransform(r, 0, 0, r, 0, 0); c.fillStyle = '#0b1e3c'; c.fillRect(0, 0, m.W, m.H); c.setTransform(r * z, 0, 0, r * z, r * v.x, r * v.y);
  if (DM_G && DM_G.hazir) { c.imageSmoothingQuality = 'high'; c.drawImage(DM_G, 0, 0, DUNYA.w, DUNYA.h); }
  c.strokeStyle = 'rgba(160,205,255,.09)'; c.lineWidth = .7 / z; c.beginPath(); for (var g = 1; g < 12; g++) { c.moveTo(g * DUNYA.w / 12, 0); c.lineTo(g * DUNYA.w / 12, DUNYA.h); if (g < 8) { c.moveTo(0, g * DUNYA.h / 8); c.lineTo(DUNYA.w, g * DUNYA.h / 8); } } c.stroke();
  c.lineJoin = 'round'; ULKE.forEach(function (u) { var q = U[u.id], y = q.a * 2.2 + 6; if (q.m[0] + y < gx0 || q.m[0] - y > gx1 || q.m[1] + y < gy0 || q.m[1] - y > gy1) if (q.a < 40) return; var il = d.u[u.id].il, al = il >= 25 ? .3 + il / 400 : il <= -10 ? .26 - il / 300 : 0; if (al) { c.globalAlpha = al; c.fillStyle = ilRenk(il); c.fill(Y[u.id]); c.globalAlpha = 1; } c.strokeStyle = 'rgba(255,250,232,' + (z < 1 ? .38 : .62) + ')'; c.lineWidth = (z < 1 ? .5 : .9) / z; c.stroke(Y[u.id]); });
  c.globalAlpha = .62; c.fillStyle = S.parti.renk; c.fill(Y.TUR); c.globalAlpha = 1; c.strokeStyle = '#fff'; c.lineWidth = (z < 1 ? 1.2 : 2) / z; c.stroke(Y.TUR);
  // adlar: önce önemli olanlar, çakışan yazılmaz
  c = m.ax; c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, m.W, m.H); c.textAlign = 'center'; c.textBaseline = 'middle'; var L = ULKE.map(function (u) { var x = d.u[u.id], on = u.id === DSEC || (d.savas && d.savas.u === u.id); return {u: u, x: x, on: on, p: (on ? 1e4 : 0) + (x.tic || x.ort || x.yap || x.ger >= 60 ? 300 : 0) + U[u.id].a}; }).sort(function (a, b) { return b.p - a.p; });
  var yaz = function (t, alt, px, py, bo, renk, zorla) { c.font = '700 ' + bo + 'px "IBM Plex Sans","Segoe UI",system-ui,sans-serif'; var w = c.measureText(t).width / 2 + 3, h = alt ? 15 : 8; if (px < -w || px > m.W + w || py < -20 || py > m.H + 20) return; if (!zorla && kutu.some(function (k) { return Math.abs(k[0] - px) < k[2] + w && Math.abs(k[1] - py) < k[3] + h; })) return; kutu.push([px, py, w, h]); c.lineWidth = 3; c.strokeStyle = 'rgba(6,10,22,.82)'; c.strokeText(t, px, py - (alt ? 7 : 0)); c.fillStyle = renk; c.fillText(t, px, py - (alt ? 7 : 0)); if (alt) { c.font = '600 11px "IBM Plex Sans","Segoe UI",system-ui,sans-serif'; c.strokeText(alt, px, py + 7); c.fillStyle = '#fff'; c.fillText(alt, px, py + 7); } };
  var e = U.TUR.m; yaz('Türkiye', '', e[0] * z + v.x, e[1] * z + v.y + (z < 1 ? 13 : 16), z < 1 ? 11.5 : 14, '#fff', true);
  L.forEach(function (l) { var q = U[l.u.id], b = q.a * z; if (!l.on && b < (z < 1 ? 19 : 24) && !(l.p >= 300 && z > .9)) return; var sv = d.savas && d.savas.u === l.u.id, x = l.x, im = (x.ort ? '🛡️' : '') + (x.tic ? '📦' : '') + (x.yap ? '🚫' : '') + (x.ger >= 60 ? '⚠️' : ''); yaz(l.u.ad, z > 1.6 || l.on ? (sv ? '⚔️ ' + isaretli(d.savas.cep) : isaretli(x.il) + (im ? ' ' + im : '')) : '', q.m[0] * z + v.x, q.m[1] * z + v.y, l.on ? 13.5 : z < 1 ? 11 : 12.5, l.on ? '#ffe08a' : '#fff', l.on); });
}
function dmBul(px, py) {
  var v = DMV, x = (px - v.x) / v.z, y = (py - v.y) / v.z, U = DUNYA.u, c = DM.cx, Y = dmYollar(), bul = null, en = 18; c.setTransform(1, 0, 0, 1, 0, 0);
  ULKE.forEach(function (u) { if (!bul && c.isPointInPath(Y[u.id], x, y)) bul = u.id; });
  if (!bul || U[bul].a * v.z > 60) ULKE.forEach(function (u) { var q = U[u.id]; if (q.a * v.z > 16) return; var h = Math.hypot(q.m[0] - x, q.m[1] - y) * v.z; if (h < (bul ? 9 : en)) { en = h; bul = u.id; } });
  if (!bul && !c.isPointInPath(Y.TUR, x, y)) ULKE.forEach(function (u) { var q = U[u.id], h = Math.hypot(q.m[0] - x, q.m[1] - y) * v.z; if (h < Math.min(26, en)) { en = h; bul = u.id; } });
  return bul;
}
function dmZum(z, px, py) { var v = DMV, m = DM; z = clamp(z, dmEnAz(m), DM_EN); v.x = px - (px - v.x) * z / v.z; v.y = py - (py - v.y) * z / v.z; v.z = z; dmYerles(); }
function dmDur() { if (DM && DM.rf) { cancelAnimationFrame(DM.rf); DM.rf = 0; } }
/* Kamerayı yumuşak götür. h: {z, m:[x,y]} */
function dmGit(h, ms, fn) {
  var m = DM, v = DMV; if (!m) return; dmDur(); var z1 = clamp(h.z || v.z, dmEnAz(m), DM_EN), c0 = [(m.W / 2 - v.x) / v.z, (m.H / 2 - v.y) / v.z], c1 = h.m || c0, z0 = v.z, t0 = null;
  var kare = function (k) { v.z = z0 * Math.pow(z1 / z0, k); var s = Math.abs(z1 / z0 - 1) < .02 ? k : (1 / z0 - 1 / v.z) / (1 / z0 - 1 / z1); v.x = m.W / 2 - (c0[0] + (c1[0] - c0[0]) * s) * v.z; v.y = m.H / 2 - (c0[1] + (c1[1] - c0[1]) * s) * v.z; dmYerles(); };
  if (!dmCanli()) { kare(1); if (fn) fn(); return; }
  var ad = function (t) { if (DM !== m || !m.el.isConnected) return; if (t0 === null) t0 = t; var k = Math.min(1, (t - t0) / ms), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; kare(e); if (k < 1) m.rf = requestAnimationFrame(ad); else { m.rf = 0; if (fn) fn(); } }; m.rf = requestAnimationFrame(ad);
}
function dmSecCiz() { var g = DM && DM.el.querySelector('#dm-secg'); if (g) g.innerHTML = '<path class="dm-sec2" d="' + DUNYA.u[DSEC].d + '"/><path class="dm-sec" d="' + DUNYA.u[DSEC].d + '"/>'; }
function dmGuncelle() { if (!DM) return; dmSecCiz(); dmYerles(); if (DM.tam) dmAlt(); }
function dmSec(id) { ulkeSec(id); if (!DM) return; var q = DUNYA.u[id]; dmGit({z: clamp(Math.min(DM.W, DM.H) / (q.a * 2.2 + 12), 1, 7), m: q.m}, 750); }
function dmBagla() { var e = $('#dm'); if (e && !DM_TAM) dmKur(e, false); }
function dmAlt() { var e = $('#dm-alt'), u = ulkeBul(DSEC), d = disInit(S), x = d.u[DSEC], sv = d.savas && d.savas.u === DSEC; if (!e) return; e.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div><b>' + u.sim + ' ' + u.ad + '</b><div class="small muted">' + (sv ? 'Savaş hâli' : ilSoz(x.il)) + ' · İlişki ' + isaretli(x.il) + ' · Gerilim ' + Math.round(x.ger) + ' · Güç ' + u.guc + '</div></div><button class="btn pri" id="dm-kr" style="width:auto;white-space:nowrap">' + (disYetki(S) && !sv ? 'Kararlar' : 'Ayrıntı') + '</button></div>'; $('#dm-kr').onclick = function () { dmKapat(); var q = $('#ds-det'); if (q) q.scrollIntoView({block: 'start', behavior: dmCanli() ? 'smooth' : 'auto'}); }; }
function dmTam() { if (DM_TAM) return; var ic = $('#dm'); if (ic) ic.innerHTML = ''; DM_TAM = document.createElement('div'); DM_TAM.className = 'dm-tam'; DM_TAM.setAttribute('role', 'dialog'); DM_TAM.setAttribute('aria-label', 'Dünya haritası'); DM_TAM.innerHTML = '<div class="dm"></div><div class="dm-alt" id="dm-alt"></div>'; document.body.appendChild(DM_TAM); dmAlt(); dmKur(DM_TAM.querySelector('.dm'), true); }
function dmKapat() { if (!DM_TAM) return; DM_TAM.remove(); DM_TAM = null; DMV = null; dmBagla(); }
window.addEventListener('resize', function () { if (!DM || !DM.el.isConnected || !DM.el.clientWidth) return; DM.W = DM.el.clientWidth; DM.H = DM.el.clientHeight; dmBoyut(DM); dmYerles(); });

/* ---- karar sahneleri: haritada kısa animasyon ---- */
function dmPx(q) { return [q[0] * DMV.z + DMV.x, q[1] * DMV.z + DMV.y]; }
function dmDalga(q, renk, n) { for (var i = 0; i < (n || 3); i++) (function (i) { setTimeout(function () { if (!DM || !DM.el.isConnected) return; var p = dmPx(q), e = document.createElement('i'); e.className = 'dm-dal'; e.style.cssText = 'left:' + p[0] + 'px;top:' + p[1] + 'px;border-color:' + renk; DM.el.appendChild(e); setTimeout(function () { e.remove(); }, 1550); }, i * 260); })(i); }
function dmSimge(q, s) { var p = dmPx(q), e = document.createElement('div'); e.className = 'dm-olay'; e.textContent = s; e.style.left = p[0] - 15 + 'px'; e.style.top = p[1] - 46 + 'px'; DM.el.appendChild(e); if (e.animate) e.animate([{transform: 'scale(.2)', opacity: 0}, {transform: 'scale(1.35)', opacity: 1, offset: .3}, {transform: 'scale(1)', opacity: 1, offset: .75}, {transform: 'translateY(-22px)', opacity: 0}], {duration: 1700, easing: 'ease-out'}); setTimeout(function () { e.remove(); }, 1680); }
function dmUcur(yol, ic, ms, fn) { // simgeyi yol boyunca götür, arkasında iz bırak
  var sv = DM.sv, NS = 'http://www.w3.org/2000/svg', iz = document.createElementNS(NS, 'path'), g = document.createElementNS(NS, 'g'); iz.setAttribute('d', yol); iz.setAttribute('style', 'vector-effect:none'); iz.setAttribute('fill', 'none'); iz.setAttribute('stroke', '#fff'); iz.setAttribute('stroke-width', 2.2 / DMV.z); iz.setAttribute('stroke-linecap', 'round'); g.innerHTML = ic; sv.appendChild(iz); sv.appendChild(g);
  var L = iz.getTotalLength(), t0 = null; iz.setAttribute('stroke-dasharray', L); var ad = function (t) { if (!sv.isConnected) return; if (t0 === null) t0 = t; var k = Math.min(1, (t - t0) / ms), e = k * k * (3 - 2 * k), p = iz.getPointAtLength(L * e), q = iz.getPointAtLength(Math.min(L, L * e + L / 200)), r = iz.getPointAtLength(Math.max(0, L * e - L / 200)), s = (1.7 + Math.sin(k * Math.PI) * 1.1) / DMV.z; iz.setAttribute('stroke-dashoffset', L * (1 - e)); g.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ') rotate(' + Math.atan2(q.y - r.y, q.x - r.x) * 180 / Math.PI + ') scale(' + s.toFixed(4) + ')'); if (k < 1) requestAnimationFrame(ad); else { g.remove(); iz.remove(); if (fn) fn(); } }; requestAnimationFrame(ad);
}
function dmOlay(tip, id) {
  if (!DM || !DM.el.isConnected || !dmCanli() || TAB !== 'dis' || sheetEl) return; var e = DUNYA.u.TUR.m, q = DUNYA.u[id], m = q.m, uz = Math.hypot(e[0] - m[0], e[1] - m[1]), f = dmCephe(id), sv = tip === 'savas'; DM.el.scrollIntoView({block: 'center', behavior: 'smooth'});
  dmGit({z: clamp(DM.H / (uz * 1.25 + 14), dmEnAz(DM), 7), m: [(e[0] + m[0]) / 2, (e[1] + m[1]) / 2]}, 850, function () {
    if (tip === 'zirve') dmUcur(dmYay(e, m), DM_UCAK, 1900, function () { dmSimge(m, '🤝'); dmDalga(m, '#7dffc0'); });
    else if (tip === 'ticaret') dmUcur(q.y || dmYay(e, m), q.y ? dmGemi() : DM_UCAK, 2000, function () { dmSimge(m, '📦'); dmDalga(m, '#ffd97a'); });
    else if (tip === 'ortak') { dmSimge(m, '🛡️'); dmDalga(e, '#7dc4ff'); dmDalga(m, '#7dc4ff'); }
    else if (tip === 'nota') { dmSimge(e, '📣'); dmDalga(e, '#ffa733', 4); }
    else if (tip === 'yaptirim') { dmSimge(m, '🚫'); dmDalga(m, '#ff4d5e'); }
    else if (tip === 'yapkaldir') { dmSimge(m, '🕊️'); dmDalga(m, '#7dffc0'); }
    else if (sv) { ses('kriz'); dmDalga(f.o, '#ff5a2a', 5); dmSimge(f.o, '⚔️'); }
  });
}
