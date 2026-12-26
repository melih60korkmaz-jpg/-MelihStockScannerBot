// PDF -> akan metinli (reflowable) EPUB3.
// pdf.js ile metin, yazi tipi, resim ve cizim bilgisini okur; sutun sirasi, satir/paragraf, baslik, ust-alt bilgi,
// heceleme, dipnot, baglanti ve resim/tablo (gorsel olarak) cozumler. Tarayicida ve Node'da ayni kodla calisir.
//
// Kullanim: await convertReflowable({ pdf, pdfjs, env, addFile, title, author, onProgress, isCancelled })
//   env.makeCanvas(w,h) -> { canvas, ctx }      env.encode(canvas, 'jpeg'|'png', quality) -> Promise<Uint8Array>
//   addFile(path, stringOrBytes) -> Promise      (EPUB icindeki dosyalari yazar; mimetype/container disarida)

// ---------------------------------------------------------------- yardimcilar
const BAD_XML = /[^\x09\x0A\x0D\x20-퟿-�\u{10000}-\u{10FFFF}]/gu;
export const clean = s => String(s ?? '').replace(BAD_XML, '');
export const esc = s => clean(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LIG = { '\uFB00': 'ff', '\uFB01': 'fi', '\uFB02': 'fl', '\uFB03': 'ffi', '\uFB04': 'ffl', '\uFB05': 'st', '\uFB06': 'st' };
const PUA = { '\uF0B7': '\u2022', '\uF0A7': '\u25AA', '\uF0D8': '\u2022', '\uF076': '\u2022', '\uF0FC': '\u2713', '\uF0E0': '\u2192', '\uF0A8': '\u25E6', '\uF06E': '\u25A0', '\uF071': '\u25A1' };
// pdf.js, fontun cmap'inde ayni glife birden fazla karakter eslenmisse yanlisini secebiliyor: tirnaklar ve Turkce icin ş/Ş (cengelli) yerine virgullu ș/Ș
const WRONG = { '\u02BC': '\u2019', '\u02EE': '\u201D', '\u0219': '\u015F', '\u0218': '\u015E' };
let NFD_COUNT = 0;   // bu belgede ayrisik (harf + birlestirici isaret) olarak gelen isaret sayisi (LibreOffice vb.)
const normStr = s => { const m = s.match(/[\u0300-\u036F]/g); if (m) NFD_COUNT += m.length; return normStr0(s); };
const normStr0 = s => clean(s).replace(/[\u02BC\u02EE\u0218\u0219]/g, c => WRONG[c])
  .replace(/[\uE000-\uF8FF]/g, c => PUA[c] || (s.trim().length === 1 ? '\u2022' : ''))
  .replace(/[\uFB00-\uFB06]/g, c => LIG[c])
  .replace(/\u00AD(?!\s*$)/g, '').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')   // satir sonundaki yumusak tire kalir: satir birlestirmede kelime birlestirilir
  .replace(/[\u2010\u2011]/g, '-')
  .replace(/[\u00A0\u2007\u202F]/g, ' ')
  .normalize('NFC');
// pdf.js (yamali) iki yazi parcasi arasindaki bosluklari U+FDD0.. (Unicode "karakter olmayan" araligi) isaretiyle verir; oran = bosluk / yazi boyutu.
// Kelime arasi genelde 0,20-0,45; harf araligi (tracking) / kerning 0,10-0,20. Esik belgenin kendi dagilimindan ogrenilir.
const MARK_RE = /[\uFDD0-\uFDEF]/g, isMark = c => c >= '\uFDD0' && c <= '\uFDEF';
const markRatio = c => 0.1 + (c.charCodeAt(0) - 0xFDD0) / 31 * 0.5;
const fixMarkers = (s, thr) => {
  // harfleri tek tek aralikli yazilmis parca (isaret yogunlugu cok yuksek: "s o r u n l a r"): bu parca icin esik, kendi dagiliminin iki kumesinden ogrenilir
  const marks = s.match(MARK_RE);
  if (marks && marks.length >= 4) { const bare = s.replace(MARK_RE, ''), nc = bare.length, nl = (bare.match(/\p{L}/gu) || []).length; if (nl >= 0.85 * nc && marks.length / (marks.length + nc) > 0.28) {
    const rs = marks.map(markRatio); let c1 = Math.min(...rs), c2 = Math.max(...rs);
    if (c2 - c1 >= 0.07) { for (let it = 0; it < 30; it++) { const a = rs.filter(r => Math.abs(r - c1) <= Math.abs(r - c2)), b = rs.filter(r => Math.abs(r - c1) > Math.abs(r - c2)); const n1 = a.length ? a.reduce((x, y) => x + y) / a.length : c1, n2 = b.length ? b.reduce((x, y) => x + y) / b.length : c2; if (Math.abs(n1 - c1) < 1e-4 && Math.abs(n2 - c2) < 1e-4) break; c1 = n1; c2 = n2; }
      thr = Math.max(thr, (c1 + c2) / 2); } else if (c1 < 0.18) thr = Math.max(thr, 0.3); } }
  return s.replace(MARK_RE, c => markRatio(c) >= thr ? ' ' : '');
};
function decideThreshold(ratios) {
  if (ratios.length < 12) return 0.17;
  // iki tepe (harf araligi + kelime araligi) var mi? yoksa tek kume: merkez >= 0,22 ise HER isaret kelime boslugudur (justify edilmis, tarama/OCR kitaplari),
  // aksi halde varsayilan. (Zorla iki kumeye bolmek gercek kelime bosluklarini harf araligi sayip kelimeleri yapistiriyordu: ~%7 kayip)
  { const bins = new Array(32).fill(0); for (const r of ratios) bins[Math.min(31, Math.max(0, Math.round((r - 0.1) / 0.5 * 31)))]++;
    const sm = bins.map((_, i) => ((bins[i - 1] || 0) + 2 * bins[i] + (bins[i + 1] || 0)) / 4), p = sm.indexOf(Math.max(...sm));
    let q = -1; for (let i = 0; i < 32; i++) if (Math.abs(i - p) >= 5 && sm[i] >= 0.3 * sm[p] && (q < 0 || sm[i] > sm[q])) q = i;
    const bimodal = q >= 0 && Math.min(...sm.slice(Math.min(p, q), Math.max(p, q) + 1)) <= 0.6 * Math.min(sm[p], sm[q]);
    if (!bimodal) return 0.1 + p / 31 * 0.5 >= 0.22 ? 0.14 : 0.17; }   // 0,14: gercek kitapta olculdu (0,10: 1026 hata, 0,13: 670, 0,148: 586, 0,165: 1193, 0,19: 2003)
  let c1 = 0.13, c2 = 0.30;
  for (let it = 0; it < 40; it++) {
    const a = ratios.filter(r => Math.abs(r - c1) <= Math.abs(r - c2)), b = ratios.filter(r => Math.abs(r - c1) > Math.abs(r - c2));
    const n1 = a.length ? a.reduce((x, y) => x + y, 0) / a.length : c1, n2 = b.length ? b.reduce((x, y) => x + y, 0) / b.length : c2;
    if (Math.abs(n1 - c1) < 1e-4 && Math.abs(n2 - c2) < 1e-4) break; c1 = n1; c2 = n2;
  }
  const nb = ratios.filter(r => Math.abs(r - c1) > Math.abs(r - c2)).length, na = ratios.length - nb;
  if (Math.min(na, nb) < 0.05 * ratios.length || c2 - c1 < 0.07) return 0.17;      // tek kume: hepsi kelime boslugu (ya da hepsi harf araligi)
  return Math.min(0.19, Math.max(0.13, (c1 + c2) / 2));
}
async function calibrateSpacing(pdf, n, stratified = false) {
  const step = Math.max(1, Math.floor(n / 30)), ratios = [], explicit = [], samples = [];
  for (let i = 1; i <= n; i += step) {
    try {
      const page = await pdf.getPage(i); const tc = await page.getTextContent(); samples.push(i);
      for (const it of tc.items) {
        for (const c of String(it.str ?? '')) if (isMark(c)) ratios.push(markRatio(c));
        if (it.str === ' ' && it.width > 0) { const fs = Math.hypot(it.transform[2], it.transform[3]); if (fs > 6) explicit.push(it.width / fs); }   // ayri 'bosluk' ogesi: belgenin kendi gercek kelime boslugu
      }
      page.cleanup();
    } catch { /* ornek sayfa okunamazsa yok say */ }
  }
  const thr = decideThreshold(ratios);
  if (!stratified) return { thr, gapThr: Math.min(0.19, Math.max(0.13, thr)), markers: ratios.length, explicitN: explicit.length, samples, cand: null };
  const S = await stratifiedSample(pdf, n);   // YENI mod: aday esik ve kiyas, kitabin basindan/ortasindan/sonundan farkli sayfa turlerinden
  return { thr, gapThr: Math.min(0.19, Math.max(0.13, thr)), markers: ratios.length, explicitN: explicit.length, samples, stratSamples: S.pages, strat: S.info, cand: spacingCandidate(thr, S.ratios, S.explicit) };
}
// ~30 kalibrasyon sayfasi: kitap 3 bolume (bas/orta/son) ayrilir; her bolumde esit aralikli adaylarin metin yogunluguna gore (seyrek: baslik/bolum sayfasi ... yogun: govde) esit dagilimli ~10 sayfa secilir.
async function stratifiedSample(pdf, n) {
  const per = Math.min(n, 90), cands = [...new Set(Array.from({ length: per }, (_, k) => 1 + Math.floor(k * n / per)))], rows = [];
  for (const i of cands) {
    try {
      const page = await pdf.getPage(i); const tc = await page.getTextContent(); let chars = 0; const r = [], e = [];
      for (const it of tc.items) {
        const s = String(it.str ?? ''); chars += s.replace(/\s/g, '').length;
        for (const c of s) if (isMark(c)) r.push(markRatio(c));
        if (s === ' ' && it.width > 0) { const fs = Math.hypot(it.transform[2], it.transform[3]); if (fs > 6) e.push(it.width / fs); }
      }
      page.cleanup(); rows.push({ i, chars, r, e, third: Math.min(2, Math.floor((i - 1) * 3 / n)) });
    } catch { /* okunamazsa yok say */ }
  }
  const pick = [], want = n <= 30 ? n : 10;
  for (let t3 = 0; t3 < 3; t3++) {
    const g = rows.filter(x => x.third === t3 && x.chars >= 20).sort((x, y) => x.chars - y.chars || x.i - y.i);
    if (g.length <= want) { pick.push(...g); continue; }
    const used = new Set(); for (let k = 0; k < want; k++) { const j = Math.round(k * (g.length - 1) / (want - 1)); used.add(g[j]); } pick.push(...used);
  }
  pick.sort((x, y) => x.i - y.i);
  const ratios = [], explicit = []; for (const x of pick) { ratios.push(...x.r); explicit.push(...x.e); }
  const cut = (a, b) => pick.filter(x => x.chars >= a && x.chars < b).length;
  return { pages: pick.map(x => x.i), ratios, explicit, info: { bas: pick.filter(x => x.third === 0).length, orta: pick.filter(x => x.third === 1).length, son: pick.filter(x => x.third === 2).length, seyrek: cut(0, 600), orta_yogun: cut(600, 1800), yogun: cut(1800, 1e9) } };
}
// YENI bosluk adayi: belgenin kendi gercek bosluklarinin alt dilimi (%5) esik olarak kullanilir; yalniz mevcut esikten DUSUKSE ya da ayri bosluk ogeleri varsa aday olusur.
// Aday tek basina uygulanmaz: otomatik modda ornek sayfalarda sozlukte tanınan kelime orani artarsa secilir (aksi halde eski eşik).
// Apple Books'ta Turkce icin tireleme yok: iki yana yaslama kelime aralarini asiri acar (gercek cihaz goruntusu). false = metin sola yasli (okuyucu kendi ayarini kullanir). Geri donus: true.
export const IKI_YANA_YASLA = false;
export const SPACE_MODE_VARSAYILAN = 'otomatik';   // TEK ADIMDA GERI DONUS: bu sabiti 'eski' yap -> yeni algoritma hicbir yerde calismaz (kullanici onayi ile varsayilan otomatik)
const SP_MIN = 0.10;   // guvenli alt sinir (em): daha dar bosluk/isaret gercek kelime boslugu sayilmaz -> aday REDDEDILIR (kirpilmaz)
export function spacingCandidate(thr, ratios, explicit) {
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]; };
  const bounds = [SP_MIN, thr];                                   // ust sinir: mevcut esik (yeni esik ASLA daha yuksek olamaz)
  if (explicit.length < 100) return { rejected: 'gercek bosluk karakteri yok/az (' + explicit.length + ' < 100): mevcut davranis korunur', bounds };
  const spaceP5 = +q(explicit, 0.05).toFixed(3);
  if (spaceP5 < SP_MIN) return { rejected: 'gercek bosluk genisligi alt sinirin altinda (p5=' + spaceP5 + ' < ' + SP_MIN + ')', spaceP5, bounds };
  let nthr = thr, markP5 = null;
  if (ratios.length >= 30) { markP5 = +q(ratios, 0.05).toFixed(3); nthr = Math.min(thr, markP5 * 0.85); }
  if (nthr < SP_MIN) return { rejected: 'hesaplanan esik alt sinirin altinda (' + nthr.toFixed(3) + ' < ' + SP_MIN + ')', markP5, spaceP5, bounds };
  return { thr: nthr, explicit: true, markP5, spaceP5, bounds };
}

const mul = (m1, m2) => [m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1], m1[0] * m2[2] + m1[2] * m2[3],
  m1[1] * m2[2] + m1[3] * m2[3], m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5]];
const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const bboxOfRect = (m, x0, y0, x1, y1) => {
  const p = [apply(m, x0, y0), apply(m, x1, y0), apply(m, x1, y1), apply(m, x0, y1)];
  return { x0: Math.min(...p.map(a => a[0])), y0: Math.min(...p.map(a => a[1])), x1: Math.max(...p.map(a => a[0])), y1: Math.max(...p.map(a => a[1])) };
};
const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const mode = (a, step = 1) => { const c = new Map(); let best = null, bn = 0; for (const v of a) { const k = Math.round(v / step) * step; const n = (c.get(k) || 0) + 1; c.set(k, n); if (n > bn) { bn = n; best = k; } } return best; };
const pad4 = n => String(n).padStart(4, '0');
const TERMINAL = /[.!?…:;»”"')\]]\s*$/u;
const LOWER_START = /^[\s"“«(\[]*\p{Ll}/u;

// ---------------------------------------------------------------- sayfa cikarimi
const TERS = new WeakSet();   // metni bas asagi duran sayfalar
const gorunum = (page, o) => page.getViewport(TERS.has(page) ? { ...o, rotation: (page.rotate + 180) % 360 } : o);
export const sayfaGorunumu = gorunum;
// ---- Italik: ClearScan gibi araclar yazi tipine anlamsiz ad verir ("Fd291083"), addan italik anlasilmaz. Harflerin EGIMI sayfa goruntusunden olculur ve YAZI TIPI basina karar verilir.
// Olcum (3 kitap, ~390 bin harf): duz yazi tipleri -5..1 derece, italikler 9..12 derece, arada hic yok; adi gercekten "Italic" olan tip de 12 derece. Arada kalan tip italik SAYILMAZ.
const ADSIZ_FONT = /^(?:[A-Z]{6}\+)?(?:Fd|TT|T|F|R|C|CIDFont\+F|Font)\d+$/i, EGIM_ESIK = 7, EGIM_SAYFA = 40;
function egimAcisi(px, w, h) {   // px: 1 = murekkep; dikey izdusumu en keskin yapan kayma acisi
  const X = [], Y = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[y * w + x]) { X.push(x); Y.push(h - 1 - y); } if (X.length < 30) return null;
  let en = -1, ac = 0; for (let a = -6; a <= 22; a++) { const t = Math.tan(a * Math.PI / 180), q = new Float64Array(w + 2 * h + 2); for (let k = 0; k < X.length; k++) q[Math.round(X[k] - Y[k] * t) + h]++; let p = 0; for (let k = 0; k < q.length; k++) p += q[k] * q[k]; if (p > en) { en = p; ac = a; } } return ac;
}
function egimKarari(olcum) {   // [[aci, harf]] -> yazi tipi italik mi
  const v = [...olcum].sort((a, b) => a[0] - b[0]), top = v.reduce((q, x) => q + x[1], 0); if (top < 8) return false; let k = 0, orta = 0; for (const x of v) { k += x[1]; if (k * 2 >= top) { orta = x[0]; break; } }
  return orta >= EGIM_ESIK && v.filter(x => x[0] >= EGIM_ESIK).reduce((q, x) => q + x[1], 0) >= 0.6 * top;
}
async function egimOlc(pdf, ornek, env, isCancelled) {   // ornek: [{ n, fn, x, x1, base, fs, k }]
  const top = new Map(); for (const o of ornek) top.set(o.fn, (top.get(o.fn) || 0) + o.k); const eksik = new Map([...top].filter(x => x[1] >= 8).map(([f, k]) => [f, Math.min(80, k)])), olcum = new Map(), sayfa = new Map(); for (const o of ornek) if (eksik.has(o.fn)) sayfa.has(o.n) ? sayfa.get(o.n).push(o) : sayfa.set(o.n, [o]);
  let okunan = 0; while (okunan < EGIM_SAYFA && sayfa.size && !isCancelled()) { let en = 0, sec = 0; for (const [n, l] of sayfa) { const g = new Map(); for (const o of l) if (eksik.get(o.fn) > 0) g.set(o.fn, Math.min(eksik.get(o.fn), (g.get(o.fn) || 0) + o.k)); let p = 0; for (const [f, k] of g) p += k / Math.min(80, top.get(f)); if (p > en) { en = p; sec = n; } } if (!sec) break;
    const L = sayfa.get(sec); sayfa.delete(sec); okunan++; try { const page = await pdf.getPage(sec), v0 = gorunum(page, { scale: 1 }), sc = Math.min(4, Math.max(1, 1400 / v0.width)), vp = gorunum(page, { scale: sc }), W = Math.ceil(vp.width), H = Math.ceil(vp.height), { canvas, ctx } = env.makeCanvas(W, H); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
      try { await page.render({ canvasContext: ctx, viewport: vp }).promise;
        for (const o of L) { if (!(eksik.get(o.fn) > 0)) continue; const x = Math.max(0, Math.floor(o.x * sc)), y = Math.max(0, Math.floor((o.base - 0.8 * o.fs) * sc)), w = Math.min(W, Math.ceil(o.x1 * sc)) - x, h = Math.min(H, Math.ceil(o.base * sc) + 1) - y; if (w < 12 || h < 8) continue;
          const d = ctx.getImageData(x, y, w, h).data, px = new Uint8Array(w * h); for (let k = 0; k < px.length; k++) px[k] = d[k * 4] + d[k * 4 + 1] + d[k * 4 + 2] < 384 ? 1 : 0; const a = egimAcisi(px, w, h); if (a === null) continue;
          olcum.has(o.fn) ? olcum.get(o.fn).push([a, o.k]) : olcum.set(o.fn, [[a, o.k]]); eksik.set(o.fn, eksik.get(o.fn) - o.k); } }
      finally { try { canvas.width = 0; canvas.height = 0; } catch { /* yok say */ } try { page.cleanup(); } catch { /* yok say */ } } } catch { /* sayfa cizilemezse o sayfadan olcum alinmaz */ } }
  return { italik: new Set([...olcum].filter(x => egimKarari(x[1])).map(x => x[0])), sayfa: okunan, tip: olcum.size };
}
// Satirin kelimeleri ve harflerinin yazi tipleri: [[kelime, { tip: harf sayisi }]]
function harfTipleri(parca) {
  const out = []; let w = null; for (const [t, fn] of parca) for (const c of t.normalize('NFC')) { if (/\p{L}/u.test(c)) { if (!w) out.push(w = ['', {}]); w[0] += c; w[1][fn || ''] = (w[1][fn || ''] || 0) + 1; } else if (c !== '\u00AD' && !/\p{M}/u.test(c)) w = null; }
  if (w && /[-\u00AD]\s*$/.test(parca.map(x => x[0]).join(''))) w[2] = true; return out;
}
// Dipnot numarasi: govdede kelimeye yapisik duran numara ("Diyalektik"46"), AYNI sayfanin altinda ayni numarayla baslayan dipnot varsa ust simge yapilir (metin degismez).
// Numara yanlis okunmussa ("4B", ".so") yalniz su durumda duzeltilir: o numarali dipnot var, govdede kendisi yok, bir onceki numaranin yeri bulunmus, sonrakinden once ve harfler o rakamlara benziyor, tek aday var.
const RAKAM_BENZER = { 0: 'oOQ', 1: 'lIı|i', 2: 'zZ', 3: '', 4: 'A', 5: 'sS', 6: 'bG', 7: 'T', 8: 'B', 9: 'g' };
// Taranmis belgede Roma rakami "II" cogu kez "il", "III" "ili" okunur. Yalniz yaninda kesin baglam varsa duzelir ("il. cildinden", "Bd. il,", "ili numaralı"); tek basina "il" (şehir) degismez.
// Ortali bolum numaralari (1, n, III, iV): belgede art arda I..k dizisi olusturuyor ve en az biri kesin Roma ise ("III", "V" iceren) duzelir. "NachlaJ3" -> "Nachlaß": harften sonra "J3" yalniz ß goruntusudur.
function romaEsszet(blocks, st) {
  let say = 0; const not = (p, a, b, n) => { say++; if (st.report && st.report.length < 6000) st.report.push({ page: p, from: a, to: b, act: 'düzeltildi (' + n + ')', seviye: 'yüksek' }); };
  const R = w => w.length === 2 ? 'II' : 'III', KUR = [[/(?<=(?<!\p{L})(?:Bd|Kap|Cilt|Bölüm|Kitap|Kısım)\.? )(?:il|ll|ıı|ili|lll|ııı)(?=\s*[.,:;)])/gu, R, 'Roma rakamı'], [/(?<!\p{L})(?:il|ll|ıı|ili|lll|ııı)(?=\.? (?:cil[dt]|numaralı))/gu, R, 'Roma rakamı'], [/(?<=\p{Ll}{2})J3(?=\p{Ll}|(?![\p{L}\d]))/gu, () => 'ß', 'ß']];
  for (const b of blocks) { if ((b.type !== 'p' && b.type !== 'h') || !b.runs) continue; const t = b.runs.map(r => r.t).join(''), E = []; for (const [k, f, n] of KUR) for (const m of t.matchAll(k)) { E.push([m.index, m.index + m[0].length, f(m[0])]); not(b.page, m[0], f(m[0]), n); } if (E.length) { E.sort((x, y) => x[0] - y[0]); applyEdits(b.runs, E); b.text = b.runs.map(r => r.t).join(''); } }
  for (const b of blocks) if (b.type === 'p' && b.runs && /^\s*(?:il|ili|ll|lll)\.?\s*$/.test(b.text)) { const e = b.text.trim(), y = R(e.replace('.', '')) + (/\.$/.test(e) ? '.' : ''); b.runs = [{ ...b.runs[0], t: y }]; b.text = y; not(b.page, e, y, 'tek başına bölüm numarası'); }
  const S = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'], aday = blocks.filter(b => b.type === 'p' && b.cls === 'c' && b.runs && /^\s*[1lıiInVvXx]{1,5}\s*$/.test(b.text)), oku = t => { const x = t.trim().replace(/n/g, 'II').replace(/[1lıi]/g, 'I').toUpperCase(); return S.indexOf(x) + 1; };
  const G = [[]]; for (const b of aday) { const n = oku(b.text); if (!n) continue; const g = G[G.length - 1]; if (n === g.length + 1) g.push(b); else G.push(n === 1 ? [b] : []); }
  for (const g of G) if (g.length >= 3 && g.some(b => /V|X|III/.test(b.text))) g.forEach((b, k) => { const e = b.text.trim(); if (e !== S[k]) { b.runs = [{ ...b.runs[0], t: S[k] }]; b.text = S[k]; not(b.page, e, S[k], 'bölüm numarası, I–' + S[g.length - 1] + ' dizisinden'); } });
  return say;
}
// Satir icindeki toz/leke nokta okunmus: "k.i", "bırak.ılır". Birlesik hali sozlukte VE sag parca kendi basina kelime degilse birlesir ("geldi.sonra", adresler kalir).
function noktaLeke(blocks, dict, st) {
  let say = 0; for (const b of blocks) { if (b.type !== 'p' || !b.runs) continue; const t = b.runs.map(r => r.t).join(''), E = [];
    for (const m of t.matchAll(/(?<![\p{L}\d.\/@])(\p{L}\p{Ll}*)\.(\p{Ll}+)(?![\p{L}\d.\/@])/gu)) { const x = trLower(m[1]), y = m[2], w = x + y; if (/[aeıioöuüâîû]/.test(w) && (w.length < 4 ? dict.has(w) : dict.has(w) || gecerliCekim(w, dict)) && !dict.has(y) && !morphKnown(y, dict, 2)) { E.push([m.index, m.index + m[0].length, m[1] + y]); say++; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: m[0], to: m[1] + y, act: 'düzeltildi (kelime içindeki leke nokta sanılmış)', seviye: 'yüksek' }); } }
    if (E.length) { applyEdits(b.runs, E); b.text = b.runs.map(r => r.t).join(''); } }
  return say;
}
// Dipnotun basindaki bozuk numara, yalniz bir onceki dipnotun numarasindan bir sonraki sayiysa yazilir ("1 0 1" -> "101")
function dipnotBasNo(blocks, st) {
  let say = 0; const N = []; for (const b of blocks) { if (b.type !== 'p' || b.cls !== 'fn' || !b.runs) continue; const t = b.runs.map(r => r.t).join(''), z = DN_BOZUK.exec(t), duz = z && /^\s*\d{1,3}\s*$/.test(z[1]), m = z && !duz ? null : /^\s*(\d{1,3})(?=\s*[\p{L}(\["“])/u.exec(t); if (m) N.push({ no: +m[1], ok: true }); else if (z) N.push({ b, no: dnNo(z[1]), eski: z[0], ok: false }); }
  N.forEach((x, k) => { if (x.ok || !x.no) return; const a = N[k - 1], son = N.findIndex((y, q) => q > k && y.ok), c = N[son]; if (!a || !a.ok || !(x.no > a.no)) return;
    const zincir = c && x.no < c.no && c.no - a.no <= 12 && N.slice(k, son).every((y, q, Z) => !q || y.no > Z[q - 1].no) && x.no + (son - k) <= c.no; if (x.no !== a.no + 1 && !zincir) return;   // siradaki sayi, ya da iki saglam numaranin arasinda artarak giden dizi
    applyEdits(x.b.runs, [[0, x.eski.length, x.no + ' ']]); x.b.text = x.b.runs.map(r => r.t).join(''); x.ok = true; say++; if (st.report && st.report.length < 6000) st.report.push({ page: x.b.page, from: x.eski.trim(), to: String(x.no), act: 'düzeltildi (dipnotun kendi numarası, dipnot sırasından)', seviye: 'yüksek' }); });
  return say;
}
// Numarali kisa baslik dizisi ("Hile I", "Hile xıı", "Hile XXX.V"): ayni sozcukle en az 5 kez, sirayla artan Roma rakami. Kalan parca (dipnot numarasi) aynen kalir
function romaDizi(blocks, st) {
  const G = new Map(), dizi = []; let say = 0; for (const b of blocks) { if ((b.type !== 'p' && b.type !== 'h') || !b.runs || b.cls === 'fn' || b.verse) continue; const t = b.runs.map(r => r.t).join(''), m = /^\s*(\p{Lu}\p{Ll}{2,}) ([ıIlivxVXLn.]{1,10}[\doOasSB lıI1]{0,6}\.?)\s*$/u.exec(t); if (m) (G.get(m[1]) || G.set(m[1], []).get(m[1])).push({ b, t, o: t.indexOf(m[2], m[1].length), w: m[2] }); }
  const roma = n => { let r = ''; for (const [v, x] of [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { r += x; n -= v; } return r; }, fn = new Set(blocks.filter(b => b.cls === 'fn').map(b => { const m = /^\s*(\d{1,3})\s/.exec(b.text || ''); return m ? b.page + ':' + +m[1] : ''; }));
  for (const L of G.values()) { if (L.length < 5) continue; let k = 0; const P = [];
    for (const x of L) { const harf = []; for (let i = 0; i < x.w.length; i++) { const c = x.w[i]; if (/[ .]/.test(c)) continue; const y = c === 'n' ? 'II' : /[lıiI1]/.test(c) ? 'I' : c.toUpperCase(); for (const q of y) harf.push([q, i + 1]); }
      const S = harf.map(h => h[0]).join(''); let sec = 0, uz = 0; for (let n = k + 1; n <= k + 3 && !sec; n++) { const r = roma(n); if (!S.startsWith(r)) continue; const z = harf[r.length - 1][1], kal = x.w.slice(z).replace(/[\s.]/g, ''); if (harf[r.length] && harf[r.length][1] === z) continue; const no = dnNo(kal || '0'); if (!kal || (kal.length >= 2 && (/[2-9oOasSB]/.test(kal) || [0, 1].some(d => fn.has((x.b.page + d) + ':' + no))))) { sec = n; uz = z; } }
      if (sec) { P.push({ x, r: roma(sec), z: uz }); k = sec; } }
    if (P.length < 5 || P.length < L.length * 0.8) continue; const h = L.find(x => x.b.type === 'h');
    for (const { x, r, z } of P) { const eski = x.w.slice(0, z); if (eski !== r) { applyEdits(x.b.runs, [[x.o, x.o + z, r]]); x.b.text = x.b.runs.map(q => q.t).join(''); say++; if (st.report && st.report.length < 6000) st.report.push({ page: x.b.page, from: eski, to: r, act: 'düzeltildi (Roma rakamı, başlık dizisinden)', seviye: 'yüksek' }); }
      dizi.push({ b: x.b, r, on: x.o, lvl: h ? h.b.lvl : 0 }); } }
  return dizi;
}
// Kitap boyunca artan dipnot numaralari: metinde yeri bulunamamis numara ("haksiz.ı26", "eskrimde ı2s Belediye", "çıkar.sı"), kendinden onceki ve sonraki YERI BILINEN numaralarin arasinda aranir.
// Harf benzerligiyle okunabilen TEK yer varsa ust simge yazilir; birden cok yer varsa ya da numaralar bastan basliyorsa dokunulmaz.
const NO_BENZER = { 0: '0oOQ', 1: '1lIı|iJ', 2: '2zZ', 3: '3J', 4: '4A', 5: '5sS', 6: '6bGu', 7: '7T', 8: '8Ba', 9: '9g' };
function dipnotKalan(blocks, dict, st) {
  const N = []; blocks.forEach((b, i) => { const m = b.type === 'p' && b.cls === 'fn' && /^\s*(\d{1,3})(?=\s*[\p{L}(\["“])/u.exec(b.text || ''); if (m) N.push({ no: +m[1], i, page: b.page }); });
  if (N.length < 5) return 0; let ters = 0; for (let k = 1; k < N.length; k++) if (N[k].no <= N[k - 1].no) ters++; if (ters > 0.03 * N.length) return 0;   // numara her sayfada/bolumde yeniden basliyor
  // kendisi taninmamis (onceki nota yapismis) dipnot: iki komsu numara arasindaki en cok 3'luk bosluk da aranir
  for (let k = N.length - 1; k > 0; k--) { const f = N[k].no - N[k - 1].no; if (f > 1 && f <= 4 && N[k].page - N[k - 1].page <= 3) for (let q = f - 1; q > 0; q--) N.splice(k, 0, { no: N[k - 1].no + q, i: N[k].i, page: N[k].page, bas: N[k - 1].page, sanal: true }); }
  const metin = b => b.runs.map(r => r.t).join(''), yer = new Map(), son = b => b.sonSayfa || b.page, once = (a, b) => a.i < b.i || (a.i === b.i && a.o < b.o); let say = 0;
  const tara = () => { yer.clear(); blocks.forEach((b, i) => { if (!b.runs || b.cls === 'fn') return; let o = 0; for (const r of b.runs) { if (r.sup && /^\d{1,3}$/.test(r.t.trim())) { const n = +r.t; if (yer.has(n)) yer.get(n).cok = true; else yer.set(n, { i, o }); } o += r.t.length; } }); };
  tara();
  for (let tur = 0; tur < 2; tur++) { const E = [];
    for (const x of N) { if (x.no < 10 || yer.has(x.no) || N.filter(y => y.no === x.no).length > 1) continue; let a = null, c = null; for (const [n, q] of yer) { if (q.cok) continue; if (n < x.no && (!a || n > a.n)) a = { n, ...q }; if (n > x.no && (!c || n < c.n)) c = { n, ...q }; }
      const rx = [...String(x.no)].map(d => '[' + NO_BENZER[d] + ']').join('\\s?'), re = new RegExp('(?<=[\\p{L}\\]»)][.,;:!?"”’\')\\]»]{1,3})\\s?' + rx + '(?![\\p{L}\\d]|[.,]\\d|\\s\\d)|(?<=\\p{L}{3})\\s?' + rx + '(?![\\p{L}\\d]|[.,]\\d|\\s\\d)', 'gu'), L = [];
      for (let i = a ? a.i : 0; i <= Math.min(blocks.length - 1, c ? c.i : x.i + 3); i++) { const b = blocks[i]; if (b.type !== 'p' || !b.runs || b.cls === 'fn' || b.verse || b.page > x.page || son(b) + 1 < (x.bas || x.page)) continue; const t = metin(b);
        for (const m of t.matchAll(re)) { const h = m[0].replace(/\s/g, ''), q = { i, o: m.index, z: m.index + m[0].length, eski: m[0], no: x.no }, bos = /^\s/.test(m[0]), nokta = /[^\p{L}]$/u.test(t.slice(0, m.index)); if ((a && !once(a, q)) || (c && !once(q, c))) continue;
          if (!/\d/.test(h) && (dict.has(trLower(h)) && (bos || !nokta) || (bos && h.length < 3) || (!nokta && !bos))) continue;   // yalniz harften olusan aday gercek kelime olmamali
          if (/^\d+$/.test(h) && !nokta && bos) continue;   // "Numaralı 12": metindeki sayi
          L.push(q); } }
      if (x.sanal && L.length === 2 && /^\s*[\d\s]+$/.test(L[1].eski) && /^\s+\p{Lu}/u.test(metin(blocks[L[1].i]).slice(L[1].z))) L.pop();   // ikincisi notun kendisi: "5 1 Bir beyanın..."
      if (L.length === 1 && !(x.sanal && !/[^\p{L}\d]$/u.test(metin(blocks[L[0].i]).slice(0, L[0].o)))) E.push(L[0]); }
    const F = E.filter(q => !E.some(r => r !== q && r.i === q.i && r.o < q.z && q.o < r.z) && !E.some(r => r !== q && (r.no < q.no) !== once(r, q))); if (!F.length) break;   // ayni yer iki numaraya aday ya da sira bozuk: birak
    for (const q of F.sort((x, y) => y.i - x.i || y.o - x.o)) { const b = blocks[q.i], R = []; let p = 0, konan = false; for (const r of b.runs) { const s0 = p, e = p + r.t.length; p = e; if (e <= q.o || s0 >= q.z) { R.push(r); continue; } if (q.o > s0) R.push({ ...r, t: r.t.slice(0, q.o - s0) }); if (!konan) { R.push({ ...r, t: String(q.no), sup: true }); konan = true; } if (e > q.z) R.push({ ...r, t: r.t.slice(q.z - s0) }); }
      b.runs = R; b.text = metin(b); say++; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: q.eski.trim(), to: String(q.no), act: 'düzeltildi (dipnot numarası, kitap boyu sıradan)', seviye: 'yüksek' }); }
    tara(); }
  return say;
}
// romaDizi'nin ardindan (dipnotNo'dan sonra): basliga yapisik dipnot isareti, o sayfanin henuz isaretlenmemis dipnotlarindan TEK biriyle uyusuyorsa yazilir; dizi ayni duzeyde baslik olur
function diziBitir(blocks, dizi, st) {
  const fn = new Map(), var_ = new Set(), T = { ı: '17', l: '17', I: '17', i: '17', 1: '17', o: '0', O: '0', a: '8', B: '8', s: '58', S: '58' }; for (const b of blocks) { const m = b.cls === 'fn' && /^\s*(\d{1,3})\s/.exec(b.text || ''); if (m) (fn.get(b.page) || fn.set(b.page, []).get(b.page)).push(+m[1]); for (const r of b.runs || []) if (r.sup && /^\d+$/.test(r.t)) var_.add(b.page + ':' + r.t); }
  for (const { b, r, on, lvl } of dizi) { const t = b.runs.map(q => q.t).join(''), z = on + r.length, kal = t.slice(z), h = kal.replace(/[\s.]/g, '');
    if (h.length >= 2 && !/^\d+$/.test(b.runs[b.runs.length - 1].sup ? b.runs[b.runs.length - 1].t : 'x')) { const A = [b.page, b.page + 1].flatMap(p => (fn.get(p) || []).filter(n => !var_.has(b.page + ':' + n))), U = A.filter(n => { const d = String(n); return d.length === h.length && [...h].every((c, i) => (T[c] || c).includes(d[i])); });
      let sirada = false; if (!U.length) { const onceki = Math.max(0, ...blocks.slice(0, blocks.indexOf(b)).flatMap(q => q.cls === 'fn' ? [] : (q.runs || []).filter(r => r.sup && /^\d{1,3}$/.test(r.t)).map(r => +r.t))), n = onceki + 1, d = String(n); if (A.includes(n) && d.length === h.length && h.length >= 3 && [...h].filter((c, i) => (T[c] || c).includes(d[i])).length >= h.length - 1) { U.push(n); sirada = true; } }   // siradaki tek isaretsiz dipnot, en cok bir rakami farkli okunmus
      if (U.length === 1 && (sirada || !(/[ılIi]$/.test(h) && A.includes(U[0] + 1)))) { const bas = { ...b.runs[0], t: t.slice(0, z) }; delete bas.sup; b.runs = [bas, { ...bas, t: String(U[0]), sup: true }]; b.text = b.runs.map(q => q.t).join(''); if (h !== String(U[0]) && st.report && st.report.length < 6000) st.report.push({ page: b.page, from: kal.trim(), to: String(U[0]), act: 'düzeltildi (dipnot numarası, sayfadaki dipnotlardan)', seviye: 'yüksek' }); } }
    if (lvl && b.type === 'p') { b.type = 'h'; b.lvl = lvl; b.cls = ''; } }
}
function dipnotNo(blocks, st) {
  dipnotBasNo(blocks, st);
  let say = 0, duz = 0; const by = new Map(); blocks.forEach((b, i) => { if (b.type !== 'p' || !b.runs || b.verse) return; const m = /^\s*(\d{1,3})\s+[\p{L}(\[“"‘']/u.exec(b.text || ''); if (m) (by.get(b.page) || by.set(b.page, []).get(b.page)).push({ i, no: +m[1] }); });
  const metin = b => b.runs.map(r => r.t).join(''), yaz = (b, o, z, yeni) => { const R = []; let p = 0, konan = false; for (const r of b.runs) { const a = p, e = p + r.t.length; p = e; if (e <= o || a >= z) { R.push(r); continue; } if (o > a) R.push({ ...r, t: r.t.slice(0, o - a) }); if (!konan) { R.push({ ...r, t: yeni, sup: true }); konan = true; } if (e > z) R.push({ ...r, t: r.t.slice(z - a) }); } b.runs = R; b.text = metin(b); };
  for (const [pg, ham] of by) { const not = ham.filter((x, k) => (k === 0 || x.no === ham[k - 1].no + 1) || (ham[k + 1] && ham[k + 1].no === x.no + 1)), ilk = Math.min(...not.map(x => x.i)); if (!not.length) continue;
    const govde = []; for (let i = Math.max(0, ilk - 40); i < ilk; i++) { const b = blocks[i]; if (b.type === 'p' && b.runs && !b.verse && (b.page === pg || (b.page === pg - 1 && !blocks.slice(i + 1, ilk).some(q => q.page === pg - 1 && q.type === 'p' && q.cls !== 'fn')))) govde.push(i); }
    const yer = new Map(); for (const { no } of not) { const L = []; for (const i of govde) for (const m of metin(blocks[i]).matchAll(new RegExp('(?<=\\p{L}[\\p{P}]{0,3})' + no + '(?![\\d\\p{L}]|[.,]\\d)', 'gu'))) { let p = 0, sup = false; for (const r of blocks[i].runs) { if (m.index >= p && m.index < p + r.t.length) sup = !!r.sup; p += r.t.length; } L.push({ i, o: m.index, z: m.index + m[0].length, sup }); } if (L.length === 1) yer.set(no, L[0]); }
    const once = (a, b) => a.i < b.i || (a.i === b.i && a.o < b.o), is = [];
    for (const { no } of not) { if (yer.has(no) || no < 10) continue; let a = yer.get(no - 1), kati = false; if (!a) { const k = [...yer.keys()].filter(x => x < no); a = k.length ? yer.get(Math.max(...k)) : null; kati = true; } const c = yer.get(no + 1), L = [], d = String(no), rx = [...d].map(x => '[' + x + RAKAM_BENZER[x] + ']').join('');
      for (const i of govde) for (const m of metin(blocks[i]).matchAll(new RegExp('(?<=\\p{L}[\\p{P}]{1,3})' + rx + '(?![\\d\\p{L}])|(?<=\\p{L})(?=.?\\d)' + rx + '(?![\\d\\p{L}])|(?<=\\p{Ll})(?=\\p{Lu}{2})' + rx + '(?![\\d\\p{L}])', 'gu'))) { const q = { i, o: m.index, z: m.index + m[0].length, eski: m[0], yeni: d }; if ((!a || once(a, q)) && (!c || once(q, c)) && (!kati || /^\p{Lu}{2}$/u.test(q.eski))) L.push(q); }   // onceki numara bulunamadiysa yalniz "değiştirildiğiniBB" gibi kelimede olamayacak bitis
      if (L.length === 1) { yer.set(no, L[0]); } }
    for (const [no, q] of yer) if (!q.sup) is.push({ ...q, no }); is.sort((a, b) => b.i - a.i || b.o - a.o);
    for (const q of is) { yaz(blocks[q.i], q.o, q.z, String(q.no)); say++; if (q.eski) { duz++; if (st.report && st.report.length < 6000) st.report.push({ page: pg, from: q.eski, to: q.yeni, act: 'düzeltildi (dipnot numarası, sayfadaki dipnot sırasından)', seviye: 'yüksek' }); } } }
  return { say, duz };
}
// Metin tamamen bittikten SONRA: sayfanin ham kelimeleri (yazi tipi bilinen) ile son metnin kelimeleri siraya gore eslenir, italik olanlar isaretlenir. Metnin tek harfi degismez; eslesmeyen kelime duz kalir.
function italikYaz(blocks, pages, italik) {
  const ham = new Map(), al = p => { if (ham.has(p)) return ham.get(p); const pg = pages[p - 1], W = []; let var_ = false; if (pg && pg.n === p) for (const l of pg.lines || []) for (const [k, t] of (l.fw || []).entries()) { let e = 0, n = 0; for (const f in t[1]) { n += t[1][f]; if (italik.has(f)) e += t[1][f]; } const o = W[W.length - 1]; if (k === 0 && o && o.tire) { o.w += trLower(t[0]); o.e += e; o.n += n; o.tire = !!t[2]; } else W.push({ w: trLower(t[0]), e, n, tire: !!t[2] }); if (e) var_ = true; } const r = { W, var_ }; ham.set(p, r); return r; };
  let say = 0; const isle = (runs, p, son = 0) => { if (runs.some(r => r.i)) return runs; const a = al(p), b = al(p + 1); if (!a.var_ && !b.var_ && !(son > p + 1)) return runs; const t = runs.map(r => r.t).join(''), F = [...t.matchAll(/\p{L}+/gu)].map(m => ({ o: m.index, z: m.index + m[0].length, w: trLower(m[0]), ie: false })); if (!F.length) return runs; const yun = f => /[\u0370-\u03FF\u1F00-\u1FFF]/.test(f.w);
    const B = [...a.W, ...b.W]; for (let q = p + 2; q <= son; q++) B.push(...al(q).W); const uy = x => !x.n ? false : x.e * 2 > x.n; if (F.length < 3) { for (const f of F) { const k = a.W.filter(x => x.w === f.w); f.ie = k.length > 0 && k.every(uy); } }
    else for (const e of siraEsle(F.map(x => x.w), B.map(x => x.w))) { const P = B.slice(e.j, e.j + e.m), ie = P.reduce((q, x) => q + x.e, 0) * 2 > P.reduce((q, x) => q + x.n, 0); for (let k = e.i; k < e.i + e.n; k++) F[k].ie = ie; }
    for (const f of F) if (yun(f)) f.ie = false; if (!F.some(f => f.ie)) return runs; say += F.filter(f => f.ie).length;
    // bosluksuz parca (O'nun, akla/zekâya) tek kelimedir: harflerin cogu; iki italik kelime arasindaki bosluk/isaret de italik
    const ie = new Uint8Array(t.length); let once = null; for (const m of t.matchAll(/[^\s\/]+/g)) { const x = m.index, z = x + m[0].length; let n = 0, k = 0; for (const f of F) if (f.o >= x && f.z <= z) { n += f.z - f.o; if (f.ie) k += f.z - f.o; } const it = n > 0 && k * 2 > n; if (it) ie.fill(1, x, z); if (once && once.it && it) ie.fill(1, once.z, x); once = { z, it }; }
    const R = []; let pos = 0; for (const r of runs) { let k = 0; while (k < r.t.length) { let q = k; while (q < r.t.length && ie[pos + q] === ie[pos + k]) q++; R.push({ ...r, t: r.t.slice(k, q), ie: !!ie[pos + k] && !r.sup }); k = q; } pos += r.t.length; if (!r.t.length) R.push(r); } return R; };
  for (const b of blocks) { if (b.type !== 'p' || !b.runs) continue; b.runs = isle(b.runs, b.page, b.sonSayfa); if (b.verse && b.lines) for (const l of b.lines) if (l.runs) l.runs = isle(l.runs, b.page); }
  return say;
}
async function extractPage(pdf, pdfjs, page, n, helpers) {
  const O = pdfjs.OPS;
  // Sayfadaki harflerin cogu 180 derece ters ise sayfa cevrilerek okunur; yoksa satirlar sondan basa dizilir
  const tc = await page.getTextContent();
  { const V0 = page.getViewport({ scale: 1 }).transform; let duz = 0, ters = 0;
    for (const it of tc.items) { const k = String(it.str || '').trim().length; if (!k || !it.transform) continue; const t = mul(V0, it.transform); if (Math.abs(t[1]) > Math.abs(t[0]) * 0.2) continue; if (t[0] < 0 && t[3] > 0) ters += k; else duz += k; }
    if (ters >= 40 && ters > 4 * duz) TERS.add(page); }
  const vp = gorunum(page, { scale: 1 });
  const W = vp.width, H = vp.height, V = vp.transform;
  const ol = await page.getOperatorList(); // yazi tiplerini de yukler
  const imgs = [], paths = []; let glyphTot = 0, glyphBad = 0, invGlyphs = 0, visGlyphs = 0, tmode = 0; const tstack = [];
  let ctm = [1, 0, 0, 1, 0, 0]; const stack = [];
  // yumusak tire: pdf.js yazi icerigi satir sonu U+00AD'yi dusuruyor; glifin kendisi islem listesinde var. Satir (taban cizgisi) konumu izlenir.
  let tm = [1, 0, 0, 1, 0, 0], lm = tm, lead = 0; const shy = [];
  const unit = () => bboxOfRect(mul(V, ctm), 0, 0, 1, 1);
  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i], a = ol.argsArray[i];
    if (fn === O.beginText) { tm = lm = [1, 0, 0, 1, 0, 0]; }
    else if (fn === O.setTextMatrix && a && a.length >= 6) { tm = lm = [a[0], a[1], a[2], a[3], a[4], a[5]]; }
    else if ((fn === O.moveText || fn === O.setLeadingMoveText) && a) { if (fn === O.setLeadingMoveText) lead = -a[1]; lm = mul(lm, [1, 0, 0, 1, a[0], a[1]]); tm = lm; }
    else if (fn === O.setLeading && a) lead = a[0];
    else if (fn === O.nextLine) { lm = mul(lm, [1, 0, 0, 1, 0, -lead]); tm = lm; }
    if (fn === O.showText && a && a[0]) {
      { let last = null; for (const g of a[0]) if (g && typeof g === 'object' && !g.isSpace && g.unicode !== undefined && g.unicode.trim() !== '') last = g; if (last && (last.unicode === '\u00AD' || last.unicode === '\u00B7')) shy.push(mul(V, mul(ctm, tm))[5]); }
      for (const g of a[0]) {
        if (!g || typeof g !== 'object' || g.isSpace) continue;
        glyphTot++; if (tmode === 3) invGlyphs++; else visGlyphs++; const u = g.unicode;
        if (u === '\uFFFD') { if (!helpers.resolve) glyphBad++; } else if (!u || u === '\u0000' || ((/[\uE000-\uF8FF\u0001-\u0008\u000E-\u001F]/.test(u)) && !PUA[u])) glyphBad++;
      }
    } else if (fn === O.setTextRenderingMode) tmode = a[0];
    else if (fn === O.save) { stack.push(ctm); tstack.push(tmode); }
    else if (fn === O.restore) { ctm = stack.pop() || [1, 0, 0, 1, 0, 0]; if (tstack.length) tmode = tstack.pop(); }
    else if (fn === O.transform) ctm = mul(ctm, a);
    else if (fn === O.paintFormXObjectBegin) { stack.push(ctm); if (a && a[0]) ctm = mul(ctm, a[0]); }
    else if (fn === O.paintFormXObjectEnd) ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    else if (fn === O.paintImageXObject || fn === O.paintInlineImageXObject || fn === O.paintImageMaskXObject ||
             fn === O.paintImageXObjectRepeat || fn === O.paintSolidColorImageMask) { const bb = unit(); const pxw = fn === O.paintImageXObject || fn === O.paintImageXObjectRepeat ? (a && typeof a[1] === 'number' ? a[1] : 0) : (a && a[0] && typeof a[0].width === 'number' ? a[0].width : 0); if (pxw > 0) bb.px = pxw; imgs.push(bb); }
    else if (fn === O.constructPath) {
      const next = ol.fnArray[i + 1];
      if (next === O.clip || next === O.eoClip || next === O.endPath) continue; // yalniz kirpma yolu
      let mm = a && a[2];
      // pdf.js egrilerde (elips, daire, yuvarlak kose) yalniz baslangic noktasini minMax verir: egri kontrol noktalarindan tam kutu hesapla
      if (a && Array.isArray(a[0]) && Array.isArray(a[1]) && a[0].some(o => o === O.curveTo || o === O.curveTo2 || o === O.curveTo3)) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const c = a[1];
        for (let k = 0; k + 1 < c.length; k += 2) { x0 = Math.min(x0, c[k]); x1 = Math.max(x1, c[k]); y0 = Math.min(y0, c[k + 1]); y1 = Math.max(y1, c[k + 1]); }
        if (x1 >= x0 && y1 >= y0) mm = [x0, y0, x1, y1];
      }
      if (!mm || mm.length < 4) continue;
      paths.push(bboxOfRect(mul(V, ctm), mm[0], mm[1], mm[2], mm[3]));
    }
  }
  // yazi
  const fontCache = new Map();
  const fontFlags = id => {
    if (fontCache.has(id)) return fontCache.get(id);
    let nm = ''; try { const f = page.commonObjs.has(id) ? page.commonObjs.get(id) : null; nm = (f && f.name) || ''; } catch { /* yok say */ }
    let miss = false; try { const f = page.commonObjs.has(id) ? page.commonObjs.get(id) : null; miss = !!(f && (f.missingFile || f.isType3Font === false && f.systemFontInfo)); } catch { /* yok say */ }
    const r = { b: /bold|black|heavy|semibold|demi/i.test(nm), i: /italic|oblique|slanted/i.test(nm), nm: nm || String((tc.styles && tc.styles[id] && tc.styles[id].fontFamily) || id), miss, chars: 0, weird: 0, pua: 0, digitMix: 0 };
    fontCache.set(id, r); return r;
  };
  const items = [], dmgBoxes = []; let rawChars = 0, weirdChars = 0, damaged = 0, fffdFixed = 0;
  for (const it of tc.items) {
    const raw = String(it.str ?? ''); rawChars += raw.replace(/[\s\uFDD0-\uFDEF]/g, '').length;
    { const fi = fontFlags(it.fontName); fi.chars += raw.replace(/\s/g, '').length; for (const c of raw) if (/[\u0000-\u0008\u000E-\u001F\uFFFD]/.test(c) || (/[\uE000-\uF8FF]/.test(c) && !PUA[c])) fi.weird++; if (/\p{L}[0-9]\p{L}/u.test(raw)) fi.digitMix++; }
    for (const c of raw) { if (/[\u0000-\u0008\u000E-\u001F]/.test(c) || (c === '\uFFFD' && !helpers.resolve) || (/[\uE000-\uF8FF]/.test(c) && !PUA[c])) weirdChars++; }
    // okunamayan karakter (U+FFFD) atilmaz ve tahmin edilmez: sayfada tek bir tane bile varsa sayfa resim olarak eklenir (harf kaybi/kaymasi olmaz)
    let rawS = String(it.str ?? ''); if (rawS.includes('\uFFFD')) { const rr = helpers.resolve ? helpers.resolve(rawS) : { text: rawS, ok: false }; rawS = rr.text; if (!rr.ok) { damaged++; { const tt = mul(V, it.transform), ff0 = Math.hypot(tt[2], tt[3]) || 10; dmgBoxes.push({ x: tt[4], x1: tt[4] + Math.max(0, it.width || 0), top: tt[5] - ff0 * 0.8, bottom: tt[5] + ff0 * 0.2, fs: ff0, rot: Math.abs(Math.atan2(tt[1], tt[0])) > 0.2 }); } rawS = rawS.replace(/\uFFFD/g, ''); } else fffdFixed++; }
    const s = normStr(fixMarkers(rawS, helpers.thr ?? 0.17)); if (!s) continue;
    const t = mul(V, it.transform);
    const fs = Math.hypot(t[2], t[3]) || Math.abs(it.height) || 10;
    const ang = Math.atan2(t[1], t[0]);
    const w = Math.max(0, it.width || 0), ff = fontFlags(it.fontName);
    const o = { s, x: t[4], x1: t[4] + w, base: t[5], fs, top: t[5] - fs * 0.8, bottom: t[5] + fs * 0.2, b: ff.b, i: ff.i, fn: ADSIZ_FONT.test(ff.nm) ? ff.nm : undefined, rot: Math.abs(ang) > 0.2, link: null, kind: 't', ord: items.length };
    if (o.rot) { // dikey/egik metin: kabaca kutu
      const ex = t[4] + w * Math.cos(ang), ey = t[5] + w * Math.sin(ang);
      o.x = Math.min(t[4], ex) - fs * 0.2; o.x1 = Math.max(t[4], ex) + fs * 0.2; o.top = Math.min(t[5], ey) - fs * 0.8; o.bottom = Math.max(t[5], ey) + fs * 0.2; o.base = o.bottom;
    }
    items.push(o);
  }
  // ayri ' ' ogesi (yalniz bosluk): sonraki kelime ogesine 'spaceBefore' isareti; yalniz spaceMode yeni/otomatik'te kullanilir, mevcut davranisi degistirmez
  for (let k = 1; k < items.length - 1; k++) { const sp = items[k]; if (sp.rot || sp.s.trim() !== '' || !(sp.x1 - sp.x > 0)) continue;
    let pI = k - 1; while (pI >= 0 && items[pI].s.trim() === '') pI--; let nI = k + 1; while (nI < items.length && items[nI].s.trim() === '') nI++;
    if (pI >= 0 && nI < items.length && !items[pI].rot && !items[nI].rot && Math.abs(items[pI].base - items[nI].base) < 0.4 * items[nI].fs) items[nI].spaceBefore = true; }
  for (const y of shy) {   // satir sonu yumusak tire: satirin son ogesine isaret konur
    let best = null; for (const o of items) if (!o.rot && Math.abs(o.base - y) < 0.4 * o.fs && o.s.trim() && (!best || o.x1 > best.x1)) best = o;
    if (best) { if (/\p{L}\u00B7\s*$/u.test(best.s)) best.s = best.s.replace(/\u00B7(\s*)$/, '\u00AD'); else if (!best.s.endsWith('\u00AD') && !/\u00B7\s*$/.test(best.s)) best.s += '\u00AD'; }   // satir sonu "·" da tire glifidir ("hisset· tim")
  }
  // baglantilar
  const links = [];
  try {
    for (const an of await page.getAnnotations({ intent: 'display' })) {
      if (an.subtype !== 'Link' || !an.rect) continue;
      const [x0, y0, x1, y1] = vp.convertToViewportRectangle(an.rect);
      let target = null;
      if (an.dest) { const p = await helpers.destPage(an.dest); if (p) target = { page: p }; }
      else if (an.url && /^(https?:|mailto:)/i.test(an.url.trim())) target = { url: clean(an.url.trim()) };
      if (target) links.push({ x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), ...target });
    }
  } catch { /* baglanti okunamazsa metin yine de gelir */ }
  const linked = [];
  for (const it of items) {
    const cy = (it.top + it.bottom) / 2;
    const cand = it.rot ? [] : links.filter(l => cy >= l.y0 - 2 && cy <= l.y1 + 2 && l.x1 > it.x + 0.5 && l.x0 < it.x1 - 0.5).sort((a, b) => a.x0 - b.x0);
    if (!cand.length) { linked.push(it); continue; }
    const w = it.x1 - it.x, len = it.s.length, S = it.s;
    const isB = p => p <= 0 || p >= len || S[p - 1] === ' ' || S[p] === ' ';
    const snap = i => { i = Math.max(0, Math.min(len, i)); for (let d = 0; d <= 14; d++) { if (isB(i - d)) return i - d; if (isB(i + d)) return i + d; } return i; };
    const idx = x => snap(Math.round((x - it.x) / Math.max(w, 0.01) * len));
    const piece = (a, b, link) => { if (b <= a) return; linked.push({ ...it, s: S.slice(a, b), x: it.x + w * a / len, x1: it.x + w * b / len, link }); };
    let cur = 0;
    for (const l of cand) {
      const a = Math.max(cur, idx(l.x0)), b = Math.max(a, idx(l.x1));
      if (b <= a) continue;
      piece(cur, a, null); piece(a, b, l.page ? { page: l.page } : { url: l.url }); cur = b;
    }
    piece(cur, len, null);
  }
  items.length = 0; items.push(...linked);
  const fonts = [...fontCache.values()].filter(f => f.chars > 0).map(f => ({ name: f.nm, embedded: !f.miss, chars: f.chars, weird: f.weird, digitMix: f.digitMix }));
  // yerel cozunurluk (piksel/pt): tarama sayfasi kaynak cozunurlukten buyuk cizilmez (buyutmek bilgi eklemez, dosyayi sisirir)
  let dens = 0; for (const r of imgs) if (r.px && r.x1 - r.x0 > 0.6 * W) dens = Math.max(dens, r.px / (r.x1 - r.x0));
  return { n, W, H, dens, items, imgs, paths, dmgBoxes, fonts, chars: rawChars, weird: rawChars >= 30 ? weirdChars / rawChars : 0, damaged, fffdFixed, glyphTot, glyphBad, ocr: invGlyphs >= 30 && invGlyphs >= 0.8 * (invGlyphs + visGlyphs) };
}

// ---------------------------------------------------------------- resim / cizim bolgeleri
function buildRegions(pg) {
  const { W, H } = pg, area = W * H;
  const textChars = pg.items.reduce((a, i) => a + i.s.length, 0);
  const big = r => (r.x1 - r.x0) * (r.y1 - r.y0) >= 0.7 * area || ((r.x1 - r.x0) >= 0.93 * W && (r.y1 - r.y0) >= 0.93 * H);
  const cand = [];
  for (const r of pg.imgs) {
    const w = r.x1 - r.x0, h = r.y1 - r.y0;
    if (w < 8 || h < 8 || w * h < 400) continue;
    cand.push({ ...r, kind: 'img', big: big(r) });
  }
  // yollar: yakin olanlari kume yap
  const P = pg.paths.filter(r => !big(r) && r.x1 > r.x0 - 0.01 && r.y1 > r.y0 - 0.01 && r.x1 - r.x0 < 0.97 * W + 1);
  const G = 3; const comp = [];
  for (const r of P) {
    let merged = { ...r, n: 1 };
    for (let k = comp.length - 1; k >= 0; k--) {
      const c = comp[k];
      if (merged.x0 <= c.x1 + G && merged.x1 >= c.x0 - G && merged.y0 <= c.y1 + G && merged.y1 >= c.y0 - G) {
        merged = { x0: Math.min(c.x0, merged.x0), y0: Math.min(c.y0, merged.y0), x1: Math.max(c.x1, merged.x1), y1: Math.max(c.y1, merged.y1), n: c.n + merged.n };
        comp.splice(k, 1);
      }
    }
    comp.push(merged);
  }
  // birlesme zinciri kacmasin diye bir tur daha
  let changed = true;
  while (changed) {
    changed = false;
    for (let a = 0; a < comp.length && !changed; a++) for (let b = a + 1; b < comp.length; b++) {
      const c = comp[a], d = comp[b];
      if (d.x0 <= c.x1 + G && d.x1 >= c.x0 - G && d.y0 <= c.y1 + G && d.y1 >= c.y0 - G) {
        comp[a] = { x0: Math.min(c.x0, d.x0), y0: Math.min(c.y0, d.y0), x1: Math.max(c.x1, d.x1), y1: Math.max(c.y1, d.y1), n: c.n + d.n }; comp.splice(b, 1); changed = true; break;
      }
    }
  }
  for (const c of comp) {
    const w = c.x1 - c.x0, h = c.y1 - c.y0;
    if (w < 30 || h < 18) continue;                 // tek cizgi, alti cizili metin vb.
    if (c.n < 3 && w * h < 2500) continue;          // kucuk sus (kutucuk, madde isareti)
    cand.push({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, kind: 'vec', big: false });
  }
  // ortusen adaylari birlestir (resim ustune cizilen cerceve vb.)
  const reg = [];
  for (const c of cand.filter(c => !c.big)) {
    let m = { ...c };
    for (let k = reg.length - 1; k >= 0; k--) {
      const d = reg[k];
      if (m.x0 < d.x1 && m.x1 > d.x0 && m.y0 < d.y1 && m.y1 > d.y0) {
        m = { x0: Math.min(m.x0, d.x0), y0: Math.min(m.y0, d.y0), x1: Math.max(m.x1, d.x1), y1: Math.max(m.y1, d.y1), kind: (m.kind === 'img' || d.kind === 'img') ? 'img' : 'vec', big: false };
        reg.splice(k, 1);
      }
    }
    reg.push(m);
  }
  // birbirine cok yakin parcalar (kutu + yanindaki elips/ok vb.) tek sema olmali: aralarinda govde metni yoksa birlestir (kirpilmis/parcalanmis sema olmasin)
  for (let ch = true, guard = 0; ch && guard < 20; guard++) {
    ch = false; guard++;
    outer: for (let a = 0; a < reg.length; a++) for (let b = a + 1; b < reg.length; b++) {
      const c = reg[a], d = reg[b];
      const gx = Math.max(0, Math.max(c.x0, d.x0) - Math.min(c.x1, d.x1)), gy = Math.max(0, Math.max(c.y0, d.y0) - Math.min(c.y1, d.y1));
      if (Math.hypot(gx, gy) > 24 || (c.kind !== 'vec' && d.kind !== 'vec' && gx + gy > 0)) continue;
      const U = { x0: Math.min(c.x0, d.x0), y0: Math.min(c.y0, d.y0), x1: Math.max(c.x1, d.x1), y1: Math.max(c.y1, d.y1) };
      const stray = pg.items.some(i => { const cx = (i.x + i.x1) / 2, cy = (i.top + i.bottom) / 2; if (cx < U.x0 || cx > U.x1 || cy < U.y0 || cy > U.y1) return false; const inC = cx >= c.x0 - 1 && cx <= c.x1 + 1 && cy >= c.y0 - 1 && cy <= c.y1 + 1, inD = cx >= d.x0 - 1 && cx <= d.x1 + 1 && cy >= d.y0 - 1 && cy <= d.y1 + 1; return !inC && !inD; });
      if (stray) continue;
      reg.splice(b, 1); reg[a] = { ...U, kind: (c.kind === 'img' || d.kind === 'img') ? 'img' : 'vec', big: false }; ch = true; break outer;
    }
  }
  const fullImg = cand.find(c => c.big && c.kind === 'img');
  // yutulan metin: bolge icinde kalan metin figurun parcasi sayilir; cok metin varsa bolge degil metin kutusudur
  const bad = pg.glyphBad || 0, badRatio = pg.glyphTot ? bad / pg.glyphTot : 0, wc = Math.round((pg.weird || 0) * textChars);
  const lossyOther = (bad >= 3 && badRatio >= 0.005) || badRatio >= 0.1 || (wc >= 3 && pg.weird >= 0.005) || pg.weird >= 0.1;
  // yalniz cozulemeyen U+FFFD varsa: tum sayfa yerine yalniz bozuk SATIRLAR resim olur (metin korunur)
  let lineRegs = null;
  if (!lossyOther && (pg.damaged || 0) > 0 && reg.length <= 40) {
    const boxes = (pg.dmgBoxes || []).filter(b => !b.rot);
    const lines = [];
    for (const b of boxes) {
      const cy = (b.top + b.bottom) / 2;
      let ln = lines.find(l => Math.abs(l.cy - cy) < 0.6 * b.fs);
      if (!ln) { ln = { cy, top: b.top, bottom: b.bottom, bx0: b.x, bx1: b.x1 }; lines.push(ln); }
      ln.top = Math.min(ln.top, b.top); ln.bottom = Math.max(ln.bottom, b.bottom); ln.bx0 = Math.min(ln.bx0, b.x); ln.bx1 = Math.max(ln.bx1, b.x1);
    }
    const allLines = new Set(pg.items.filter(i => !i.rot).map(i => Math.round(((i.top + i.bottom) / 2) / 6))).size || 1;
    if (boxes.length === (pg.dmgBoxes || []).length && lines.length <= Math.max(3, 0.35 * allLines)) {
      lineRegs = lines.map(l => ({ x0: 0, x1: W, y0: l.top - 1, y1: l.bottom + 1, kind: 'img', big: false, line: true, bx0: l.bx0, bx1: l.bx1 }));
    }
  }
  const lossy = lossyOther || ((pg.damaged || 0) > 0 && !lineRegs);
  if (lossy) pg.lossy = true;
  if (lineRegs) pg.lineImg = lineRegs.length;
  if (lossy || reg.length > 40) return { regions: [{ x0: 0, y0: 0, x1: W, y1: H, kind: 'scan', dens: pg.dens, inside: new Set(pg.items) }], scan: true };
  const kept = [];
  // zaten bir resim/cizim bolgesinin (tablo, sema) icinde kalan bozuk satirlar ayrica satir resmi olmaz: ayni icerigin dilim dilim tekrari olusur
  if (lineRegs) lineRegs = lineRegs.filter(l => !reg.some(r => r.kind !== 'scan' && (Math.min(l.y1, r.y1) - Math.max(l.y0, r.y0)) >= 0.8 * (l.y1 - l.y0) && l.bx0 >= r.x0 - 2 && l.bx1 <= r.x1 + 2));
  if (lineRegs) reg.push(...lineRegs);
  for (const r of reg) {
    const inside = pg.items.filter(i => { const cx = (i.x + i.x1) / 2, cy = (i.top + i.bottom) / 2; return cx >= r.x0 - 1 && cx <= r.x1 + 1 && cy >= r.y0 - 1 && cy <= r.y1 + 1; });
    const ch = inside.reduce((a, i) => a + i.s.length, 0);
    if (r.kind === 'vec' && (ch > 420 || (textChars > 0 && ch > 0.6 * textChars && ch > 150))) continue;
    r.inside = new Set(inside);
    // kirpilma suphesi: metin ogesi bolgenin siniriyla kismen ortusuyorsa (yarisi icinde yarisi disinda) bolge sinirinin metni kesmis olma ihtimali var
    if (r.kind !== 'scan' && !r.line && pg.items.some(i => { if ((i.s.match(/\p{L}/gu) || []).length < 4) return false; const ox = Math.min(i.x1, r.x1) - Math.max(i.x, r.x0), oy = Math.min(i.bottom, r.y1) - Math.max(i.top, r.y0); if (ox <= 0 || oy <= 0) return false; const f = ox * oy / (((i.x1 - i.x) * (i.bottom - i.top)) || 1); return f > 0.2 && f < 0.8; })) pg.cropSusp = (pg.cropSusp || 0) + 1;
    if (r.kind === 'vec') pg.vecRegions = (pg.vecRegions || 0) + 1;
    kept.push(r);
  }
  // sayfa neredeyse metinsiz ve buyuk bir resim/cizim kapliyorsa (tarama): tum sayfa tek gorsel
  const keptArea = kept.reduce((a, r) => a + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
  if (textChars < 25 && (fullImg || keptArea > 0.45 * area)) {
    return { regions: [{ x0: 0, y0: 0, x1: W, y1: H, kind: 'scan', dens: pg.dens, inside: new Set(pg.items) }], scan: true };
  }
  kept.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  return { regions: kept, scan: false };
}

// ---------------------------------------------------------------- okuma sirasi (sutunlar) ve satirlar
function findGutter(items, W) {
  const T = items.filter(i => i.kind === 't' && !i.rot && i.s.trim());
  if (T.length < 12) return null;
  const minX = Math.min(...T.map(i => i.x)), maxX = Math.max(...T.map(i => i.x1));
  if (maxX - minX < 0.5 * W) return null;
  const nb = Math.ceil(maxX - minX) + 1, cover = new Int32Array(nb);
  for (const i of T) { const a = Math.max(0, Math.floor(i.x - minX)), b = Math.min(nb - 1, Math.ceil(i.x1 - minX)); for (let k = a; k <= b; k++) cover[k]++; }
  const fs = median(T.map(i => i.fs)), thr = Math.max(1, Math.floor(0.04 * T.length)), minRun = Math.max(8, fs * 1.0);
  let best = null;
  for (let k = 0; k < nb;) {
    if (cover[k] > thr) { k++; continue; }
    let e = k; while (e + 1 < nb && cover[e + 1] <= thr) e++;
    const g0 = minX + k, g1 = minX + e, mid = (g0 + g1) / 2;
    if (e - k >= minRun && mid > minX + 0.25 * (maxX - minX) && mid < minX + 0.75 * (maxX - minX)) { if (!best || e - k > best.w) best = { g0, g1, w: e - k }; }
    k = e + 1;
  }
  if (!best) return null;
  const L = T.filter(i => i.x1 <= best.g0 + 1), R = T.filter(i => i.x >= best.g1 - 1);
  const span = T.length - L.length - R.length;
  if (L.length < 6 || R.length < 6 || span > 0.2 * T.length) return null;
  const ly = [Math.min(...L.map(i => i.top)), Math.max(...L.map(i => i.bottom))], ry = [Math.min(...R.map(i => i.top)), Math.max(...R.map(i => i.bottom))];
  const ov = Math.min(ly[1], ry[1]) - Math.max(ly[0], ry[0]);
  if (ov < 0.4 * Math.min(ly[1] - ly[0], ry[1] - ry[0])) return null;
  return best;
}

// Sutun bosluğu ogelerden bulunur; karar GORSEL SATIR duzeyinde verilir: bosluk bandina dokunan satir tam genislik, dokunmayan sutunludur.
function orderGroups(items, W) {
  const g = findGutter(items, W);
  if (!g) return [items];
  const cx = (g.g0 + g.g1) / 2;
  const rows = [];
  for (const it of [...items].sort((a, b) => a.base - b.base || a.x - b.x)) {
    let R = null;
    if (it.kind === 't' && !it.rot) for (let k = rows.length - 1; k >= Math.max(0, rows.length - 3); k--) { if (rows[k].t && sameLine(rows[k], it)) { R = rows[k]; break; } }
    if (!R) { R = { items: [], top: it.top, bottom: it.bottom, t: it.kind === 't' && !it.rot }; rows.push(R); }
    R.items.push(it); R.top = Math.min(R.top, it.top); R.bottom = Math.max(R.bottom, it.bottom);
  }
  const touches = R => R.items.some(i => i.x1 > g.g0 + 1 && i.x < g.g1 - 1 && (i.x < cx - 1 && i.x1 > cx + 1 || i.kind !== 't'));   // sutun boslugunun ortasini asan ya da gorsel olan satir tam genislik; boslugun kenarina hafifce tasan sutun satiri degil
  const spanning = rows.filter(touches).sort((a, b) => a.top - b.top);
  const colRows = rows.filter(r => !touches(r));
  const groups = []; const taken = new Set();
  const flush = limit => {
    const part = colRows.filter(r => !taken.has(r) && (r.top + r.bottom) / 2 < limit);
    part.forEach(r => taken.add(r));
    const L = part.flatMap(r => r.items.filter(i => (i.x + i.x1) / 2 < cx)), R = part.flatMap(r => r.items.filter(i => (i.x + i.x1) / 2 >= cx));
    if (L.length) groups.push(L); if (R.length) groups.push(R);
  };
  let spanGroup = null;
  for (const sp of spanning) {
    const before = groups.length; flush(sp.top);
    if (groups.length === before && spanGroup) spanGroup.push(...sp.items); // arada sutun metni yok: ayni blok
    else { spanGroup = [...sp.items]; groups.push(spanGroup); }
  }
  flush(Infinity);
  return groups;
}

function sameLine(L, it) {
  const ov = Math.min(L.bottom, it.bottom) - Math.max(L.top, it.top);
  return ov >= 0.5 * Math.min(L.bottom - L.top, it.bottom - it.top);
}

function buildLines(items, gapThr = 0.14, explicit = false) {
  // yalniz bosluk iceren ogeler (dev bir drop cap'in yanindaki bos kutu gibi) satir geometrisini bozmasin; bosluk zaten aradaki mesafeden bulunur
  const arr = items.filter(i => !i.rot && (i.kind !== 't' || i.s.trim())).sort((a, b) => a.base - b.base || a.x - b.x);
  const lines = [];
  for (const it of arr) {
    if (it.kind !== 't') { lines.push({ kind: it.kind, fig: it.fig, satir: it.satir, items: [it], top: it.top, bottom: it.bottom, base: it.bottom, fs: 0 }); continue; }
    let L = null;
    for (let k = lines.length - 1; k >= Math.max(0, lines.length - 3); k--) { if (lines[k].kind === 't' && sameLine(lines[k], it)) { L = lines[k]; break; } }
    if (!L) { L = { kind: 't', items: [], top: it.top, bottom: it.bottom, base: it.base, fs: it.fs }; lines.push(L); }
    L.items.push(it); L.top = Math.min(L.top, it.top); L.bottom = Math.max(L.bottom, it.bottom);
    if (it.fs >= L.fs) { L.fs = it.fs; L.base = it.base; }
  }
  const out = [];
  for (const L of lines) {
    if (L.kind !== 't') { out.push(L); continue; }
    { // baskin yazi boyutu: en cok karakter hangi boyuttaysa satir odur (tek buyuk bas harf satirin boyutunu belirlemesin)
      const by = new Map(); for (const it of L.items) { const k = Math.round(it.fs * 2) / 2; by.set(k, (by.get(k) || 0) + it.s.trim().length); }
      let bk = null, bn = -1; for (const [k, v] of by) if (v > bn || (v === bn && k > bk)) { bn = v; bk = k; }
      const main = L.items.filter(it => Math.round(it.fs * 2) / 2 === bk); L.fs = bk; L.base = main.map(i => i.base).sort((a, b) => a - b)[main.length >> 1];
    }
    L.items.sort((a, b) => Math.abs(a.x - b.x) < 0.6 ? a.ord - b.ord : a.x - b.x);   // ayni konumdaki ogelerde akis sirasi (taban harf + isaret)
    const runs = [], fz = []; let prev = null, text = '', fnVar = false;
    const lineFs = L.fs;
    for (const it of L.items) {
      const small = it.fs <= lineFs * 0.88, sup = small && it.base < L.base - lineFs * 0.12, sub = small && it.base > L.base + lineFs * 0.12;
      let s = it.s;
      if (prev) {
        const gap = it.x - prev.x1;
        const need = (gap > gapThr * Math.min(it.fs, prev.fs) || (explicit && it.spaceBefore && gap >= SP_MIN * Math.min(it.fs, prev.fs))) && !/\s$/.test(text) && !/^\s/.test(s) && !it.sup0 && !/^[\u0300-\u036F]/.test(s);
        if (need && !(sup && gap < lineFs * 0.5) && !(prev._sup && gap < lineFs * 0.5)) s = ' ' + s;
      }
      const r = { t: s, b: it.b, i: it.i, sup, sub, link: it.link }; if (it.fn) fnVar = true; fz.push([s, it.fn]);
      const last = runs[runs.length - 1];
      if (last && last.b === r.b && last.i === r.i && last.sup === r.sup && last.sub === r.sub && JSON.stringify(last.link) === JSON.stringify(r.link)) last.t += r.t; else runs.push(r);
      text += s; prev = it; prev._sup = sup;
    }
    // ayri ogede gelen birlestirici isaretleri onceki harfe tasi, sonra NFC (o + ¨ -> ö)
    for (let k = 1; k < runs.length; k++) { const m = runs[k].t.match(/^[\u0300-\u036F]+/); if (m) { runs[k - 1].t += m[0]; runs[k].t = runs[k].t.slice(m[0].length); } }
    L.nfd = runs.reduce((a, r) => a + (r.t.match(/[\u0300-\u036F]/g) || []).length, 0);   // ayrisik (NFD) harf sayaci: LibreOffice gibi uretecler
    for (const r of runs) r.t = r.t.normalize('NFC');
    // nokta cizgileri (icindekiler): uzun nokta dizisini sade bir ayiraca cevir
    for (const r of runs) r.t = r.t.replace(/(?:\s*\.){4,}\s*/g, ' … ');
    L.dropcap = L.items.some(i => i.dropcap); L.capTextX = (L.items.find(i => i.dropcap) || {}).capTextX; L.runs = runs; L.text = runs.map(r => r.t).join(''); L.x0 = Math.min(...L.items.map(i => i.x)); L.x1 = Math.max(...L.items.map(i => i.x1));
    if (fnVar) L.fw = harfTipleri(fz); if (L.text.trim()) out.push(L);
  }
  return out;
}

// ---------------------------------------------------------------- yan yana duran metin: tablo / iki resim altyazisi
// Sayfa genelinde sutun yoksa bile birkac ardisik satirda ayni yerde genis bosluk olabilir. Kisa hucreler -> gercek tablo; cumle ortasinda alt satira gecen iki metin -> once sol, sonra sag okunur.
// Harflere dokunulmaz, yalniz sira/yapi degisir. Emin olunmayan duzen oldugu gibi (satir satir) kalir.
function yanYana(lines, gapThr, explicit) {
  const kel = t => (t.match(/[\p{L}\p{N}]+/gu) || []).length, metin = its => { const l = buildLines(its.map(i => ({ ...i })), gapThr, explicit).filter(x => x.kind === 't'); return l; };
  const seg = l => { if (l.kind !== 't' || !l.items || l.dropcap) return []; const out = []; let e = -1e9;
    for (const it of [...l.items].filter(i => i.s.trim()).sort((a, b) => a.x - b.x)) { if (!out.length || it.x - e > 1.5 * l.fs) out.push({ x: it.x, x1: it.x1, items: [it] }); else { const o = out[out.length - 1]; o.items.push(it); o.x1 = Math.max(o.x1, it.x1); } e = Math.max(e, it.x1); }
    return out; };
  const S = lines.map(seg), out = [];
  for (let i = 0; i < lines.length;) {
    if (S[i].length < 2) { out.push(lines[i++]); continue; }
    let j = i + 1; while (j < lines.length && S[j].length >= 2 && Math.abs(lines[j].fs - lines[i].fs) < 1.6 && lines[j].base - lines[j - 1].base < 2.6 * lines[i].fs && lines[j].base > lines[j - 1].base) j++;
    const L = lines.slice(i, j), G = S.slice(i, j), fs = lines[i].fs; let done = false;
    // butun satirlarda bos kalan dikey seritler
    const iv = G.flat().map(g => [g.x, g.x1]).sort((a, b) => a[0] - b[0]), gut = []; let e = iv[0][1];
    for (const [a, b] of iv) { if (a - e >= 0.9 * fs) gut.push([e, a]); e = Math.max(e, b); }
    const cell = (g, k) => { const lo = k ? gut[k - 1][1] - 0.5 : -1e9, hi = k < gut.length ? gut[k][0] + 0.5 : 1e9; return g.filter(q => q.x >= lo && q.x1 <= hi).flatMap(q => q.items); };
    if (gut.length && L.length >= 2) {
      const R = G.map(g => Array.from({ length: gut.length + 1 }, (_, k) => cell(g, k))), T = R.map(r => r.map(c => c.length ? metin(c).map(x => x.text).join(' ').trim() : ''));
      const all = T.flat().filter(Boolean), avg = all.reduce((a, t) => a + kel(t), 0) / all.length;
      if (gut.length === 1 && avg >= 2.5) {   // iki metin yan yana: kanit = satir cumle/kelime ortasinda bitip ALT satirda (yandakinde degil) devam ediyor
        const dev = k => { let n = 0; for (let r = 1; r < T.length; r++) if (T[r - 1][k] && T[r][k] && !TERMINAL.test(T[r - 1][k]) && LOWER_START.test(T[r][k])) n++; return n; };
        const tire = T.slice(0, -1).some((t, r) => /\p{L}[-\u00AD]$/u.test(t[0]) && T[r + 1][0]);
        const need = Math.max(1, Math.ceil((T.length - 1) * 0.5));
        if ((dev(0) >= need && dev(1) >= need) || (tire && (dev(1) >= 1 || dev(0) >= 1))) {
          let q = j; const mid = (gut[0][0] + gut[0][1]) / 2;   // kisa kalan metnin yaninda tek basina suren satirlar
          const yan = l => l.x0 >= gut[0][1] - 0.5 * fs ? 1 : l.x1 <= gut[0][0] + 0.5 * fs ? 0 : -1; let side = -2;
          while (q < lines.length && lines[q].kind === 't' && S[q].length === 1 && Math.abs(lines[q].fs - fs) < 1 && lines[q].base - lines[q - 1].base < 1.7 * fs && yan(lines[q]) >= 0 && (side === -2 || yan(lines[q]) === side)) { side = yan(lines[q]); q++; }
          const its = lines.slice(i, q).flatMap(l => l.items), sol = metin(its.filter(t => (t.x + t.x1) / 2 < mid)), sag = metin(its.filter(t => (t.x + t.x1) / 2 >= mid));
          sol.forEach(l => { l.alt = 1; }); sag.forEach(l => { l.alt = 2; }); out.push(...sol, ...sag); i = q; done = true;
        }
      }
      if (!done && L.length >= 3 && avg <= 4 && Math.max(...all.map(kel)) <= 9 && T.every(r => r.filter(Boolean).length >= 2) && !all.some(t => /…/.test(t))) {
        const col = k => T.map(r => r[k]).filter(Boolean), son = col(gut.length), ilk = col(0);
        const sayfaNo = son.filter(t => /^(\d{1,4}|[ivxlc]{1,6})$/i.test(t)).length >= 0.6 * son.length && !(T.length >= 3 && !/\d/.test(T[0][gut.length]) && T[0].every(Boolean));   // icindekiler sayfasi (baslik ... sayfa no) tablo degildir
        const madde = ilk.every(t => t.length <= 3 && !/\p{L}{2}/u.test(t)) && gut.length === 1;   // "1.   metin", "•   metin"
        const dolu = T.filter(r => r.every(Boolean)).length >= 0.6 * T.length;
        if (!sayfaNo && !madde && dolu) { const rows = R.map(r => r.map(c => c.length ? metin(c).flatMap((x, n) => n ? [{ t: ' ' }, ...x.runs] : x.runs) : []));
          out.push({ kind: 'tb', rows, text: T.map(r => r.filter(Boolean).join(' ')).join(' '), items: L.flatMap(l => l.items), top: L[0].top, bottom: L[L.length - 1].bottom, base: L[L.length - 1].base, fs: 0 }); i = j; done = true; }
      }
    }
    if (!done) { out.push(...lines.slice(i, j)); i = j; }
  }
  return out;
}

// Satir basi buyuk harfi (drop cap) bulup ilk satirin basina yazi olarak ekler; boylece satir/paragraf bozulmaz.
function liftDropCaps(els) {
  const T = els.filter(e => e.kind === 't' && !e.rot && e.s.trim());
  if (T.length < 8) return 0;
  const sz = new Map(); for (const e of T) { const k = Math.round(e.fs * 2) / 2; sz.set(k, (sz.get(k) || 0) + e.s.length); }
  let body = 10, bn = -1; for (const [k, v] of sz) if (v > bn) { bn = v; body = k; }
  let n = 0;
  for (const cap of T.filter(e => e.s.trim().length <= 2 && e.fs >= 1.7 * body && /^\p{L}/u.test(e.s.trim()))) {
    const cand = T.filter(t => t !== cap && t.fs <= body * 1.25 && t.fs >= body * 0.7 && t.x >= cap.x1 - 4 && t.x - cap.x1 < cap.fs * 1.5 && t.top >= cap.top - body * 1.2 && t.top <= cap.bottom - body * 0.3);
    if (!cand.length) continue;
    const first = cand.reduce((a, b) => (a.top <= b.top ? a : b));
    first.capTextX = first.x; first.s = cap.s.trim() + first.s; first.x = Math.min(first.x, cap.x); first.ord = Math.min(first.ord, cap.ord); first.dropcap = true;
    const i = els.indexOf(cap); if (i >= 0) els.splice(i, 1); n++;
  }
  return n;
}

export const _debug = { get siraEsle() { return siraEsle; }, get lev() { return lev; }, get dipnotKalan() { return dipnotKalan; }, get duzeltmeDenetle() { return duzeltmeDenetle; }, get duzeltmeKaynak() { return duzeltmeKaynak; }, get kalanHarf() { return kalanHarf; }, get vocabOf() { return vocabOf; }, get buyukBaslikBirlestir() { return buyukBaslikBirlestir; }, get parcaBirlestir() { return parcaBirlestir; }, get yapisikAyir() { return yapisikAyir; }, get buyukFi() { return buyukFi; }, get romaDizi() { return romaDizi; }, get diziBitir() { return diziBitir; }, get dipnotBasNo() { return dipnotBasNo; }, get dipnotBolge() { return dipnotBolge; }, get romaEsszet() { return romaEsszet; }, get noktaLeke() { return noktaLeke; }, get dipnotNo() { return dipnotNo; }, get italikYaz() { return italikYaz; }, get harfTipleri() { return harfTipleri; }, get egimAcisi() { return egimAcisi; }, get egimKarari() { return egimKarari; }, get yabanciSatirBirlestir() { return yabanciSatirBirlestir; }, get yunancaYaz() { return yunancaYaz; }, get yunancaDiziler() { return yunancaDiziler; }, get yunancaGec() { return yunancaGec; }, get satirYaziya() { return satirYaziya; }, get siirEsitle() { return siirEsitle; }, get siraDuzelt() { return siraDuzelt; }, get kalanKalip() { return kalanKalip; }, get karisanHarf() { return karisanHarf; }, get imageVerify() { return imageVerify; }, get makeFffdResolver() { return makeFffdResolver; }, get repairOff() { return repairOff; }, get repairBlocks() { return repairBlocks; },  get aiApply() { return aiApply; }, get aiValid() { return aiValid; }, get fixMidCaps() { return fixMidCaps; }, get extractPage() { return extractPage; }, get buildRegions() { return buildRegions; }, get dictFix() { return dictFix; }, get dictMerge() { return dictMerge; }, get morphKnown() { return morphKnown; }, get fixDigitInWord() { return fixDigitInWord; }, get fixConfusableClass() { return fixConfusableClass; } };


// OCR'li kitapta kapak/baslik gibi sureli harflerle yazilmis sayfalarin metin katmani anlamsiz cikar ("HIZ't"l E YAVAŞ"). Bu sayfalari tespit eder.
const JUNK_TOKEN = /[<>\\|~^_{}\[\]*•●■□�]|\p{L}["'][\p{L}]*["']|\p{L}[-–]\d|\d[-–]\p{L}/u;
function findJunkPages(pages) {
  const T = new Map();
  for (const pg of pages) if (pg.ocr) for (const l of pg.lines) if (l.kind === 't') for (const m of l.text.matchAll(/\p{L}+/gu)) { const w = trLower(m[0]); T.set(w, (T.get(w) || 0) + 1); }
  const out = [];
  for (const pg of pages) {
    if (!pg.ocr) continue;
    const text = pg.lines.filter(l => l.kind === 't').map(l => l.text).join(' ');
    const raw = text.split(/\s+/).filter(Boolean);
    const words = [...text.matchAll(/\p{L}{3,}/gu)].map(m => trLower(m[0]));
    if (!raw.length) continue;
    const unk = words.length ? words.filter(w => (T.get(w) || 0) < 3).length / words.length : 1;
    const junk = raw.filter(t => JUNK_TOKEN.test(t)).length;
    if ((words.length <= 40 && (unk >= 0.5 || junk >= 2)) || (junk >= 4 && junk / raw.length >= 0.15)) out.push(pg.n);
  }
  return out;
}

// ---------------------------------------------------------------- belge duzeyi cozumleme
// Dipnot bolgesi: sayfanin ALTINDAKI kesintisiz kucuk yazi (<= govdenin %90'i), ustunde govde satiri var ve numara/yildiz ya da "../." (onceki sayfadan devam) ile basliyor; ya da onceki sayfanin dipnotu bitmemis.
// Kucuk yazili alinti da sayfa altinda olabilir: isaret yoksa dipnot sayilmaz. Satirlara dn = 'yeni' / 'devam' yazilir; metin degismez.
const DN_BAS = /^\s*(\d{1,3})(?:\s+\p{L}|\s*[(\["“'‘«])|^\s*[*†‡§]\s*\S/u, DN_DEVAM_BAS = /^\s*(?:\.{1,2}\s*\/\s*\.(?:\s?\.)?|\/\s*\.{2})\s*/, DN_DEVAM_SON = /\s*\.\s?\/\s?\.{1,2}\s*$/;
// Numarasi bozuk okunmus dipnot: "BO (:", "1 0 1 (Ya", "ı 02 (:", ".36 [:". Ayrac sart; ya rakam ya da iki buyuk harf (B/O) icermeli
const DN_BOZUK = /^\s*(?=[^(\[]*\d|[BO]{2}\s|a ?[lıI] ?[(\[])((?:[\dlıIBOoSsa.]{1,3}\s?){1,3})\s*(?=[(\[])/u, dnBas = t => DN_BAS.exec(t) || (DN_BOZUK.test(t) ? [t] : null);
const dnNo = h => +h.replace(/[\s.]/g, '').replace(/[lıI]/g, '1').replace(/[Oo]/g, '0').replace(/[Ba]/g, '8').replace(/[Ss]/g, '5');
function dipnotBolge(pages, body) {
  let sonNo = 0, acik = 0, say = 0;   // acik: bitmemis dipnotun sayfasi
  const aralik = L => { const d = []; for (let i = 1; i < L.length; i++) { const x = L[i].base - L[i - 1].base; if (x > 0) d.push(x); } return d.length >= 3 ? median(d) : 0; };
  for (const pg of pages) {
    let L = pg.lines || []; if (L.length && L[L.length - 1].kind === 't' && /^\s*\d{1,4}\s*$/.test(L[L.length - 1].text)) L = L.slice(0, -1); let k = L.length; const kucukResim = l => l.kind !== 't' && l.kind !== 'tb' && l.bottom - l.top < 5 * body; while (k > 0 && (kucukResim(L[k - 1]) || (L[k - 1].kind === 't' && L[k - 1].fs <= body * 0.9)) && L[k - 1].group === L[L.length - 1].group) k--; while (k < L.length && L[k].kind !== 't') k++;   // okunamayan tek satir (Yunanca) resim olarak dipnotun icinde durabilir
    const bekle = acik === pg.n - 1 && acik > 0 && k < L.length && (DN_DEVAM_BAS.test(L[k].text) || LOWER_START.test(L[k].text)); let s = -1;
    if (!(k === 0 || k === L.length || L[k - 1].kind === 't' && L[k - 1].fs < body * 0.93)) { for (let i = k; i < L.length && s < 0; i++) if (L[i].kind === 't' && (dnBas(L[i].text) || DN_DEVAM_BAS.test(L[i].text))) s = i; if (bekle) s = k; }
    if (s < 0 && L.length >= 10) {   // OCR butun sayfayi ayni boyda kaydetmis: dipnotun satir araligi govdenin %80'inden dar ve numara siradaki numara
      const T = L.filter(l => l.kind === 't'), a = T.findIndex((l, i) => { const m = i > 2 && DN_BAS.exec(l.text), no = m && m[1] ? +m[1] : 0; if (!(sonNo > 0 && no > sonNo && no <= sonNo + 3)) return false; const alt = aralik(T.slice(i)); return alt > 0 && alt <= 0.8 * aralik(T.slice(0, i)) && l.base - T[i - 1].base > 1.2 * alt; });
      if (a >= 0) s = L.indexOf(T[a]); }
    if (s < 0 || L[s].top < pg.H * 0.3) continue;
    { const N = L.slice(s).filter(l => l.kind === 't').map(l => DN_BAS.exec(l.text)).filter(m => m && m[1]).map(m => +m[1]); if (N.length >= 3 && N.filter((n, i) => i && n === N[i - 1] + 1).length < (N.length - 1) / 2) continue; }   // "2 Hafifçe zor / 4 Kısmen zor": olcek ya da liste
    const X = L.slice(s).filter(l => l.kind === 't').map(l => l.x0).sort((a, b) => a - b), orta = X[X.length >> 1];
    for (let i = s; i < L.length; i++) { const l = L[i]; if (l.kind !== 't') { l.dn = 'resim'; continue; } const m = dnBas(l.text), no = m && m[1] ? +m[1] : 0;
      const yeni = m && (!no || !sonNo || (no > sonNo && no <= sonNo + 3) || no === 1 || (i === s && !bekle) || l.x0 < orta - 0.5 * l.fs); l.dn = yeni ? 'yeni' : 'devam'; if (yeni) { say++; if (no) sonNo = no; } }
    const son = L[L.length - 1].text || ''; acik = DN_DEVAM_SON.test(son) || !TERMINAL.test(son) ? pg.n : 0;
  }
  return say;
}
function analyze(pages, ctx) {
  const N = pages.length;
  // govde yazi boyutu ve satir araligi (ust/alt bilgi kararlari icin once hesaplanir)
  const sizeChars = new Map(); const pitches = [];
  for (const pg of pages) {
    for (const l of pg.lines) if (l.kind === 't') { const k = Math.round(l.fs * 2) / 2; sizeChars.set(k, (sizeChars.get(k) || 0) + l.text.length); }
    for (let k = 1; k < pg.lines.length; k++) { const a = pg.lines[k - 1], b = pg.lines[k]; if (a.kind === 't' && b.kind === 't' && Math.abs(a.fs - b.fs) < 0.6) { const d = b.base - a.base; if (d > 0 && d < a.fs * 2.2) pitches.push(d / a.fs); } }
  }
  let body = 10, bn = -1; for (const [k, v] of sizeChars) if (v > bn) { bn = v; body = k; }
  const pitch = (median(pitches) || 1.25) * body;
  // ust/alt bilgi: kenar bolgede, govdeden ayrisan (farkli boyut ya da bosluklu) ve tekrar eden satirlar; yalniz sayi olan satirlar
  const key = l => { const t = l.text.replace(/[^\p{L}\d]+/gu, ''); return (ctx.ocr || t.length >= 8) ? t.replace(/[ıİiI]/g, 'i').toLowerCase().replace(/\d+/g, '#') : l.text.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase(); };   // OCR'li belgede harf araligi/bosluk/ı-i farklari ayni ust bilgiyi ayirmaz
  const band = ctx.ocr ? 0.14 : 0.09, margin = (l, pg) => l.kind === 't' && (l.bottom < band * pg.H || l.top > (1 - band) * pg.H);
  // bozuk okunmus ust/alt bilgi ("Gl ri ş" / "Giriş"): anahtarlar kucuk edit mesafesiyle ayni kume sayilir
  const reps = [], canonMemo = new Map();
  const canon = k0 => { if (!k0 || /#/.test(k0)) return k0; const k = k0.replace(/\s+/g, '').replace(/ri/g, 'n').replace(/rn/g, 'm'); if (k.length < 4) return k0;   // "Ayrıntılarıyla" / "Aynntılanyla": ayni ust bilginin iki okunusu
    if (canonMemo.has(k)) return canonMemo.get(k);
    const tol = k.length >= 12 ? 2 : 1; let r = reps.find(x => x === k || (Math.abs(x.length - k.length) <= tol && lev(x, k) <= tol)); if (!r) { r = k; reps.push(k); } canonMemo.set(k, r); return r; };
  const count = new Map();
  for (const pg of pages) { const seen = new Set(); for (const l of pg.lines) if (margin(l, pg)) { const k = canon(key(l)); if (k && !seen.has(k)) { seen.add(k); count.set(k, (count.get(k) || 0) + 1); } } }
  const minRep = N >= 6 ? 3 : 2;
  const isPageNo = l => l.boluNo || (/^[\s\-–—•·.()]*(\d{1,4}|[ivxlcdm]{1,7})[\s\-–—•·.()]*$/i.test(l.text) && l.text.trim().length <= 12);
  // OCR'li belgede bolunmus sayfa numarasi ("1 0 1", "1 43", "l 05"): yalniz birlesik sayi, diger sayfalarda kanitlanan (en az 8 sayfa) PDF sayfasi - basili sayfa farkina birebir uyuyorsa
  if (ctx.ocr || ctx.ocrMeta) { const fark = new Map(); for (const pg of pages) for (const l of pg.lines) { const m = margin(l, pg) && l.text.match(/^\s*(\d{1,4})\s*$/); if (m) fark.set(pg.n - +m[1], (fark.get(pg.n - +m[1]) || 0) + 1); }
    const en = [...fark].sort((a, b) => b[1] - a[1])[0]; if (en && en[1] >= 8) for (const pg of pages) for (const l of pg.lines) if (margin(l, pg) && /^\s*[\dlıI](?:[ .]{0,2}[\dlıI]){1,3}\s*$/.test(l.text) && +l.text.replace(/[\s.]/g, '').replace(/[lıI]/g, '1') === pg.n - en[0]) l.boluNo = true; }
  const isolated = (l, pg, idx) => {
    const top = l.bottom < 0.5 * pg.H; const nb = top ? pg.lines.slice(idx + 1).find(x => x.kind === 't' && x.group === l.group) : [...pg.lines.slice(0, idx)].reverse().find(x => x.kind === 't' && x.group === l.group);
    if (!nb) return true;
    const styled = l.runs && l.runs.length && (l.runs.every(r => !r.t.trim() || r.i) || l.runs.every(r => !r.t.trim() || r.b));
    return Math.abs(l.fs - body) > 0.6 || Math.abs(nb.base - l.base) >= (count.get(canon(key(l))) >= Math.max(5, 0.05 * N) ? 1.5 : 2.0) * pitch || styled;
  };
  // ust bilgi yuvasi: onaylanmis (>=minRep tekrar eden) ust bilgilerin yazi boyutu + dikey konumu. Ayni yuvadaki, 2+ kez gecen kisa ve izole satir da ust bilgidir (kisa bolum adi: "Giriş", bir sayfada "Gl ri ş" okunmus)
  const slotOf = (l, pg) => Math.round(l.fs * 2) / 2 + '|' + (l.top < 0.5 * pg.H ? 'T' : 'B') + Math.round((l.top < 0.5 * pg.H ? l.top : pg.H - l.bottom) / 3);
  const slots = new Set();
  for (const pg of pages) pg.lines.forEach((l, idx) => { if (margin(l, pg) && !isPageNo(l) && count.get(canon(key(l))) >= minRep && key(l).length > 0 && isolated(l, pg, idx)) slots.add(slotOf(l, pg)); });
  let dropped = 0;
  for (const pg of pages) {
    pg.lines = pg.lines.filter((l, idx) => {
      if (!margin(l, pg)) return true;
      if (isPageNo(l) || (count.get(canon(key(l))) >= minRep && key(l).length > 0 && isolated(l, pg, idx)) || (count.get(canon(key(l))) >= 2 && l.text.length <= 40 && slots.has(slotOf(l, pg)) && isolated(l, pg, idx))) { dropped++; return false; }
      return true;
    });
  }
  // baslik boyutlari
  const hsizes = [...new Set([...sizeChars.keys()].filter(k => k >= body * 1.18 && k >= body + 1.5))].sort((a, b) => b - a);
  const level = fs => { const i = hsizes.findIndex(k => Math.abs(k - Math.round(fs * 2) / 2) < 0.5); return i < 0 ? 0 : Math.min(i + 1, 3); };
  // belgede satir ici gecen tireli kelimeler (sosyo-ekonomik): satir sonunda bolunurse tire korunur
  const HY = new Set();
  for (const pg of pages) for (const l of pg.lines) if (l.kind === 't') for (const t of (l.text.match(/[\p{L}\d]+(?:-[\p{L}\d]+)+/gu) || [])) HY.add(t.toLowerCase());
  // paragraf kurma
  const blocks = []; let cur = null, curFn = null, anchored = new Set(), sonDn = null; dipnotBolge(pages, body);
  const flush = () => { cur = null; curFn = null; };
  const pushBlock = b => { blocks.push(b); return b; };
  const marginsOf = group => {
    const full = group.filter(l => l.kind === 't' && Math.abs(l.fs - body) < 0.8 && l.text.length > 25);
    return full.length ? { left: mode(full.map(l => l.x0), 2), right: median(full.map(l => l.x1).sort((a, b) => a - b).slice(Math.floor(full.length * 0.6))) } : null;
  };
  let lastMargins = null;
  for (const pg of pages) {
    pushBlock({ type: 'anchor', page: pg.n });
    const ms0 = marginsOf(pg.lines); let ms = ms0 || lastMargins || { left: 0, right: pg.W }; if (ms0) lastMargins = ms0;
    if (!ms0) { // govdeden kucuk/buyuk yaziyla dizilmis sayfa (yazar tanitimi, kunye): kenar bosluklari govdeden degil kendi uzun satirlarindan; yoksa butun sayfa "alinti" sanilir
      const uz = pg.lines.filter(l => l.kind === 't' && l.text.length > 40); if (uz.length >= 6) { const L = mode(uz.map(l => l.x0), 2); if (uz.filter(l => Math.abs(l.x0 - L) < 3).length >= 0.5 * uz.length) ms = { left: L, right: median(uz.map(l => l.x1).sort((a, b) => a - b).slice(Math.floor(uz.length * 0.6))) }; } }
    // sutunlu sayfalarda her sutunun kendi kenar boslugu olabilir
    const colMs = new Map(); for (const l of pg.lines) if (l.group != null && !colMs.has(l.group)) { const m = marginsOf(pg.lines.filter(x => x.group === l.group)); colMs.set(l.group, m || ms); }
    for (let li = 0; li < pg.lines.length; li++) {
      const l = pg.lines[li], m = colMs.get(l.group) || ms;
      if (l.kind === 'o') { flush(); for (const t of l.paras) pushBlock({ type: 'p', cls: '', runs: [{ t }], text: t, page: pg.n, nlines: 1 }); continue; }   // goruntuden okunan metin
      if (l.kind === 'tb') { flush(); pushBlock({ type: 'table', rows: l.rows, text: l.text, page: pg.n }); continue; }
      if (l.dn === 'resim') { pushBlock({ type: 'fig', fig: l.fig, page: pg.n, satir: l.satir ? { t: l.satir.t, bas: false, kisa: false } : null }); sonDn = null; continue; }
      if (l.kind !== 't') { flush(); pushBlock({ type: 'fig', fig: l.fig, page: pg.n, satir: l.satir && m ? { t: l.satir.t, bas: l.satir.x0 > m.left + 8, kisa: l.satir.x1 < m.right - 20 } : null }); continue; }
      const prev = li > 0 && pg.lines[li - 1].kind === 't' && pg.lines[li - 1].group === l.group ? pg.lines[li - 1] : null;
      if (l.dn) {   // dipnot: govde paragrafi (cur) acik kalir, sonraki sayfada kaldigi yerden surer
        if (l.dn === 'devam' && sonDn && pg.n - sonDn.sonSayfa <= 1) {
          if (sonDn.sonSayfa !== pg.n) { const r = sonDn.runs[sonDn.runs.length - 1]; if (DN_DEVAM_SON.test(sonDn.text)) { r.t = r.t.replace(DN_DEVAM_SON, ''); sonDn.text = sonDn.runs.map(q => q.t).join(''); } }
          const bas = DN_DEVAM_BAS.exec(l.text), l2 = bas ? { ...l, text: l.text.slice(bas[0].length), runs: l.runs.map(r => ({ ...r })) } : l; if (bas) { let k = bas[0].length; for (const r of l2.runs) { const q = Math.min(k, r.t.length); r.t = r.t.slice(q); k -= q; } }
          joinLine(sonDn, l2, HY); sonDn.sonSayfa = pg.n;
        } else sonDn = pushBlock({ type: 'p', cls: 'fn', runs: l.runs.map(r => ({ ...r })), text: l.text, last: l, page: pg.n, sonSayfa: pg.n });
        continue;
      }
      const lvl = level(l.fs);
      const isFn = l.fs <= body * 0.86 && l.top > pg.H * 0.62 && l.fs >= 4 && (/^\s*([\d⁰¹²³⁴-⁹]{1,3}|[*†‡§])\s/.test(l.text) || (!ctx.ocr && curFn && prev));   // OCR'li belgede gorunmez metin yuksekligi dalgalidir: kucuk satir yalniz dipnot numarasi varsa dipnottur
      // baslik
      const tw = m.right - m.left, tlen = l.text.trim().length;
      if (lvl && tlen >= 2 && tlen <= 160 && (tlen <= 60 || (l.x1 - l.x0) < 0.6 * tw) && !bodyLike(l.text)) {
        if (cur && cur.type === 'h' && cur.lvl === lvl && prev && Math.abs(prev.fs - l.fs) < 0.6 && (l.base - prev.base) < l.fs * 1.7) { cur.runs.push(...[{ t: ' ' }, ...l.runs]); cur.text += ' ' + l.text; continue; }
        flush(); cur = pushBlock({ type: 'h', lvl, runs: l.runs.map(r => ({ ...r })), text: l.text, page: pg.n }); continue;
      }
      if (cur && cur.type === 'h') flush();
      // dipnot
      if (isFn) {
        if (curFn && prev && (l.base - prev.base) < l.fs * 1.6 && !/^\s*([\d⁰¹²³⁴-⁹]{1,3}|[*†‡§])\s/.test(l.text)) { joinLine(curFn, l, HY); }
        else { curFn = pushBlock({ type: 'p', cls: 'fn', runs: l.runs.map(r => ({ ...r })), text: l.text, last: l, page: pg.n }); }
        continue;
      }
      curFn = null;
      // madde isareti: simgeler her zaman; "38." gibi numaralar yalniz onceki satir cumleyi bitirmisse / kisaysa / bosluk varsa (1-38 gibi aralik ya da cumle ortasi degil)
      const symBullet = /^\s*[•▪●◦■□‣∙·–—-]\s+\S/.test(l.text), numBullet = /^\s*(\d{1,3}[.)]|\(\d{1,3}\)|\(?[A-Za-zÇĞİÖŞÜçğıöşü]\)|\([ivxIVX]{1,4}\))\s+\S/.test(l.text);
      const numOk = numBullet && (!prev || (!/[-–—]\s*$/.test(prev.text) && (TERMINAL.test(prev.text) || prev.x1 < m.right - 2.2 * body || (l.base - prev.base) > pitch * 1.35)));
      const bullet = symBullet || numOk;
      let cont = false, crossed = false;
      if (cur && cur.type === 'p' && cur.cls !== 'fn') {
        const lp = cur.last;
        if (prev && prev === lp) {
          const dy = l.base - lp.base;
          const indented = l.x0 - m.left > 0.6 * body && l.x0 - m.left < 4 * body;
          const shortPrev = lp.x1 < m.right - 2.2 * body;
          const dcCont = cur.dropcap && cur.capTextX != null && Math.abs(l.x0 - cur.capTextX) < 3 && cur.nlines <= 6;   // buyuk harfin yaninda ayni girintide devam eden satirlar
          const tocEnd = /…\s*\d{1,4}\s*$/.test(lp.text);                       // "Baslik … 295": icindekiler girisi, bir sonraki satir yeni giris
          const isCue = t => { const x = t.trim(); return x.length <= 30 && /\p{Lu}/u.test(x) && !/\p{Ll}/u.test(x) && !/[.!?…]$/.test(x); };   // oyun metni: KARAKTER ADI satiri
          const stage = t => /^\s*\(.{2,}\)\s*$/.test(t);                                                                                    // (sahne yonergesi)
          const spk = t => /^\p{Lu}[\p{Lu} ]{1,24}:(\s|$)/u.test(t.trim());   // diyalog: KONUSMACI: ... her konusmaci yeni paragraf
          const roleBreak = spk(l.text) || isCue(lp.text) || stage(lp.text) || stage(l.text) || (isCue(l.text) && TERMINAL.test(lp.text));
          const hangLi = cur.cls === 'li' && indented;   // madde metni asili girintiyle devam eder
          cont = dy < pitch * 1.45 && !bullet && !tocEnd && !roleBreak && (dcCont || hangLi || (!(indented && (TERMINAL.test(lp.text) || shortPrev)) && !(shortPrev && TERMINAL.test(lp.text))));
          if (!cont && !bullet && dy > 0 && dy < pitch * 2.2 && /\p{L}\u00AD\s*$/u.test(lp.text) && LOWER_START.test(l.text)) cont = true;   // satir sonu yumusak tire: kelime ayni paragrafta devam eder
        } else if (!prev) { // sayfa veya sutun gecisi
          cont = !bullet && (!TERMINAL.test(lp.text) || /\p{L}\u00AD\s*$/u.test(lp.text)) && LOWER_START.test(l.text); crossed = cont;
        }
      }
      if (cont) {
        joinLine(cur, l, HY); if (pg.n > cur.page) cur.sonSayfa = pg.n;   // paragraf birden cok sayfaya yayilabilir (dipnotlar metni kesmez)
        // sayfa gecisinde devam eden paragrafta bu sayfanin isareti (dipnot/bolum bloklarinin ardinda kalmasin) paragrafin basina alinir
        if (crossed) { const ai = blocks.findIndex(b => b.type === 'anchor' && b.page === pg.n), ci = blocks.indexOf(cur); if (ai > ci && ci >= 0) { const [ab] = blocks.splice(ai, 1); blocks.splice(ci, 0, ab); } }
      }
      else {
        cur = pushBlock({ type: 'p', cls: bullet ? 'li' : '', dropcap: l.dropcap, capTextX: l.capTextX, runs: l.runs.map(r => ({ ...r })), text: l.text, last: l, page: pg.n, nlines: 1, geo: [{ x0: l.x0, x1: l.x1 }], m, W: pg.W, lines: [l], ng: pg.ngroups || 1 });
      }
    }
  }
  // duzyazida satir ancak sonraki kelime SIGMADIGI icin biter; dizede ise sigdigi halde erken biter. Satir sonunda bos kalan genislik
  // sonraki satirin ilk kelimesinden belirgin genisse (olcu tahmini payi 2 kat, en az 5 punto) "erken kirilma" sayilir.
  const earlyBreaks = b => {
    const rightEdge = Math.max(b.m.right, ...b.lines.map(l => l.x1)); let n = 0;
    for (let i = 0; i < b.lines.length - 1; i++) {
      const l = b.lines[i], nx = b.lines[i + 1]; if (/[-–—]\s*$/.test(l.text)) continue;   // tire ile biten satir (12-\n15 aralik, kelime tiresi) erken kirilma kaniti degildir
      const w1 = (nx.text.trim().match(/^\S+(?:\s+\S+)?/) || [''])[0].split(/\s+/).reduce((x, t) => x.length > 2 ? x : x + t, ''), cw = (nx.x1 - nx.x0) / Math.max(nx.text.length, 1);
      if (rightEdge - l.x1 > Math.max((w1.length + 1) * cw * 2, 5 * l.fs)) n++;
    }
    return n;
  };
  // siir / dize: kisa, duzensiz uzunlukta satirlar tek paragrafa akitilmaz, her satir korunur
  let verseN = 0;
  for (const b of blocks) {
    if (b.type !== 'p' || b.cls !== '' || !b.lines || b.lines.length < 2 || b.dropcap || b.ng > 1) continue;
    const ref = Math.max(b.m.right - b.m.left, 0.7 * b.W), body_ = b.lines.slice(0, -1);
    const wid = body_.map(l => l.x1 - l.x0), rights = body_.map(l => l.x1), spread = Math.max(...rights) - Math.min(...rights);
    const meanW = wid.reduce((x, y) => x + y, 0) / wid.length, wordHyph = body_.some(l => /\p{L}[-\u00AD]$/u.test(l.text.trimEnd()));   // satir sonu kelime tiresi yalniz duzyazida olur
    const plainLines = !b.lines.some(l => /…\s*\d{1,4}\s*$/.test(l.text)) && b.lines.every(l => l.kind === 't');
    if (!wordHyph && meanW < 0.62 * ref && wid.every(w => w < 0.72 * ref) && (body_.length < 2 || spread > 2.5) && plainLines) { b.verse = true; b.cls = 'v'; verseN++; continue; }
    // uzun dizeler: her satir buyuk harfle baslar, satir sonu kelime tiresi yok, sag kenar duzensiz, ilk satirda paragraf girintisi yok
    const startsCap = l => /^[\s"“‘'«(—–-]*\p{Lu}/u.test(l.text);
    const minX0 = Math.min(...b.lines.slice(1).map(l => l.x0));
    // kucuk harfle baslayan uzun dizeler (erken satir sonu kaniti: bkz. earlyBreaks)
    const early = earlyBreaks(b);
    if (!wordHyph && plainLines && b.lines.length >= 3 && early >= 1 && spread > 0.08 * ref && b.lines[0].x0 - minX0 < 0.6 * b.lines[0].fs && b.lines.every(l => !/…\s*\d{1,4}\s*$/.test(l.text))) { b.verse = true; b.cls = 'v'; verseN++; continue; }
    if (!wordHyph && plainLines && b.lines.length >= 3 && b.lines.every(startsCap) && spread > 2.5 && b.lines[0].x0 - minX0 < 0.6 * b.lines[0].fs && body_.every(l => !/[.!?…]$/.test(l.text.trimEnd()) || true)) { b.verse = true; b.cls = 'v'; verseN++; }
  }
  // beyit / 2 satirlik kita: ayni sayfada baska siir blogu varsa, iki satirin ikisi de buyuk harfle basliyor ve girintisizse dize sayilir
  const verseOnPage = new Set(blocks.filter(b => b.verse).map(b => b.page));
  for (const b of blocks) {
    if (b.type !== 'p' || b.cls !== '' || b.verse || !b.lines || b.lines.length !== 2 || b.dropcap || b.ng > 1 || !verseOnPage.has(b.page)) continue;
    const [l1, l2] = b.lines;
    if (b.lines.every(l => l.kind === 't') && !/\p{L}-$/u.test(l1.text.trimEnd()) && l1.x0 - l2.x0 < 0.6 * l1.fs && !/…\s*\d{1,4}\s*$/.test(l2.text) && (b.lines.every(l => /^[\s"“‘'«(—–-]*\p{Lu}/u.test(l.text)) || earlyBreaks(b) >= 1)) { b.verse = true; b.cls = 'v'; }
  }
  // girinti yuzunden bolunmus ayni kita: ardisik dize bloklari (satir araligi normal) tek kita olur
  for (let k = blocks.length - 1; k > 0; k--) {
    const b = blocks[k], a = blocks[k - 1];
    if (b.verse && a.verse && a.page === b.page && b.lines[0].base - a.last.base < pitch * 1.45 && b.lines[0].base > a.last.base) { a.lines.push(...b.lines); a.runs.push({ t: ' ' }, ...b.runs); a.text += ' ' + b.text; a.last = b.last; a.nlines += b.nlines; blocks.splice(k, 1); }
  }
  // paragraf siniflari: ortali / alinti / iki yana yasli (belge geneli)
  let multi = 0, jusN = 0;
  for (const b of blocks) {
    if (b.type !== 'p' || !b.geo) continue;
    const { m, geo, W } = b, tw = m.right - m.left;
    if (b.cls === '') {
      const centered = geo.every(g => Math.abs((g.x0 + g.x1) / 2 - (m.left + m.right) / 2) < 0.04 * W && (g.x1 - g.x0) < 0.75 * tw);
      if (centered && b.text.trim().length < 200) b.cls = 'c';
      else if (!b.dropcap && (geo.length >= 2 ? geo[1].x0 - m.left >= 1.2 * body : geo[0].x0 - m.left >= 2.6 * body)) b.cls = 'q';
    }
    if (b.cls === '' && geo.length >= 3) { multi++; const body_ = geo.slice(0, -1); if (body_.filter(g => Math.abs(g.x1 - m.right) < 2.5).length >= 0.7 * body_.length) jusN++; }
  }
  const justified = multi >= 5 && jusN >= 0.55 * multi;
  // buyuk bas harf (drop cap) ve tek harfli paragraflari sonrakiyle birlestir
  for (let k = 0; k < blocks.length - 1; k++) {
    const b = blocks[k], n = blocks[k + 1];
    if (b.type === 'p' && b.cls === '' && b.text.trim().length === 1 && n.type === 'p' && LOWER_START.test(n.text)) { n.runs = [...b.runs.map(r => ({ ...r, b: false })), ...n.runs]; n.text = b.text + n.text; blocks.splice(k, 1); k--; }
  }
  // icindekiler / dizin sayfalari: bir sayfadaki paragraflarin cogu sayfa numarasiyla biten kisa girislerse, girintisiz asili satirli liste olur (metin degismez)
  { const pp = new Map(); for (const b of blocks) if (b.type === 'p' && b.cls !== 'fn') { if (!pp.has(b.page)) pp.set(b.page, []); pp.get(b.page).push(b); }
    for (const arr of pp.values()) {
      if (arr.length < 5) continue;
      const numEnd = arr.filter(b => b.text.trim().length <= 140 && /\s\d{1,4}\s*$/.test(b.text.trim())).length;
      if (numEnd >= 3 && numEnd >= 0.4 * arr.length) for (const b of arr) if (['', 'q', 'li', 'v'].includes(b.cls)) b.cls = 'toc';
    } }
  // kalin ve tek basina duran kisa satirlar: alt baslik
  for (let k = 1; k < blocks.length - 1; k++) {
    const b = blocks[k];
    if (b.type === 'p' && b.cls === '' && b.nlines === 1 && b.text.trim().length <= 90 && !/[.,;:!?]$/.test(b.text.trim()) && b.runs.every(r => !r.t.trim() || r.b) && (blocks[k - 1].type !== 'p' || (blocks[k - 1].last && b.lines && blocks[k - 1].page === b.page && b.lines[0].base - blocks[k - 1].last.base >= 1.6 * pitch && TERMINAL.test(blocks[k - 1].text) && blocks[k - 1].cls !== 'toc')) && blocks[k + 1].type === 'p' && blocks[k + 1].cls !== 'toc') { b.type = 'h'; b.lvl = 4; }
  }
  return { blocks, body, pitch, dropped, justified };
}
function joinLine(p, l, HY) {
  const lastRun = p.runs[p.runs.length - 1];
  const prevText = p.text;
  if (/\p{L}\u00AD\s*$/u.test(prevText) && /^[\s"“«(]*\p{L}/u.test(l.text)) {   // yumusak tire (satir sonu): kelime her zaman birlesir, tire yazilmaz
    lastRun.t = lastRun.t.replace(/\u00AD\s*$/, ''); p.text = prevText.replace(/\u00AD\s*$/, '') + l.text.replace(/^\s+/, ''); p.runs.push(...l.runs.map(r => ({ ...r })));
    p.last = l; p.nlines = (p.nlines || 1) + 1; if (p.geo) p.geo.push({ x0: l.x0, x1: l.x1 }); if (p.lines) p.lines.push(l); return;
  }
  const hyph = /\p{L}-$/u.test(prevText) && LOWER_START.test(l.text) && !/\s-$/.test(prevText);
  const left = (prevText.match(/[\p{L}\d]+-$/u) || [''])[0], right = (l.text.match(/^[\s"“«(]*([\p{L}\d]+)/u) || [])[1] || '';
  const realHyphen = hyph && HY && HY.has((left + right).toLowerCase());      // belgede bu kelime tireli de geciyor: gercek tire
  if (hyph && realHyphen) { p.text = prevText + l.text; p.runs.push(...l.runs.map(r => ({ ...r }))); }
  else if (hyph) { lastRun.t = lastRun.t.replace(/-$/, ''); p.text = prevText.slice(0, -1) + l.text; p.runs.push(...l.runs.map(r => ({ ...r }))); }
  else { const range = /\d[-–]$/.test(prevText) && /^\d/.test(l.text);   // 12-\n15 -> 12-15
    const compound = /\p{L}-$/u.test(prevText) && !/\s-$/.test(prevText) && /^[\s"“«(]*\p{Lu}/u.test(l.text);   // Türk-\nAlman -> Türk-Alman
    const sp = range || compound || /\s$/.test(prevText) || /^\s/.test(l.text) ? '' : ' '; if (sp) lastRun.t += sp; p.text = prevText + sp + l.text; p.runs.push(...l.runs.map(r => ({ ...r }))); }
  p.last = l; p.nlines = (p.nlines || 1) + 1; if (p.geo) p.geo.push({ x0: l.x0, x1: l.x1 }); if (p.lines) p.lines.push(l);
}


// ---------------------------------------------------------------- OCR / bolunmus kelime onarimi (kitabin kendi kelime dagarcigina dayanir)
const trLower = s => s.toLocaleLowerCase('tr');
const WORD_RE = /\p{L}+/gu;
function vocabOf(blocks) {
  const T = new Map(), BG = new Map(); let total = 0;
  for (const b of blocks) {
    if (b.type !== 'p' && b.type !== 'h') continue;
    for (const r of b.runs) {
      const toks = [...r.t.matchAll(WORD_RE)];
      for (let i = 0; i < toks.length; i++) {
        const w = trLower(toks[i][0]); T.set(w, (T.get(w) || 0) + 1); total++;
        if (i + 1 < toks.length && r.t.slice(toks[i].index + toks[i][0].length, toks[i + 1].index) === ' ') { const k = w + ' ' + trLower(toks[i + 1][0]); BG.set(k, (BG.get(k) || 0) + 1); }
      }
    }
  }
  return { T, BG, total };
}
// "sa hiptir" -> "sahiptir": birlesik hali kitapta tekrar ediyor, ayri hali nadir ve iki parca da sik kullanilan birer kelime degilse birlestir.
// Ayri yazilan bag/ek/soru eki: onceki kelimeye yapistirilirsa anlam degisir ("bolum de" != "bolumde")
const CLITIC = new Set(['de', 'da', 'ki', 'mi', 'mı', 'mu', 'mü', 'ile', 'ise', 'ya', 'ne', 'bile', 'için', 'gibi', 'kadar', 'sonra', 'önce', 'ama', 'fakat', 'veya', 'hem', 've', 'bu', 'şu', 'o', 'her', 'çok', 'daha', 'en', 'bir', 'tüm', 'bütün']);
function mergeSplits(str, V, st) {
  const { T, BG } = V;
  for (let pass = 0; pass < 3; pass++) {
    let ch = false;
    str = str.replace(/(\p{L}+) (\p{L}+)/gu, (m, a, b) => {
      if (/^\p{Lu}/u.test(b)) return m;
      const la = trLower(a), lb = trLower(b), ab = la + lb;
      if (CLITIC.has(lb)) return m;                                               // "bolum de" gercekten ayri yazilir
      if (ab.length < 5) return m;
      const M = T.get(ab) || 0; if (M < 1) return m;                              // birlesik hali kitapta baska yerde de gecmeli
      if ((BG.get(la + ' ' + lb) || 0) > M) return m;                             // ayri hali birlesikten siksa birlestirme
      const ta = T.get(la) || 0, tb = T.get(lb) || 0;
      if (ta >= 25 && tb >= 25) return m;                                         // ikisi de cok sik kelime ("ev de")
      if (la.length >= 3 && lb.length >= 3 && ta >= 5 && tb >= 5) return m;      // ikisi de gercek, sik kelime
      ch = true; st.merged++; if (st.samples.length < 12) st.samples.push(a + ' ' + b + ' -> ' + a + b);
      return a + b;
    });
    if (!ch) break;
  }
  return str;
}
const CONF1 = new Set(['ı|i', 'ı|l', 'i|l', 'n|r', 'm|n', 'u|n', 'o|a', 'o|e', 'c|e', 'e|a', 'ö|o', 'ü|u', 'ş|s', 'ç|c', 'ğ|g', 'h|b', 't|f', 'ı|t', 'v|y', 'ı|j', 'z|s', 'k|h', 'b|d', 'u|v'].flatMap(p => { const [a, b] = p.split('|'); return [a + b, b + a]; }));
const CONF12 = new Set(['m|ın', 'm|in', 'm|rn', 'ü|ii', 'h|li', 'd|cl', 'ı|ll', 'n|ıı'].map(p => p));   // tek harf | iki harf
function wed(a, b) {
  const n = a.length, m = b.length, dp = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  for (let i = 0; i <= n; i++) dp[i][0] = i; for (let j = 0; j <= m; j++) dp[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const ca = a[i - 1], cb = b[j - 1];
    let v = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (ca === cb ? 0 : CONF1.has(ca + cb) ? 0.4 : 1));
    if (j >= 2 && CONF12.has(ca + '|' + b.slice(j - 2, j))) v = Math.min(v, dp[i - 1][j - 2] + 0.45);
    if (i >= 2 && CONF12.has(cb + '|' + a.slice(i - 2, i))) v = Math.min(v, dp[i - 2][j - 1] + 0.45);
    dp[i][j] = v;
  }
  return dp[n][m];
}
// "smıflandınıldığı" -> "sınıflandırıldığı": tek seferlik (hapax) ve cok benzeyen, kitapta sik gecen bir kelime varsa degistir.
function buildFixer(V) {
  const byLen = new Map();
  for (const [w, c] of V.T) if (c >= 4 && w.length >= 4) { if (!byLen.has(w.length)) byLen.set(w.length, []); byLen.get(w.length).push(w); }
  const cache = new Map();
  return w => {
    if (cache.has(w)) return cache.get(w);
    let best = null, bd = 9, second = 9;
    for (let L = w.length - 2; L <= w.length + 2; L++) for (const c of byLen.get(L) || []) {
      if (c[0] !== w[0] && c[c.length - 1] !== w[w.length - 1]) continue;
      const d = wed(w, c); if (d < bd) { second = bd; bd = d; best = c; } else if (d < second) second = d;
    }
    const ok = best && bd <= 0.95 && second - bd >= 0.3 && (V.T.get(best) || 0) >= 4;
    cache.set(w, ok ? best : null); return ok ? best : null;
  };
}
function correctChars(str, V, fix, st) {
  return str.replace(/\p{L}+/gu, w => {
    if (w.length < 5 || /\p{Lu}/u.test(w.slice(1))) return w;                      // ilk harf disinda buyuk harf varsa (kisaltma, ozel ad) dokunma
    const lw = trLower(w), cnt = V.T.get(lw) || 0; if (cnt > 3) return w;
    const c = fix(lw); if (!c || (V.T.get(c) || 0) < 6 * cnt) return w;
    const out = /^\p{Lu}/u.test(w) ? c[0].toLocaleUpperCase('tr') + c.slice(1) : c;
    st.corrected++; if (st.samples.length < 24) st.samples.push(w + ' -> ' + out);
    return out;
  });
}
// "DüşünceTarzı" -> "Düşünce Tarzı": Türkçe kelimede küçük harften sonra büyük harf gelmez (yutulmuş boşluk). "McDaniel", "iPhone" gibi (öncesi <3 harf) ve belgede 4+ kez aynı yazılan adlar korunur.
function splitCamel(blocks, st, dict) {
  const exact = new Map();
  for (const b of blocks) { if (b.type !== 'p' && b.type !== 'h') continue; for (const r of b.runs) for (const m of r.t.matchAll(WORD_RE)) exact.set(m[0], (exact.get(m[0]) || 0) + 1); }
  for (const b of blocks) {
    if (b.type !== 'p' && b.type !== 'h') continue;
    for (const r of b.runs) {
      r.t = r.t.replace(/\p{L}+/gu, w => {
        if (!/\p{Ll}{3,}\p{Lu}\p{Ll}{2,}/u.test(w) || (exact.get(w) || 0) >= 4) return w;
        // font eslemesi hatasi olabilir (ğ yerine O, i yerine İ, ı yerine I): bolme, kelimeyi oldugu gibi birak ve supheli isaretle
        if (dict) { const ms = [...w.matchAll(/(?<=\p{Ll})[OİI](?=\p{Ll})/gu)]; if (ms.length === 1) { const m = { 'O': 'ğ', 'İ': 'i', 'I': 'ı' }[ms[0][0]], fx = w.slice(0, ms[0].index) + m + w.slice(ms[0].index + 1);
          if (dict.has(trLower(fx)) || morphKnown(trLower(fx), dict, 2)) { if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: w, to: fx, act: 'şüpheli (font eşlemesi olabilir, değiştirilmedi)', seviye: 'şüpheli' }); return w; } } }
        const out = w.replace(/(\p{Ll}{3,})(?=\p{Lu}\p{Ll}{2,})/gu, '$1 ');
        // "ayakJar" (= ayaklar), "şekÜde" (= şekilde): buyuk harf yutulmus bosluk degil yanlis okunmus harftir. Kisa parca taninmiyorsa bolunmez, supheli yazilir.
        if (dict && out.split(' ').some(p => { const q = trLower(p); return q.length < 7 && !((dict.get(q) ?? 1e9) < (q.length <= 3 ? 3000 : 1e9) || morphKnown(q, dict, 2) || (exact.get(p) || 0) >= 2); })) { if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: w, to: '?', act: 'şüpheli (kelime içinde büyük harf, değiştirilmedi)', seviye: 'şüpheli' }); return w; }
        st.camel++; if (st.samples.length < 24) st.samples.push(w + ' -> ' + out); if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: w, to: out, act: 'boşluk eklendi', seviye: 'yüksek' }); return out;
      });
    }
    b.text = b.runs.map(r => r.t).join('');
  }
}
// ---- sozluk destekli, kanita dayali onarim (sozluk yalniz "bu kelime gercek mi?" sorusu icin; tahminle yeni kelime eklenmez)
const MULTI = [['m', 'ın'], ['m', 'in'], ['m', 'rn'], ['ü', 'ii'], ['h', 'li'], ['d', 'cl'], ['ı', 'll'], ['n', 'ıı']];   // OCR: tek harf okunmus, gercekte iki harf
const FOLD = [['u', 'ü'], ['o', 'ö'], ['s', 'ş'], ['c', 'ç'], ['g', 'ğ'], ['i', 'ı'], ['ı', 'i']];                       // diakritik dusmus / ı-i karismis
function oneEdit(w, pairs) { const out = new Set(); for (let i = 0; i < w.length; i++) for (const [a, b] of pairs) if (w[i] === a) out.add(w.slice(0, i) + b + w.slice(i + 1)); out.delete(w); return out; }
// Sozluk cekimli/turemis her kelimeyi icermez (kapsam ~%80). Kok sozlukte (>=4 harf, saglam) ve geri kalan kapali bir ek zinciriyse kelime "gercek olabilir" sayilir.
// Yalniz: (1) dictFix'in gecerli kelimeyi degistirmemesi, (2) dictMerge'in birlesik halin gercekligini kanitlamasi icin kullanilir; hicbir kelime eklenmez.
const SFX = ['lar', 'ler', 'da', 'de', 'ta', 'te', 'dan', 'den', 'tan', 'ten', 'ın', 'in', 'un', 'ün', 'nın', 'nin', 'nun', 'nün', 'ı', 'i', 'u', 'ü', 'sı', 'si', 'su', 'sü', 'yı', 'yi', 'yu', 'yü', 'a', 'e', 'ya', 'ye', 'na', 'ne', 'la', 'le', 'yla', 'yle', 'ca', 'ce', 'ça', 'çe', 'lık', 'lik', 'luk', 'lük', 'lı', 'li', 'lu', 'lü', 'sız', 'siz', 'suz', 'süz', 'cı', 'ci', 'cu', 'cü', 'çı', 'çi', 'çu', 'çü', 'dır', 'dir', 'dur', 'dür', 'tır', 'tir', 'tur', 'tür', 'ım', 'im', 'um', 'üm', 'ımız', 'imiz', 'umuz', 'ümüz', 'ınız', 'iniz', 'unuz', 'ünüz', 'ları', 'leri', 'ların', 'lerin', 'ki', 'ndan', 'nden', 'nda', 'nde', 'yla', 'ını', 'ini', 'unu', 'ünü', 'ıyla', 'iyle', 'ğı', 'ği', 'ğu', 'ğü', 'ğa', 'ğe', 'ğın', 'ğin'];
const SFXSET = new Set(SFX), SFXMAX = Math.max(...SFX.map(x => x.length));
// Genis sozluk (Hunspell, 1,3 milyon cekimli kelime) siklik listesine eklenir: dict.genis.has(w). Siklik listesindeki noktasiz yazim gurultusu ("oldugu", "olmadigi") ayiklanir:
// genis sozlukte yok, ama yalniz nokta/sapka eklenince cok daha sik bir kelime oluyor.
export function sozlukBirlestir(dict, genis) {
  if (!dict || !genis || dict.genis) return dict;
  const F = { s: 'ş', c: 'ç', g: 'ğ', o: 'ö', u: 'ü', i: 'ı', 'ı': 'i' }, sil = [];
  for (const [w, r] of dict) { if (w.length < 4 || genis.has(w) || /[âîû]/.test(w)) continue; const yer = []; for (let k = 0; k < w.length; k++) if (F[w[k]]) yer.push(k); if (!yer.length || yer.length > 9) continue;
    for (let q = 1; q < 1 << yer.length; q++) { const a = [...w]; yer.forEach((k, j) => { if (q >> j & 1) a[k] = F[a[k]]; }); const v = a.join(''), rv = dict.get(v); if (rv !== undefined && rv * 3 < r && genis.has(v)) { sil.push(w); break; } } }
  for (const w of sil) dict.delete(w); dict.genis = genis; dict.ayiklanan = sil; return dict;
}
// Olcum: genis kume her yerde "gecerli" sayilinca seyrek bicimler hatayi koruyordu ("aynca", "sorunlan") ve kelime boluyordu. Bu yuzden yalniz (1) bolmeyi engeller, (2) parcalari birlestirmeyi kanitlar, (3) son gecisteki tek karsiligi kabul eder.
const genisVar = (w, dict) => !!(dict.genis && w.length >= 5 && dict.genis.has(w));
function morphKnown(w, dict, max = 2, depth = 0, loose = false) {
  if (w.length < 6 || depth > max) return false;
  for (let k = Math.min(SFXMAX, w.length - 4); k >= 1; k--) {
    if (!SFXSET.has(w.slice(w.length - k))) continue;
    const stem = w.slice(0, w.length - k), r = dict.get(stem);
    if (r !== undefined && (loose ? stem.length >= 4 : ((stem.length >= 4 && (stem.length > 4 || r < 20000)) || (stem.length === 3 && r < 3000)))) return true;
    if (morphKnown(stem, dict, max, depth + 1, loose)) return true;
  }
  return false;
}
// Okunamayan karakter (U+FFFD) kurtarma: eksik harf, kelimenin geri kalani ve sozlukle belirlenir (tahmin degil, tek gecerli aday sart).
// Kitap boyunca ayni harf hep ayni sekilde kurtariliyorsa (ornek: font bozuk "ğ" yerine hep U+FFFD veriyor) bu eslesme kanit olarak ogrenilir.
function makeFffdResolver(dict) {
  const LOW = ['ğ', 'ı', 'ş', 'i', 'ç', 'ö', 'ü', 'â', 'î', 'û'], UP = ['İ', 'Ş', 'Ç', 'Ö', 'Ü', 'Ğ', 'I'];
  const learned = new Map(), known = w => dict.has(w) || morphKnown(w, dict, 2);
  const dom = () => { let tot = 0, best = null, bn = 0; for (const [c, k] of learned) { tot += k; if (k > bn) { bn = k; best = c; } } return tot >= 15 && bn >= 0.95 * tot ? best : null; };
  const one = tok => {
    const idx = []; for (let i = 0; i < tok.length; i++) if (tok[i] === '\uFFFD') idx.push(i);
    if (idx.length !== 1 || tok.length < 3) return null;
    const i = idx[0], pool = i === 0 ? UP : LOW, hits = [];
    for (const c of pool) { const w = trLower(tok.slice(0, i) + c + tok.slice(i + 1)); if (known(w)) hits.push(c); }
    if (hits.length === 1) { learned.set(hits[0], (learned.get(hits[0]) || 0) + 1); return tok.slice(0, i) + hits[0] + tok.slice(i + 1); }
    const d = dom(); if (d && i > 0 && (hits.length === 0 || hits.includes(d))) return tok.slice(0, i) + d + tok.slice(i + 1);
    return null;
  };
  // donus: { text, ok } ; ok=false ise cozulemeyen karakter var
  return str => { let ok = true; const text = str.replace(/[\p{L}\uFFFD]*\uFFFD[\p{L}\uFFFD]*/gu, tok => { const r = one(tok); if (r == null) { ok = false; return tok; } return r; }); return { text, ok }; };
}
function uniqueIn(cands, dict) { const hit = [...cands].filter(c => dict.has(c)); return hit.length === 1 ? hit[0] : null; }
// ayrisik (NFD) ya da OCR kaynakli bolunme: "ş airlerin" -> "şairlerin". Birlesik hali sozlukte/kitapta var, iki parca birden bilinen kelime degilse birlestir.
const SUFFIX_ONLY = new Set(['tir', 'tır', 'dir', 'dır', 'miş', 'mış', 'muş', 'müş', 'lar', 'ler', 'ları', 'leri', 'lık', 'lik', 'luk', 'lük', 'sel', 'sal', 'cık', 'cik', 'siniz', 'sınız', 'ımız', 'imiz']);   // Turkce'de tek basina kelime olmayan ekler
function dictMerge(str, V, dict, st, page) {
  if (st.nfd) str = str.replace(/([âîûçğöşüåÂÎÛÇĞÖŞÜÅ]) (?=[.,;:!?…)\]])/gu, (m, c) => { st.merged++; return c; });   // ayrisik belgede harf ile noktalama arasina giren sahte bosluk
  const solid = w => { const r = dict.get(w); return r !== undefined && (w.length > 3 || r < 10000); };   // sozlukteki kisa parcalar (öğ, bü...) gurultu olabilir: yalniz sik gecenler gercek sayilir
  const known = w => solid(w) || (V.T.get(w) || 0) >= 5;
  for (let pass = 0; pass < 3; pass++) {
    let ch = false;
    str = str.replace(/(\p{L}+) (?=(\p{L}+))/gu, (m, a, b) => {
      if (/^\p{Lu}/u.test(b)) return m;
      const la = trLower(a), lb = trLower(b), ab = la + lb;
      const accentSingle = st.nfd && la.length <= 3 && /[âîûçğöşü]$/.test(la) && !solid(la);   // ayrisik belgede tek basina "ş", "Â": Turkce'de kelime degil, ozel adlarin ("Âdem") basi de olabilir
      if (CLITIC.has(lb)) return m;
      if (SUFFIX_ONLY.has(lb) && la.length >= 3 && (dict.has(ab) || morphKnown(ab, dict, 2)) && (V.BG.get(la + ' ' + lb) || 0) < 2) { ch = true; st.merged++; st.dictMerged = (st.dictMerged || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page, from: a + ' ' + b, to: a + b, act: 'birleştirildi (ek tek başına yazılmaz)', seviye: 'yüksek' }); return a; }
      if (!accentSingle) {
        if (ab.length < 4) return m;
        if (!dict.has(ab) && (V.T.get(ab) || 0) < 1 && !(la.length >= 2 && lb.length >= 3 && !known(la) && !known(lb) && morphKnown(ab, dict, 0)) && !(la.length >= 2 && la.length <= 4 && lb.length >= 5 && !known(lb) && !dict.has(lb) && !(dict.has(la) && dict.get(la) < 5000) && morphKnown(ab, dict, 1))) return m;   // sik kullanilan tek basina kelime ("mi", "de") bozuk bir kelimeye yapistirilmaz   // birlesik hali kanitlanmali (sozluk, kitap ya da kok+ek)
        if (known(la) && known(lb)) return m;                                    // "ev de", "bir kac": ikisi de gercek kelime
        if ((V.BG.get(la + ' ' + lb) || 0) >= 2) return m;                       // kitap bu ikiliyi tutarli olarak ayri yaziyor
      }
      ch = true; st.merged++; st.dictMerged = (st.dictMerged || 0) + 1;
      if (st.samples.length < 12) st.samples.push(a + ' ' + b + ' -> ' + a + b);
      if (st.report && st.report.length < 6000) st.report.push({ page, from: a + ' ' + b, to: a + b, act: 'birleştirildi' });
      return a;
    });
    if (!ch) break;
  }
  return str;
}
// OCR harf hatasi: yalniz "tek harf okunmus, gercekte iki harf" kaliplari (smıf -> sınıf) ve tek aday varsa; olcum: yanlis degisiklik < %0.05.
// Diger olasi hatalar (aksan dusmesi, ı/i) otomatik degistirilmez, yalniz rapora yazilir.
// Yutulmus bosluk: "kadarbüyükbirproje..." -> sozluk kelimelerine en olasi bolunme (en dusuk maliyetli yol). Tum parcalar sozlukte ya da kok+ek olarak taninmali; kisa parcalar yalniz sik kelimeler olabilir.
const SHORT_OK = new Set(['ve', 'bu', 'şu', 'bir', 'her', 'çok', 'daha', 'için', 'ile', 'gibi', 'de', 'da', 'ki', 'ver']);
const SFX_PART = new Set(['yorum', 'yorsun', 'yoruz', 'yorlar', 'yordu', 'muş', 'miş', 'mış', 'müş', 'larım', 'lerim', 'sınız', 'siniz', 'dırlar', 'dirler', 'ımız', 'imiz', 'mızı', 'mizi']);   // ek gibi parcalar: "çıldırı yorum" gibi gecerli cekimleri bolme
function segmentGlued(lw, dict, V, relaxed = false) {
  const n = lw.length, INF = 1e9, best = new Array(n + 1).fill(INF), prev = new Array(n + 1).fill(-1); best[0] = 0;
  const ok = seg => { if (seg.length < 5 && !SHORT_OK.has(seg)) return false; const r = dict.get(seg); return r !== undefined ? (seg.length > 3 || r < 20000) : morphKnown(seg, dict, 2); };
  for (let i = 0; i < n; i++) { if (best[i] >= INF) continue; for (let j = i + 2; j <= Math.min(n, i + 24); j++) { const seg = lw.slice(i, j); if (!ok(seg)) continue; const r = dict.get(seg), c = best[i] + 3 + Math.log((r === undefined ? 60000 : r) + 30); if (c < best[j]) { best[j] = c; prev[j] = i; } } }
  if (best[n] >= INF) return null; const parts = []; for (let k = n; k > 0; k = prev[k]) parts.unshift(lw.slice(prev[k], k));
  if (parts.length >= 3 && parts.length <= 8) return parts;
  // iki parca: ikisi de sozlukte, siradan degil cok sik (ya da kitapta sik) kelime olmali ("çalışmak için", "gelişimimde önemli")
  const common = p => { const r = dict.get(p); return r !== undefined && (r < 2500 || ((V && V.T.get(p)) || 0) >= 3); };
  if (parts.length === 2 && lw.length >= 11 && parts.every(p => p.length >= 4 && common(p))) return parts;
  // iki parca, parcalar sozlukte ya da kok+ek: yalniz uzun (>=13) taninmayan kelimelerde ve 2. parca ek gibi degilse ("gelişimimdeönemli")
  const solidPart = p => p.length >= 5 && (dict.has(p) || morphKnown(p, dict, 2));
  const caseEnd = /(?:[dt][ae]|[yn][ae]|[dt][ae]n|n[iıuü]n)$/.test(parts[0]) && parts[0].length >= 7;   // 1. parca hal ekli (gelişimimde, terapiye): bilesik adlar (milletvekili) boyle degildir
  return parts.length === 2 && lw.length >= 13 && (caseEnd || relaxed) && parts.every(solidPart) && !SFX_PART.has(parts[1]) && !SFX_PART.has(parts[0]) && !/^(bil|yor|mı|mi|mu|mü|ma|me|yaz|yan|ken|ler|lar)/.test(parts[1]) ? parts : null;
}
// OCR'da iki harf tek harf okunmus (rn -> m) ya da tek harf baska harf okunmus (damşan: nı -> m); yalniz sozluk disi kelimede, tek sozluk adayi varsa
const REV = [['rn', 'm'], ['ii', 'ü'], ['li', 'h'], ['cl', 'd'], ['ıı', 'n']];
const SWAP = [['i', 'l'], ['l', 'i']];
const APOS_SFX = ['yla', 'yle', 'nın', 'nin', 'nun', 'nün', 'dan', 'den', 'tan', 'ten', 'ya', 'ye', 'yı', 'yi', 'yu', 'yü', 'da', 'de', 'ta', 'te', 'la', 'le', 'ın', 'in', 'un', 'ün', 'nı', 'ni', 'a', 'e', 'ı', 'i'];
const FUNC_PRE = ['bu', 'şu', 'çok', 'daha'], FUNC_SUF = ['ve', 'için', 'gibi'];
function dictFix(str, V, dict, st, page) {
  return str.replace(/\p{L}+/gu, (w, off, whole) => {
    const lwF = trLower(w), ekli = w.length >= 6 && !dict.has(lwF) && (ekliKelime(lwF, dict) || genisVar(lwF, dict));   // ekli: kok + ek olarak gecerli kelime ("çokları", "fikrindeyim", "korktuğunuz") ikiye bolunmez
    if (/^[-\u00AD]/.test(whole.slice(off + w.length)) && /^\p{Ll}/u.test(w) && !dict.has(lwF)) return w;   // satir sonu tiresiyle kesilmis parca ("gözlemlen-"): butun kelime degil, duzeltilmez
    // kesme isaretli ozel ad + ek + yapisik kelimeler: "Dorszynksi'yekitababiçiminivetonunuver", "Bemstein'ateşekkürborçluyuz"
    if (w.length >= 9 && /^\p{Ll}+$/u.test(w) && /['’]/.test(whole[off - 1] || '') && !dict.has(lwF) && (V.T.get(lwF) || 0) <= 1) {
      for (const sx of APOS_SFX) { if (!lwF.startsWith(sx) || lwF.length - sx.length < 8) continue; const parts = segmentGlued(lwF.slice(sx.length), dict, V, true); if (parts) { const out = sx + ' ' + parts.join(' '); st.spaced = (st.spaced || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: out, act: 'boşluk eklendi (kesme işaretinden sonra)', seviye: 'yüksek' }); return out; } }
    }
    // kitabin KENDI kaniti: yapisik kelimenin iki parcasi kitapta baska yerde yan yana ayri yazilmis ("tek yolu", "bir yerinde") ve parcalar taninan kelimeyse ayir
    if (!ekli && w.length >= 6 && w.length <= 22 && /^\p{Ll}+$/u.test(w) && !dict.has(lwF) && (V.T.get(lwF) || 0) <= 1 && !morphKnown(lwF, dict, 2)) {
      const kn = p => dict.has(p) || (V.T.get(p) || 0) >= 3 || morphKnown(p, dict, 2);
      for (let k = 3; k <= lwF.length - 3; k++) { const x = lwF.slice(0, k), y = lwF.slice(k);
        if ((V.BG.get(x + ' ' + y) || 0) >= 1 && kn(x) && kn(y)) { const out = w.slice(0, k) + ' ' + w.slice(k); st.spaced = (st.spaced || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: out, act: 'boşluk eklendi (kitapta ayrı yazılmış)', seviye: 'yüksek' }); return out; } }
    }
    // kisa islev kelimesi + kelime ("bukitap", "pratikve"): bilinmeyen, kitapta tek, parcalar sozlukte
    if (!ekli && w.length >= 7 && w.length <= 14 && /^\p{Ll}+$/u.test(w) && !dict.has(lwF) && (V.T.get(lwF) || 0) <= 1 && !morphKnown(lwF, dict, 2)) {
      const good = p => p.length >= 4 && ((dict.get(p) !== undefined && dict.get(p) < 20000) || (V.T.get(p) || 0) >= 3);
      for (const f of FUNC_PRE) if (lwF.startsWith(f) && good(lwF.slice(f.length))) { const out = w.slice(0, f.length) + ' ' + w.slice(f.length); st.spaced = (st.spaced || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: out, act: 'boşluk eklendi', seviye: 'yüksek' }); return out; }
      for (const f of FUNC_SUF) if (lwF.endsWith(f) && good(lwF.slice(0, -f.length)) && lwF.length - f.length >= 5) { const out = w.slice(0, -f.length) + ' ' + w.slice(-f.length); st.spaced = (st.spaced || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: out, act: 'boşluk eklendi', seviye: 'yüksek' }); return out; }
    }
    if (w.length >= 22 && /^\p{Ll}+$/u.test(w) && !dict.has(trLower(w)) && st.report && st.report.length < 6000) st.report.push({ page, from: w, to: '?', act: 'şüpheli (bitişik yazılmış olabilir, değiştirilmedi)' });
    if (!ekli && w.length >= 11 && /^\p{Ll}+$/u.test(w)) {
      const lw0 = trLower(w);
      if (!dict.has(lw0) && (V.T.get(lw0) || 0) <= 2 && !morphKnown(lw0, dict)) {
        const parts = segmentGlued(lw0, dict, V);
        if (parts) { const out = parts.join(' '); st.merged = st.merged; st.spaced = (st.spaced || 0) + 1; if (st.samples.length < 24) st.samples.push(w + ' -> ' + out); if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: out, act: 'boşluk eklendi' }); return out; }
      }
    }
    // Turkce'de olmayan unsuz kumesi (sonda unsuz+n, ya da ardisik 3+ unsuz) OCR hatasinin guclu kanitidir ("sabrı" -> "sabn"):
    // 4+ harfli sozluk disi kelimede n -> rı/ri/ru/rü denenir; tek sozluk adayi varsa duzeltilir, yoksa "supheli" olarak raporlanir.
    if (w.length >= 4 && /^\p{Ll}+$/u.test(w)) {
      const lw4 = trLower(w), impossible = /[bcçdfgğhjklpsştvyz]n$/.test(lw4) || /[bcçdfgğhjklmnprsştvyz]{4,}/.test(lw4);
      if (!impossible && w.length >= 7 && /l[ae]n$/.test(lw4) && !dict.has(lw4) && !morphKnown(lw4, dict, 2) && (V.T.get(lw4) || 0) <= 1) {   // "olduklan" -> "oldukları"
        const c = lw4.slice(0, -1) + (/a/.test(lw4.slice(-2)) ? 'rı' : 'ri'); if ((V.T.get(c) || 0) >= 1 && (dict.has(c) || morphKnown(c, dict, 2))) {   // kitapta duzeltilmis hali baska yerde de gecmeli
          st.corrected++; st.dictFixed = (st.dictFixed || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: /^\p{Lu}/u.test(w) ? c[0].toUpperCase() + c.slice(1) : c, act: 'düzeltildi (n→rı)', seviye: 'yüksek' }); return c; } }
      if (impossible && !dict.has(lw4) && (V.T.get(lw4) || 0) <= 2) {
        let c4 = null;
        for (const r of ['rı', 'ri', 'ru', 'rü']) {   // once "rı" (en sik), sonra digerleri; her biri icin tek sozluk adayi
          const cs = new Set(); for (let k = 0; k < lw4.length; k++) if (lw4[k] === 'n') cs.add(lw4.slice(0, k) + r + lw4.slice(k + 1));
          const h = uniqueIn(cs, dict); if (h) { c4 = h; break; }
        }
        if (c4) { st.corrected++; st.dictFixed = (st.dictFixed || 0) + 1; if (st.samples.length < 24) st.samples.push(w + ' -> ' + c4); if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: c4, act: 'düzeltildi' }); return c4; }
        if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: '?', act: 'şüpheli (aday yok, değiştirilmedi)' });
      }
    }
    if (w.length === 4 && /^\p{Ll}+$/u.test(w) && !dict.has(trLower(w)) && (V.T.get(trLower(w)) || 0) <= 1) {   // "bpkı" -> "tıpkı": yalniz cok sik (ilk 3000) tek aday
      const cs = new Set(); for (let i = 0; i < w.length; i++) for (const [one, two] of [['b', 'tı'], ['m', 'ın'], ['h', 'li']]) if (w[i] === one) cs.add(w.slice(0, i) + two + w.slice(i + 1));
      const hit = [...cs].filter(c => dict.has(c) && dict.get(c) < 3000); if (hit.length === 1) { st.corrected++; st.dictFixed = (st.dictFixed || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: hit[0], act: 'düzeltildi', seviye: 'yüksek' }); return hit[0]; } return w; }
    const capW = /^\p{Lu}\p{Ll}{4,}$/u.test(w);   // cumle basi / basliktaki "Sernalarin": yalniz kitapta baska yerde gecen (kanitli) aday kabul edilir
    if (w.length < 5 || !(/^\p{Ll}/u.test(w) && !/\p{Lu}/u.test(w)) && !capW) return w;
    const lw = trLower(w), tl = V.T.get(lw) || 0; if (dict.has(lw) || tl > 40 || morphKnown(lw, dict) || gecerliCekim(lw, dict)) return w;   // 3-5 kez gecen hata (tutarli OCR hatasi): yalniz dogru hali cok daha sik gecerse duzeltilir
    const multi = new Set(); for (let i = 0; i < lw.length; i++) for (const [one, two] of MULTI) if (lw[i] === one) multi.add(lw.slice(0, i) + two + lw.slice(i + 1));
    const multi2 = new Set(), swap = new Set();
    if (w.length >= 6) { for (const [two, one] of REV) { let k = lw.indexOf(two); while (k >= 0) { (two === 'rn' ? multi2 : swap).add(lw.slice(0, k) + one + lw.slice(k + two.length)); k = lw.indexOf(two, k + 1); } }
      for (const [x, y] of SWAP) for (let i = 0; i < lw.length; i++) if (lw.startsWith(x, i)) swap.add(lw.slice(0, i) + y + lw.slice(i + x.length)); }
    if (tl > 5) {   // tutarli (sistematik) OCR hatasi: yalniz rn->m ve dogru hali kitapta en az yarisi kadar sik geciyorsa
      const stemOk = x => { for (let k = 2; k <= 5; k++) if ((V.T.get(x.slice(0, -k)) || 0) >= 10 && x.length - k >= 5 && (V.T.get(lw.slice(0, -k)) || 0) * 5 <= V.T.get(x.slice(0, -k))) return true; return false; };   // kok ("şemalar") kitapta sik, hatali koku hic yok
      const h = [...multi2].filter(x => (V.T.get(x) || 0) >= Math.max(6, tl / 2) || ((V.T.get(x) || 0) >= 1 && stemOk(x))); if (h.length !== 1) return w;
      const out = capW ? h[0][0].toLocaleUpperCase('tr') + h[0].slice(1) : h[0];
      st.corrected++; st.dictFixed = (st.dictFixed || 0) + 1; if (st.samples.length < 24) st.samples.push(w + ' -> ' + out); if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: out, act: 'düzeltildi', seviye: 'yüksek' }); return out;
    }
    const swapMorph = () => { if (w.length < 8) return null; const h = [...swap].filter(x => (V.T.get(x) || 0) >= 1 && (dict.has(x) || morphKnown(x, dict, 2))); return h.length === 1 ? h[0] : null; };   // kitapta duzeltilmis hali baska yerde de gecmeli
    const multiMorph = () => { const mt = new Set(multi); for (let i = 0; i < lw.length; i++) if (lw[i] === 'n') mt.add(lw.slice(0, i) + 'tı' + lw.slice(i + 1));   // "yaramayacaknr": n -> tı (yalniz kitapta kanitlanirsa)
      const h = [...mt].filter(x => (V.T.get(x) || 0) >= 1 && (dict.has(x) || morphKnown(x, dict, 2))); return h.length === 1 ? h[0] : null; };   // ek almis cekim: kitapta baska yerde dogru haliyle geciyorsa
    const c = uniqueIn(multi, dict) || uniqueIn(swap, dict) || swapMorph() || (w.length >= 7 ? multiMorph() : null) || (w.length >= 7 ? (() => { const h = [...multi2].filter(x => dict.has(x) || morphKnown(x, dict, 2) || (V.T.get(x) || 0) >= 3); return h.length === 1 ? h[0] : null; })() : null);
    if (c && (!capW || (V.T.get(c) || 0) >= 2) && (tl <= 2 || (V.T.get(c) || 0) >= 6 * tl)) { const out = capW ? c[0].toLocaleUpperCase('tr') + c.slice(1) : c; st.corrected++; st.dictFixed = (st.dictFixed || 0) + 1; if (st.samples.length < 24) st.samples.push(w + ' -> ' + out); if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: out, act: 'düzeltildi' }); return out; }
    const sug = uniqueIn(oneEdit(lw, FOLD), dict);
    if (sug && st.report && st.report.length < 6000) st.report.push({ page, from: w, to: sug, act: 'şüpheli (değiştirilmedi)' });
    return w;
  });
}
// Font eslemesi hatasi: kucuk harfler arasinda tek basina buyuk harf ("düşündüOünüz": ğ yerine O, "eleştİren": i yerine İ).
// Kitap genelinde, harf bu sekilde degistirildiginde kelime sozlukte/kitapta taninan bir kelimeye donusuyorsa eslesme kanitlanmis sayilir ve yalniz taninan sonuclar uygulanir.
function fixMidCaps(blocks, dict, st, dry) {
  const MAPS = { 'O': ['ğ'], 'İ': ['i', 'ı'], 'I': ['ı', 'i'] }, known = w => dict.has(w) || morphKnown(w, dict, 2), stat = {};
  // ince/kalin ayrimi: "tarafİnı" -> "tarafınlı" degil "tarafını"; aday birden cok taninirsa once tam sozluk eslesmesi, yoksa degistirme
  const pick = (w, i, L) => { const c = MAPS[L].map(x => w.slice(0, i) + x + w.slice(i + 1)).filter(x => known(trLower(x))); if (c.length <= 1) return c[0] || null; const e = c.filter(x => dict.has(trLower(x))); return e.length === 1 ? e[0] : null; };
  // sozlukte karsiligi olmayan ama tek buyuk İ iceren kucuk harfli kelime ("narsistİn"): büyük İ kelime ortasinda gecerli degil; i/ı secimi onceki unlu (ince/kalin) uyumuna gore. Onceki harf unluyse (geİdi = geldi) dokunma
  const pickH = (w, i) => { if (w.length < 6 || w.slice(0, i).replace(/\p{Ll}/gu, '') || /\p{Lu}/u.test(w.slice(i + 1)) || /[aeıioöuüâî]$/i.test(w.slice(0, i))) return null; const pv = (w.slice(0, i).match(/[aeıioöuüâî](?=[^aeıioöuüâî]*$)/i) || [])[0]; if (!pv) return null; return w.slice(0, i) + ('eiöü'.includes(pv.toLowerCase()) ? 'i' : 'ı') + w.slice(i + 1); };
  for (const L of Object.keys(MAPS)) stat[L] = { good: 0, bad: 0 };
  const RE = /\p{Ll}+[OİI]\p{Ll}+/gu, cands = [];
  for (const b of blocks) { if (b.type !== 'p' && b.type !== 'h') continue; for (const r of b.runs) for (const m of r.t.matchAll(/\p{L}+/gu)) { const w = m[0]; if (!/\p{Ll}[OİI](?:\p{Ll}|$)/u.test(w) || /\p{Lu}.*\p{Lu}.*\p{Lu}/u.test(w.slice(1))) continue;
    const ms = [...w.matchAll(/(?<=\p{Ll})[OİI](?=\p{Ll}|$)/gu)]; if (ms.length !== 1) continue;   // tek eslesme
    const L = ms[0][0]; if (pick(w, ms[0].index, L)) stat[L].good++; else stat[L].bad++; } }
  const ok = {}; for (const L of Object.keys(MAPS)) ok[L] = stat[L].good >= 6 && stat[L].good >= 0.6 * (stat[L].good + stat[L].bad);
  let n = 0;
  for (const b of blocks) {
    if (b.type !== 'p' && b.type !== 'h') continue;
    for (const r of b.runs) r.t = r.t.replace(/\p{L}+/gu, w => {
      if (!/\p{Ll}[OİI](?:\p{Ll}|$)/u.test(w)) return w;
      const ms = [...w.matchAll(/(?<=\p{Ll})[OİI](?=\p{Ll}|$)/gu)]; if (ms.length !== 1 || !ok[ms[0][0]]) return w;
      const fixed = pick(w, ms[0].index, ms[0][0]) || (ms[0][0] === 'İ' ? pickH(w, ms[0].index) : null); if (!fixed) return w;
      n++; if (dry) return w; st.midcap = (st.midcap || 0) + 1; st.corrected++; if (st.samples.length < 24) st.samples.push(w + ' -> ' + fixed); if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: w, to: fixed, act: 'düzeltildi', seviye: 'yüksek' }); return fixed;
    });
    if (!dry) b.text = b.runs.map(r => r.t).join('');
    // kelime iki bicim parcasina (italik/kalin) bolunmus olabilir: birlesik metinde ayni kural (tek harf degisir, parca sinirlari korunur)
    if (!dry && b.runs.length > 1) {
      const full = b.runs.map(r => r.t).join('');
      for (const m of full.matchAll(/\p{L}+/gu)) {
        const w = m[0]; if (!/\p{Ll}[OİI](?:\p{Ll}|$)/u.test(w)) continue;
        const ms = [...w.matchAll(/(?<=\p{Ll})[OİI](?=\p{Ll}|$)/gu)]; if (ms.length !== 1 || !ok[ms[0][0]]) continue;
        const fixed = pick(w, ms[0].index, ms[0][0]) || (ms[0][0] === 'İ' ? pickH(w, ms[0].index) : null); if (!fixed) continue;
        let pos = m.index + ms[0].index, acc = 0;
        for (const r of b.runs) { if (pos < acc + r.t.length) { const q = pos - acc; if (r.t[q] === w[ms[0].index]) { r.t = r.t.slice(0, q) + fixed[ms[0].index] + r.t.slice(q + 1); n++; st.midcap = (st.midcap || 0) + 1; st.corrected++; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: w, to: fixed, act: 'düzeltildi', seviye: 'yüksek' }); } break; } acc += r.t.length; }
      }
      b.text = b.runs.map(r => r.t).join('');
    }
  }
  return n;
}
let _lp = new Uint16Array(64), _lc = new Uint16Array(64);
const lev = (a, b) => { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; if (n >= _lp.length) { _lp = new Uint16Array(2 * n + 2); _lc = new Uint16Array(2 * n + 2); }
  let p = _lp, c = _lc; for (let j = 0; j <= n; j++) p[j] = j;
  for (let i = 1; i <= m; i++) { const x = a.charCodeAt(i - 1); c[0] = i; for (let j = 1; j <= n; j++) { const s = p[j - 1] + (x === b.charCodeAt(j - 1) ? 0 : 1), q = (p[j] < c[j - 1] ? p[j] : c[j - 1]) + 1; c[j] = s < q ? s : q; } const t = p; p = c; c = t; } return p[n]; };
// onarim 'kapali' kararinda bile calisan guvenli adimlar: once kanitli font eslemesi duzeltmesi, sonra (korumali) yutulmus bosluk ekleme
function spacePunct(blocks, st, dict) {
  // "mu- hatta", "geleceğinden- basit": kelimeye bitisik tire + bosluk, satir sonu degil (satir sonlari zaten birlestirildi) = cumle ici tire isareti. Asili tire ("sosyo- ve") korunur.
  for (const b of blocks) { if (b.type !== 'p' && b.type !== 'h') continue; let ch = false;
    for (const r of b.runs) r.t = r.t.replace(/(\p{L})- (?=(\p{L}+))/gu, (m, a, nx) => { if (/^(ve|veya|ya|ile|ya da|yahut|ya|ila)$/i.test(nx)) return m; ch = true; st.dash = (st.dash || 0) + 1; if (st.report && st.report.length < 6000 && st.dash <= 40) st.report.push({ page: b.page, from: a + '- ' + nx, to: a + ' – ' + nx, act: 'tire işareti düzeltildi', seviye: 'yüksek' }); return a + ' – '; });
    if (ch) b.text = b.runs.map(r => r.t).join(''); }
  // "ğ" hicbir Turkce kelimeyi baslatmaz: kucuk harften hemen sonra gelen ",ğ" yazi tipi artigidir ("oldu,ğu" -> "olduğu")
  for (const b of blocks) { if (b.type !== 'p' && b.type !== 'h') continue; let ch = false;
    for (const r of b.runs) r.t = r.t.replace(/(\p{Ll}),(?=ğ)/gu, (m, a) => { ch = true; st.corrected++; st.punctFix = (st.punctFix || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: a + ',ğ', to: a + 'ğ', act: 'düzeltildi (kelime içi sahte virgül)', seviye: 'yüksek' }); return a; });
    if (ch) b.text = b.runs.map(r => r.t).join(''); }   // "istiyorum.Janet", "Sackett'a,Jayne" -> noktalama sonrasi bosluk (sayilar, kisaltmalar, adresler hariç)
  for (const b of blocks) { if (b.type !== 'p') continue;
    for (const r of b.runs) r.t = r.t.replace(/(\p{L}+)([.,;:!?])(?=\p{Lu}\p{Ll}{2,}|\p{Ll}{2,}(?!\.\p{L}))/gu, (m, w, p, off, str) => {
      if (p !== ',' && p !== ';' && !/^\p{Ll}{3,}$/u.test(w.slice(-3)) ) return m;       // nokta/iki nokta: onceki kelime en az 3 kucuk harfle bitmeli
      if (/^(www|http|ftp)/i.test(str.slice(Math.max(0, off - 12), off + w.length)) ) return m;
      if (p === '.' && /\p{Ll}/u.test(str[off + m.length] || '')) return m;               // "ornek.com" gibi adresler
      if (dict && (p === ',' || p === ';')) {   // yazi tipi artigi: "oldu,ğu" -> "olduğu" (virgul kelimenin ici; birlesik hali taninan, kuyruk ise tek basina kelime degilse)
        const tail = (str.slice(off + m.length).match(/^\p{Ll}+/u) || [''])[0], joined = trLower(w + tail);
        if (tail && tail.length <= 4 && !dict.has(trLower(tail)) && (dict.has(joined) || morphKnown(joined, dict, 2))) {
          st.corrected++; st.punctFix = (st.punctFix || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: w + p + tail, to: w + tail, act: 'düzeltildi (kelime içi sahte noktalama)', seviye: 'yüksek' }); return w; }
      }
      st.spaced = (st.spaced || 0) + 1; st.punct = (st.punct || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: w + p + (str[off + m.length] || ''), to: w + p + ' ' + (str[off + m.length] || ''), act: 'noktalamadan sonra boşluk eklendi', seviye: 'kesin' }); return m + ' '; });
    b.text = b.runs.map(r => r.t).join(''); } }
function repairOff(blocks, dict, st) { if (dict) fixMidCaps(blocks, dict, st, false); spacePunct(blocks, st, dict); splitCamel(blocks, st, dict); return st; }
// Kitap adi cok bozulmus yazi tipiyle basilmis olabilir ("Hayatı Ymidm Kqfldin"): adin ilk kelimesi aynen geciyor, sonraki kelimeler sozlukte yok ve ada cok benziyorsa duzelt.
function fixBookTitle(blocks, title, dict, V, st) {
  if (!title || !dict) return 0;
  let words = String(title).replace(/\.(pdf|epub)$/i, '').split(/[\s_•·\-–—]+/).filter(w => /^\p{L}{3,}$/u.test(w));
  // dosya adlarinda Turkce harfler dusebilir ("Kes_fedin", "Hayat"): kucuk harfle baslayan sozluk disi parca onceki kelimeyle birlestirilir
  { const m = []; for (const w of words) { if (m.length && /^\p{Ll}/u.test(w) && !dict.has(trLower(w)) && /^\p{Lu}/u.test(m[m.length - 1]) && m[m.length - 1].length + w.length <= 12) m[m.length - 1] += w; else m.push(w); } words = m; }
  // eksik Turkce harfleri sozlukle geri kazan: yalniz tek bir taninan varyant varsa
  const SUBS = { s: 'ş', c: 'ç', g: 'ğ', i: 'ı', o: 'ö', u: 'ü' };
  const restore = w => { const lw = trLower(w); if (dict.has(lw) || morphKnown(lw, dict, 2)) return w; const pos = [...lw].map((c, i) => SUBS[c] ? i : -1).filter(i => i >= 0).slice(0, 8); const hits = [];
    for (let mask = 1; mask < (1 << pos.length); mask++) { const a = [...lw]; pos.forEach((p, k) => { if (mask & (1 << k)) a[p] = SUBS[a[p]]; }); const c = a.join(''); if (dict.has(c) || morphKnown(c, dict, 2)) hits.push(c); }
    return hits.length === 1 ? (/^\p{Lu}/u.test(w) ? hits[0][0].toLocaleUpperCase('tr') + hits[0].slice(1) : hits[0]) : w; };
  words = words.map((w, i) => i >= 2 ? restore(w) : w);
  if (words.length < 3) return 0;
  const sim = (a, b) => { const x = trLower(a), y = trLower(b); return 1 - lev(x, y) / Math.max(x.length, y.length); };
  let n = 0;
  for (let i = 0; i + 2 < words.length; i++) {
    const [w1, w2, w3] = [words[i], words[i + 1], words[i + 2]]; if (w2.length < 5 || w3.length < 5) continue;
    for (const b of blocks) { if (b.type !== 'p' && b.type !== 'h') continue;
      // metin biclim (italik/kalin) parcalarina bolunmus olabilir: eslesme birlesik metinde aranir, degisiklik ilgili parcaya yazilir
      const full = b.runs.map(r => r.t).join(''), edits = [];
      const tk = [...full.matchAll(/\p{L}+/gu)];
      for (let q = 0; q + 2 < tk.length; q++) { const m = null, a = tk[q][0], c = tk[q + 1][0], d = tk[q + 2][0], off = tk[q].index;
        const s1 = full.slice(off + a.length, tk[q + 1].index), s2 = full.slice(tk[q + 1].index + c.length, tk[q + 2].index);
        if (!/^\s+$/.test(s1) || !/^[\s.·,]+$/.test(s2)) continue;
        if (!(trLower(a) === trLower(w1) || (w1.length >= 4 && trLower(a).startsWith(trLower(w1)) && a.length <= w1.length + 2)) || trLower(c) === trLower(w2) && trLower(d) === trLower(w3)) continue;
        const unk = x => !dict.has(trLower(x)) && (V.T.get(trLower(x)) || 0) <= 3 && !morphKnown(trLower(x), dict, 2);
        const s2v = sim(c, w2), s3v = sim(d, w3);
        const cOk = trLower(c) === trLower(w2);   // ikinci kelime dogru okunmus, ucuncu bozuk ("Yeniden Ketedin")
        if (!(cOk ? (unk(d) && s3v >= 0.55) : (unk(c) && unk(d) && s2v >= 0.35 && s3v >= 0.35 && (s2v + s3v) / 2 >= 0.4))) continue;   // ilk kelime aynen + iki bilinmeyen, ada yeterince benzer
        n++; st.corrected++; st.titleFixed = (st.titleFixed || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: c + ' ' + d, to: w2 + ' ' + w3, act: 'düzeltildi (kitap adı)', seviye: 'yüksek' });
        const cs = off + a.length + s1.length, ds = cs + c.length + s2.length; edits.push({ s: ds, e: ds + d.length, t: w3 }, { s: cs, e: cs + c.length, t: w2 }); if (/[.·,]/.test(s2) && s2.trim().length === 1 && /^\s+[.·,]$|^[.·,]\s+$/.test(s2)) edits.push({ s: cs + c.length, e: ds, t: ' ' }); }
      if (edits.length) { const starts = []; let acc = 0; for (const r of b.runs) { starts.push(acc); acc += r.t.length; }
        for (const e of edits.sort((x, y) => y.s - x.s)) { const k = starts.findLastIndex(z => z <= e.s); const r = b.runs[k]; if (r && e.e <= starts[k] + r.t.length) r.t = r.t.slice(0, e.s - starts[k]) + e.t + r.t.slice(e.e - starts[k]); else n--; } }
      b.text = b.runs.map(r => r.t).join(''); } }
  return n;
}
// Tarama metninde bilinen harf karismasi (goruntu gerekmez): "rı/tı" -> "n", "ın" -> "m" okunmus ("arkadaşlanndan", "çalışnğını", "olmalanna", "yaptığmı").
// Yalniz su sartlarin HEPSI saglanirsa degisir: kelime ne sozlukte ne gecerli bir cekim; tek harflik geri cevirme TEK bir taninan kelime veriyor; bir harf eksik yazilmis olma ihtimali yok; -lan/-len turemis fiili degil. Aksi halde oldugu gibi kalir.
const ISIM_EK = /^l[ae]r(?:[ıi]?m[ıi]z|[ıi]n[ıi]z|[ıi]m|[ıi])?(?:n[ıi]n|[ıi]n|nd[ae]n|nd[ae]ki|nd[ae]|d[ae]n|d[ae]|n[ıi]|n[ae]|yl[ae]|l[ae]|[ıi]|[ae])?$/;
const HARF_IKIZ = { ı: 'i', u: 'ü', o: 'ö', s: 'ş', c: 'ç', g: 'ğ' };
function ekliKelime(w, dict) {
  if (gecerliCekim(w, dict)) return true;
  for (let k = 3; k <= w.length - 3; k++) if (dict.has(w.slice(0, k)) && uyumlu(w.slice(0, k), w.slice(k)) && (ISIM_EK.test(w.slice(k)) || /^(?:n?d[ae])?(?:y[ıiuü][mz]|s[ıiuü]n(?:[ıiuü]z)?|d[ıiuü]r(?:l[ae]r)?|yd[ıiuü](?:m|n|k|l[ae]r)?|yk[ae]n|ys[ae])$/.test(w.slice(k)))) return true;
  return false;
}
function karisanHarf(w, dict) {
  if (/w/.test(w) && w.length >= 4 && !dict.has(w)) { const v = w.replace(/w/g, 'vv'); if (dict.has(v)) return v; }   // Turkcede w yok: "kuwet" -> "kuvvet"
  if (w.length === 5 && !dict.has(w) && !morphKnown(w, dict, 2) && !gecerliCekim(w, dict)) { const c = new Set(); for (let k = 1; k < 5; k++) if (w[k] === 'n' && /[bcçdfgğhjklmnprsştvyz]/.test((k === 4 ? '' : w[k + 1]) || w[k - 1])) for (const r of ['rı', 'ri', 'ru', 'rü']) { const v = w.slice(0, k) + r + w.slice(k + 1); if (dict.has(v)) c.add(v); } const [x, y] = [...c].sort((p, q) => dict.get(p) - dict.get(q)); return x && dict.get(x) < 3000 && (!y || dict.get(y) > 20 * dict.get(x) + 1000) ? x : null; }   // "aynca" -> "ayrıca"
  if (w.length < 6 || dict.has(w) || !/[nmb]/.test(w.slice(1)) || /s[ıiuü]n$/.test(w) || /l[ae]nm[ıi]$/.test(w) || gecerliCekim(w, dict) || morphKnown(w, dict, 2)) return null;
  for (let k = 3; k <= w.length - 3; k++) if (dict.has(w.slice(0, k)) && /^l[ae]n(?:$|[^nm]|m[ae]|m[ıi]ş|m[ıi]y)/.test(w.slice(k))) return null;   // yararlanacak, sinirlendi; "hastalan" da gecerli olabilir
  for (let k = 1; k <= w.length; k++) for (const c of 'aeıioöuü') if (dict.has(w.slice(0, k) + c + w.slice(k))) return null;   // "karnnı": "karnını" da olabilir
  const gurultu = v => { const r = dict.get(v); for (let i = 0; i < v.length; i++) { const c = HARF_IKIZ[v[i]]; if (!c) continue; const q = dict.get(v.slice(0, i) + c + v.slice(i + 1)); if (q !== undefined && (q + 1) * 50 < r) return true; } return false; };
  const hedef = v => { if (/[ıi]{2}/.test(v)) return false; if (dict.has(v)) return !noktasiz(v, dict) && !gurultu(v); for (let k = 3; k <= v.length - 4; k++) if (dict.has(v.slice(0, k)) && ISIM_EK.test(v.slice(k)) && uyumlu(v.slice(0, k), v.slice(k))) return true; return false; };
  let cogul = -1; for (let k = 2; k < w.length - 2 && cogul < 0; k++) if (ISIM_EK.test(w.slice(k)) && !/[bcçdfgğhjklmnprsştvyz]{3}/.test(w.slice(0, k))) cogul = k; const c = new Set();
  for (let k = 1; k < w.length; k++) { if (cogul >= 2 && k < cogul) continue;   // cogul eki saglamsa kokteki n/m'ye dokunulmaz ("sanrılara", "yakınmalarından")
    for (const r of w[k] === 'n' ? ['rı', 'ri', 'ru', 'rü', 'tı', 'ti', 'tu', 'tü'] : w[k] === 'm' ? ['ın', 'in', 'un', 'ün'] : w[k] === 'b' && k > 2 ? ['tı', 'ti'] : []) { const v = w.slice(0, k) + r + w.slice(k + 1); if (hedef(v)) c.add(v); } }
  for (let k = 1; k < w.length - 1; k++) if (w[k] === 'n' && w[k + 1] === 'n' && cogul < 0) for (const r of ['rm', 'tm']) { const v = w.slice(0, k) + r + w.slice(k + 2); if (dict.has(v)) c.add(v); }   // "gönnek" -> "görmek"
  if (c.size > 1) { const [x, y] = [...c].map(v => [dict.get(v) ?? 1e6, v]).sort((a, b) => a[0] - b[0]); return x[0] < 15000 && y[0] > 20 * x[0] + 5000 ? x[1] : null; }   // "bunlann": "bunların" cok sik, oteki aday yok denecek kadar seyrek
  return c.size === 1 ? [...c][0] : null;
}
// Belgede "rı -> n" karismasi kanitlanmissa (en az 8 kelime duzeldi) kalan kaliplar: "haklan" -> "hakları", "dogrudan" -> "doğrudan", "başansızlıklannı" (iki hata) -> "başarısızlıklarını".
function kalanKalip(w, dict) {
  if (w.length < 4) return null;
  const r = v => dict.get(v) ?? Infinity, taninan = v => { if (/[ıi]{2}/.test(v)) return false; if (dict.has(v)) return !noktasiz(v, dict); for (let k = 3; k <= v.length - 4; k++) if (r(v.slice(0, k)) < 20000 && ISIM_EK.test(v.slice(k)) && uyumlu(v.slice(0, k), v.slice(k))) return true; return false; };
  // ğ yerine g: ğ'li yazim sozlukte olmali; g'li yazim da sozlukteyse (internetten gelen aksansiz yazim) ğ'li en az 20 kat sik olmali
  if (/g/.test(w.slice(1))) { const pos = []; for (let k = 1; k < w.length; k++) if (w[k] === 'g' && /[aeıioöuülrnyâ]/.test(w[k - 1])) pos.push(k); const c = new Set();
    for (let m = 1; m < (1 << Math.min(pos.length, 4)); m++) { const a = [...w]; pos.slice(0, 4).forEach((p, i) => { if (m >> i & 1) a[p] = 'ğ'; }); const v = a.join(''); if (dict.has(v) || gecerliCekim(v, dict)) c.add(v); }
    if (c.size === 1) { const v = [...c][0]; if (dict.has(w) ? (r(v) + 5) * 20 < r(w) : r(v) < 20000 || (!ekliKelime(w, dict) && !morphKnown(w, dict, 2))) return v; } }
  if (dict.has(w) || w.length < 6 || morphKnown(w, dict, 2)) return null;
  const m = w.match(/^(.{2,}l)(an|en)$/); if (m) { const v = m[1] + (m[2] === 'an' ? 'arı' : 'eri'), g = m[1] + m[2]; const fiil = Math.min(...['dı', 'di', 'ma', 'me', 'mak', 'mek', 'mış', 'miş', 'an', 'en', 'ır', 'ir', 'ıyor', 'iyor', 'mıştır', 'miştir', 'acak', 'ecek'].map(x => r(g + x))); 
    for (let k = 1; k < w.length - 3; k++) if (w[k] === 'n') for (const x of ['rı', 'ri', 'tı', 'ti']) { const y = w.slice(0, k) + x + w.slice(k + 1); if (dict.has(y)) return r(y) * 3 < r(v) ? y : null; }   // "çıkanlan" = "çıkarılan"
    return r(v) < 40000 && r(v) < fiil ? v : null; }   // "yayınlan": "yayınlandı" da var ama "yayınları" daha sik
  if (ekliKelime(w, dict) || w.length < 8 || /mm$/.test(w) || /.{3}l[ae]n(?:$|[^nm]|m[ae]|m[ıi]ş|m[ıi]y)/.test(w)) return null;   // "esinlenme": -len turemis fiil
  // iki hata birden: iki degisiklik sonunda TEK taninan kelime
  const adim = v => { const o = []; for (let k = 1; k < v.length; k++) { const y = x => o.push(v.slice(0, k) + x + v.slice(k + 1)); if (v[k] === 'n') { ['rı', 'ri', 'tı', 'ti', 'ru', 'rü'].forEach(y); if (v[k + 1] === 'n') o.push(v.slice(0, k) + 'rm' + v.slice(k + 2)); } else if (v[k] === 'm') ['ın', 'in'].forEach(y); else if (v[k] === 'b' && k > 2) y('tı'); else if (v[k] === 'g') y('ğ'); } return o; };
  const c = new Set(); for (const a of adim(w)) for (const b of adim(a)) if (b !== w && taninan(b)) c.add(b);
  return c.size === 1 ? [...c][0] : null;
}
function kalanKalipPass(str, dict, st, page, memo) {
  str = str.replace(/(?<!\p{L})(\p{L}{4,}) (l[ae])(?!\p{L})/gu, (m, a, b) => { const v = trLower(a + b); if (!dict.has(v) || trLower(a) === 'ya') return m; st.merged++; if (st.report && st.report.length < 6000) st.report.push({ page, from: m, to: a + b, act: 'birleştirildi (ek tek başına yazılmaz)', seviye: 'yüksek' }); return a + b; });
  return str.replace(/(?<![\p{L}\p{N}'’\-\u00AD\uFFFD])\p{L}\p{Ll}{3,}(?![\p{L}\p{N}\-\u00AD\uFFFD])/gu, w => { if (!memo.has(w)) { const lw = trLower(w); let v = kalanKalip(lw, dict); if (v && lw[0] !== w[0]) v = v[0].toLocaleUpperCase('tr') + v.slice(1); memo.set(w, v); } const v = memo.get(w); if (!v) return w;
    st.corrected++; if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: v, act: 'karışan harf düzeltildi (belgede kanıtlı kalıp)', seviye: 'yüksek' }); return v; });
}
function karisanHarfPass(str, dict, st, page, memo) {
  return str.replace(/(?<![\p{L}\p{N}'’\-\u00AD\uFFFD])\p{L}\p{Ll}{3,}(?![\p{L}\p{N}\-\u00AD\uFFFD])/gu, w => { if (!memo.has(w)) { const lw = trLower(w); let v = karisanHarf(lw, dict); if (v && lw[0] !== w[0]) v = v[0].toLocaleUpperCase('tr') + v.slice(1); memo.set(w, v); } const v = memo.get(w); if (!v) return w;
    st.corrected++; if (st.report && st.report.length < 6000) st.report.push({ page, from: w, to: v, act: 'karışan harf düzeltildi (rı/tı→n, ın→m; tek aday)', seviye: 'yüksek' }); return v; });
}
// ---- Bosluk hatalari (yalniz sozluk; harf eklenmez/silinmez)
// Taninan kelime: sozluk, gecerli cekim, unsuz yumusamasi ("yeteneğimizi" <- yetenek), "-mekteyiz"
const EK_DIZI = (() => { const S = new Set(), kalin = { A: 'ae', I: 'ıiuü', D: 'dt', C: 'cç', G: 'kğ' };
  for (const k of 'lAr Im m In n ImIz mIz InIz nIz I sI A yA nA DA DAn ndA ndAn nI nIn yI yIm yIz ylA lA CA ncA ki kiler lI sIz lIG cI çI lAn lAş lAt lAştIr lAndIr mA mI mAz mAm mAyIz yor Iyor DI mIş sA Ar Ir r AcAG yAcAG Abil yAbil AmA yAmA An yAn DIG mAk Ip yIp ArAk yArAk IncA yIncA ken mAlI Iş yIş Il DIr t It Iz k sInIz sIn DIkçA IcI yIcI ydI ymIş ysA yken Iver Ar Ur sInlAr yIn yInIz In IyordI mAksIzIn mAdAn GIl gil gen sAl CIk CAsInA dIr lArI InI ImI IndA IndAn sInI sInA sIndA sIndAn sInIn'.split(' ')) { let L = ['']; for (const c of k) { const y = []; for (const p of L) for (const q of kalin[c] || c) y.push(p + q); L = y; } for (const x of L) S.add(x); } return S; })();
function ekZinciri(r) { const n = r.length, ok = new Uint8Array(n + 1); ok[0] = 1; for (let i = 0; i < n; i++) if (ok[i]) for (let z = i + 1; z <= Math.min(n, i + 9); z++) if (EK_DIZI.has(r.slice(i, z))) ok[z] = 1; return !!ok[n]; }
// kok + ek dizisi olarak okunabiliyor mu (genis tutulur: okunabilen kelime BOLUNMEZ). fiil: kok yalniz "-mak/-mek" ile sozlukte
function ekliOkunur(w, dict, fiil = false) {
  for (let k = w.length; k >= 2; k--) { const a = w.slice(0, k), r = w.slice(k), y = { ğ: 'k', b: 'p', c: 'ç', d: 't' }[a[k - 1]], K = y ? [a, a.slice(0, -1) + y] : [a]; if (r && !ekZinciri(r)) continue;
    if (K.some(x => dict.has(x + 'mak') || dict.has(x + 'mek'))) return true; if (/[aeıiuü]$/.test(a) === false && /^[ıiuü]?yor/.test(r) && ['a', 'e'].some(v => dict.has(a + v + (v === 'a' ? 'mak' : 'mek')))) return true;
    if (!fiil && k >= 3 && K.some(x => dict.has(x) && (x.length > 3 || dict.get(x) < 8000))) return true; }
  return false;
}
// unsuz yumusamasi + uyumlu ek: "yeteneğimizi" <- yetenek
function yumusakKok(w, dict) { for (let k = 4; k < w.length; k++) { const c = { ğ: 'k', b: 'p', c: 'ç', d: 't' }[w[k - 1]]; if (c && dict.get(w.slice(0, k - 1) + c) < 20000 && /^[ıiuü]/.test(w.slice(k)) && uyumlu(w.slice(0, k), w.slice(k)) && ekZinciri(w.slice(k))) return true; } return false; }
function saglamKelime(w, dict) { return dict.has(w) || gecerliCekim(w, dict) || ekliKelime(w, dict) || morphKnown(w, dict, 2) || (w.length >= 5 && ekliOkunur(w, dict)); }
// Bolunmus kelime: "olabilirsi n iz", "ka rışı mı", "n e", "da ha". Parcalardan biri tek basina kelime olmamali, birlesik hali sozlukte olmali; en uzun birlesme alinir
function parcaBirlestir(blocks, dict, V, st) {
  let say = 0; const tek = w => w.length === 1 && w !== 'o', bozuk = w => tek(w) || (!saglamKelime(w, dict) && !genisVar(w, dict) && (V.T.get(w) || 0) < 3);
  for (const b of blocks) { if ((b.type !== 'p' && b.type !== 'h') || !b.runs || b.verse) continue; const t = b.runs.map(r => r.t).join(''), W = [...t.matchAll(/\p{L}+/gu)].map(m => ({ w: m[0], l: trLower(m[0]), o: m.index, z: m.index + m[0].length })), E = [];
    for (let i = 0; i < W.length; i++) { for (let n = 10; n >= 2; n--) { const P = W.slice(i, i + n); if (n > 4 && !P.every(x => x.w.length <= 2)) continue; if (P.length < n || P.some((x, k) => k && (t.slice(P[k - 1].z, x.o) !== ' ' || !/^\p{Ll}+$/u.test(x.w))) || /[\p{L}\d'’.\-\u00AD]/u.test(t[P[0].o - 1] || '') || /['’\-\u00AD\d]/.test(t[P[n - 1].z] || '')) continue;
        const l = P.map(x => x.l), ab = l.join(''), r = dict.get(ab) ?? (ab.length >= 7 && l[0] !== 'a' && l[0] !== 'o' && genisVar(ab, dict) ? 39999 : undefined); if (r === undefined) continue; const daha = n === 2 && (!i || W[i - 1].l !== 'daha') && l[0] === 'da' && l[1] === 'ha' && /^ \p{Ll}/u.test(t.slice(P[1].z)) && !/^[^.?!]{0,60}? ha(?!\p{L})/u.test(t.slice(P[1].z));
        if (!daha) { if (!l.some(bozuk) || (ab.length < 4 ? !(r < 1000 && l.some(tek)) : r > 40000)) continue; const s1 = W[i + n], bit = s1 && t.slice(P[n - 1].z, s1.o) === ' ' ? s1.l : '', on = l.slice(0, -1).join(''), bas = l.slice(1).join(''), o1 = W[i - 1]; if (n === 2 && l.some(tek)) { const q = l.find(x => !tek(x)); if (q && dict.has(q) && dict.get(q) < 3000) continue; if (!q && ab.length < 3 && r > 60) continue; } if (n > 2 && tek(l[n - 1]) && dict.has(on) && dict.get(on) * 10 < r) continue; if (n > 2 && dict.has(bas) && dict.has(l[0]) && dict.get(bas) * 10 < r) continue; const o0 = o1 && t.slice(o1.z, P[0].o) === ' ' ? o1.l : ''; if ((bit && (tek(bit) || (l.some(tek) && bit.length < 3 && bozuk(bit)))) || (o0 && tek(o0)) || /[\/@]/.test(t.slice(P[n - 1].z, P[n - 1].z + 2))) continue; if (tek(l[n - 1]) && bit && dict.has(on) && dict.has(l[n - 1] + bit)) continue; if (![o1 && o1.l, bit || (s1 && s1.l)].some(x => x && x.length > 2 && saglamKelime(x, dict))) continue; if (CLITIC.has(l[n - 1]) && !(/^m[ıiuü]$/.test(l[n - 1]) && /^d[ae]$/.test(bit) && n > 2) && (n === 2 || saglamKelime(l.slice(0, -1).join(''), dict))) continue; if (n > 2 && !l.some(tek) && l.filter(bozuk).length < 1) continue; if ((V.BG.get(l[0] + ' ' + l[1]) || 0) >= 3 && !l.some(tek)) continue; }
        E.push([P[0].o, P[n - 1].z, P.map(x => x.w).join('')]); say++; st.merged = (st.merged || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: P.map(x => x.w).join(' '), to: P.map(x => x.w).join(''), act: 'birleştirildi (kelime parçaları)', seviye: 'yüksek' }); i += n - 1; break; } }
    if (E.length) { applyEdits(b.runs, E); b.text = b.runs.map(r => r.t).join(''); } }
  return say;
}
// Yapisik kelimeler: "tepkigöstermeliyiz". Taninmayan kelime, TEK bir sekilde 2-4 saglam kelimeye ayriliyorsa ayrilir
function yapisikAyir(blocks, dict, V, st) {
  const memo = new Map(); let say = 0, bas = p => p.length >= 4 && (dict.has(p) ? dict.get(p) < (p.length > 4 ? 45000 : 6000) : p.length >= 7 && saglamKelime(p, dict));
  const coz = w => { if (memo.has(w)) return memo.get(w); let out = null; if (!saglamKelime(w, dict) && !genisVar(w, dict) && (V.T.get(w) || 0) <= 1) { const Y = [], git = (o, p) => { if (Y.length > 8) return; if (o === w.length) { if (p.length > 1) Y.push(p); return; } if (p.length >= 4) return; for (let z = o + 4; z <= w.length; z++) if ((z === w.length || w.length - z >= 4) && bas(w.slice(o, z))) git(z, [...p, w.slice(o, z)]); }; git(0, []);
      const net = Y.filter(p => p.every(x => dict.has(x) || (x.length >= 8 && yumusakKok(x, dict)))), S = net.length ? net : Y, en = Math.min(...S.map(p => p.length)), A = S.filter(p => p.length === en); const hal = p => (p.length >= 6 && /(?:[dt][ae]n?|[dt][ae]ki|[ae]rak|[ae]rek|[ıiuü]p|y[ıiuü]|n[ıiuü]n)$/.test(p) && !dict.has(p + 'mak') && !dict.has(p + 'mek')) || ['olarak', 'veya', 'kadar', 'gibi', 'daha', 'falan', 'eğer', 'hiçbir', 'biraz', 'için', 'böyle'].includes(p), fiil = p => p.length >= 7 && ekliOkunur(p, dict, true);
      const B = A.filter(p => !p.slice(1).some(x => SUFFIX_ONLY.has(x) || SFX_PART.has(x) || SFXSET.has(x) || ekZinciri(x)) && (p.slice(0, -1).some(hal) || ['olarak', 'veya', 'kadar', 'gibi', 'falan', 'için'].includes(p[p.length - 1]) || (fiil(p[p.length - 1]) && p.slice(0, -1).every(x => (dict.get(x) ?? 1e9) < (x.length >= 7 ? 45000 : 20000) || (x.length >= 8 && yumusakKok(x, dict))) && !(/[ıiuü]$/.test(p[0]) && /^ver/.test(p[1]))))); if (A.length === 1 && B.length === 1) out = B[0]; } memo.set(w, out); return out; };
  for (const b of blocks) { if (b.type !== 'p' || !b.runs) continue; const t = b.runs.map(r => r.t).join(''), E = [];
    for (const m of t.matchAll(/(?<![\p{L}\d'’\-\u00AD.@\/])\p{L}?\p{Ll}{9,}(?![\p{L}\d'’\-\u00AD@\/])/gu)) { const p = coz(trLower(m[0])); if (!p) continue; let o = 0; const y = p.map(x => { const q = m[0].slice(o, o + x.length); o += x.length; return q; }).join(' '); E.push([m.index, m.index + m[0].length, y]); say++; st.spaced = (st.spaced || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: m[0], to: y, act: 'boşluk eklendi (tek geçerli bölünme)', seviye: 'yüksek' }); }
    if (E.length) { applyEdits(b.runs, E); b.text = b.runs.map(r => r.t).join(''); } }
  return say;
}
// "fi" birlesik harfi "fı" okunmus ("fıkri"); buyuk harfli satirda Ğ/İ/I ("ÖGRENMEKLE", "AKiLLi"). Kelime taninmiyor, duzeltilmisi taniniyorsa
function buyukFi(blocks, dict, st) {
  let say = 0; for (const b of blocks) { if ((b.type !== 'p' && b.type !== 'h') || !b.runs) continue; const t = b.runs.map(r => r.t).join(''), H = t.match(/\p{L}/gu) || [], kap = H.length >= 8 && H.filter(c => /\p{Lu}|[iıl]/u.test(c)).length >= 0.95 * H.length && H.filter(c => /\p{Lu}/u.test(c)).length >= 0.7 * H.length, E = [];
    for (const m of t.matchAll(/(?<!\p{L})\p{L}{4,}(?!\p{L})/gu)) { const w = trLower(m[0]); let y = null;
      if (/^\p{L}?\p{Ll}+$/u.test(m[0]) && w.includes('fı') && !dict.has(w) && !(w.endsWith('fı') && dict.has(w.slice(0, -1)))) { const v = w.replace(/fı/g, 'fi'); if (dict.has(v)) y = /^\p{Lu}/u.test(m[0]) ? m[0][0] + v.slice(1) : v; }
      else if (kap && /^[\p{Lu}iıl]+$/u.test(m[0]) && /\p{Lu}.*\p{Lu}/u.test(m[0])) { const C = new Set([w]); for (const [re, k] of [[/g/g, 'ğ'], [/[iı]/g, null]]) for (const c of [...C]) { const yer = [...c.matchAll(re)].map(x => x.index); if (yer.length > 5) continue; for (let q = 1; q < 1 << yer.length; q++) { const a = [...c]; yer.forEach((p, j) => { if (q >> j & 1) a[p] = k || (a[p] === 'i' ? 'ı' : 'i'); }); C.add(a.join('')); } }
        const kucuk = /[iıl]/.test(m[0]), r0 = dict.get(w), A = [...C].filter(x => x !== w && dict.has(x) && (kucuk || !/[iı]/.test(w) || [...x].every((c, i) => c === w[i] || w[i] === 'g'))).sort((p, q) => dict.get(p) - dict.get(q)), B = A.length ? A : r0 === undefined && !kucuk ? [...C].filter(x => x !== w && /ğ/.test(x) && !saglamKelime(w, dict) && saglamKelime(x, dict) && [...x].every((c, i) => c === w[i] || w[i] === 'g')) : [];
        if (B.length && (r0 === undefined || dict.get(B[0]) * 20 < r0) && (B.length === 1 || (dict.has(B[0]) && dict.get(B[0]) * 20 < dict.get(B[1])))) y = B[0].toLocaleUpperCase('tr'); else if (kucuk && r0 !== undefined) y = w.toLocaleUpperCase('tr'); }
      if (y && y !== m[0]) { E.push([m.index, m.index + m[0].length, y]); say++; st.corrected = (st.corrected || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: m[0], to: y, act: 'düzeltildi (fı/fi, büyük harfte Ğ/İ/I)', seviye: 'yüksek' }); } }
    if (E.length) { applyEdits(b.runs, E); b.text = b.runs.map(r => r.t).join(''); } }
  return say;
}
// Son gecis: tekrar eden OCR harf kaliplari. Kelime taninmiyorsa ve bilinen kaliplardan (en cok iki yerde) TEK taninan kelime cikiyorsa duzeltilir; komsu kelime Turkce olmali (yabanci alinti korunur)
const KALIP_IC = [['J', 'l'], ['J', 'f'], ['T', 'ı'], ['O', 'ğ'], ['Q', 'ğ'], ['Ü', 'il'], ['İ', 'i'], ['I', 'ı'], ['\\', 'l'], ['1', 'l'], ['1', 'ı']];
const KALIP_KUCUK = [['b', 'tı'], ['b', 'lı'], ['h', 'lı'], ['n', 'rı'], ['n', 'ri'], ['n', 'tı'], ['m', 'ın'], ['m', 'in'], ['tt', 'tı'], ['ıı', 'n']];
const KALIP_GENIS = [['rn', 'm'], ['i', 'l'], ['l', 'i'], ['e', 'c'], ['ii', 'ü'], ['li', 'h'], ['h', 'li'], ['ı', 'l']];   // yalniz genis sozlukle: "beslernem", "hastaianma", "ineinmek"
function kesinKelime(w, dict) { return dict.has(w) || gecerliCekim(w, dict) || ekliKelime(w, dict); }
function kalanHarf(blocks, dict, V, st) {
  let say = 0; const memo = new Map(), tr = /^[a-zçğıöşüâîû]+$/;
  const bas = (o, y) => /^\p{Lu}/u.test(o) ? y[0].toLocaleUpperCase('tr') + y.slice(1) : y;
  const kirik = v => { const u = v.match(/[aeıioöuü]/g) || []; let n = 0; for (let k = 1; k < u.length; k++) if (/[eiöü]/.test(u[k]) !== /[eiöü]/.test(u[k - 1])) n++; return n; };   // unlu uyumu kirigi: duzeltme bunu azaltmali
  // tek karsilik; birden coksa yalniz biri siklik sozlugunde (ya da kitapta) ise o
  const sec = Y => { const L = [...Y]; if (L.length <= 1) return L[0] || null; const S = L.filter(v => (dict.get(v) ?? 1e9) < 45000 || (V.T.get(v) || 0) >= 2); return S.length === 1 ? S[0] : null; };
  const sikKok = (v, w) => { let son = -1; for (let k = 0; k < v.length; k++) if (v[k] !== w[k]) son = k; for (let k = Math.max(5, son + 1); k <= v.length; k++) if ((dict.get(v.slice(0, k)) ?? 1e9) < 8000) return true; return false; };   // degisen harfleri iceren kok sik bir kelime: "karsılaştırıldınız" (karşı)
  const kanit = v => (dict.get(v) ?? 1e9) < 45000 || (v.length >= 6 && genisVar(v, dict)) || (V.T.get(v) || 0) >= 1 && kesinKelime(v, dict);   // sozlukte ya da kitapta baska yerde dogru yazilmis
  const terim = w => { for (let k = w.length - 1; k >= 5; k--) { const a = w.slice(0, k); if ((V.T.get(a) || 0) >= 3 && !dict.has(a) && !genisVar(a, dict)) return true; } return false; };   // kitabin kendi terimi + ek: "eristik" -> "eristikten"
  const coz = w0 => { const w = trLower(w0), ic = w0.slice(1);
    if (/^I\p{Ll}{3,}$/u.test(w0)) { const v = 'i' + w0.slice(1); if (kesinKelime(w, dict)) return null; if (kesinKelime(v, dict) || genisVar(v, dict)) return 'İ' + w0.slice(1); const y = coz(v); return y ? bas(w0, y) : null; }   // "Içinde" -> "İçinde"
    if (/[JTOQÜİI\\1]/.test(ic) && /\p{Ll}/u.test(ic) && !/^\p{Lu}{2}/u.test(w0) && w0.length >= 5 && ic.replace(/[\p{Ll}]/gu, '').length <= 2) {   // kucuk harfler arasinda tek basina buyuk harf / isaret: "eJyerişli", "bu\\unur"
      let C = [w0[0].toLocaleLowerCase('tr') + ic]; for (let q = 0; q < 2; q++) C = C.flatMap(c => { const k = c.search(/[JTOQÜİI\\1]/); return k < 0 ? [c] : KALIP_IC.filter(x => x[0] === c[k]).map(x => c.slice(0, k) + x[1] + c.slice(k + 1)); });
      const Y = new Set(C.filter(c => tr.test(c) && kesinKelime(c, dict))); if (!Y.size) for (const c of C) if (tr.test(c)) for (let k = 1; k < c.length; k++) if (c[k] === 'n') for (const r of ['rı', 'ri']) { const v = c.slice(0, k) + r + c.slice(k + 1); if (kanit(v)) Y.add(v); }
      return Y.size === 1 && (!/1/.test(ic) || kanit([...Y][0])) ? bas(w0, [...Y][0]) : null; }
    if (!/^\p{Ll}+$/u.test(w0) || w.length < 5 || !tr.test(w) || kesinKelime(w, dict) || genisVar(w, dict) || terim(w) || (V.T.get(w) || 0) > 3 || NISBE.has(w)) return null;
    if (/[dt][ıiuü]g[ıiuü]/.test(w)) { const v = w.replace(/([dt][ıiuü])g(?=[ıiuü])/g, '$1ğ'); if (kesinKelime(v, dict)) return v; }   // "olmadıgı" -> "olmadığı"
    const sonL = v => { if (dict.has(v) || v.length !== w.length) return false; let k = 0; while (v[k] === w[k]) k++; return v[k] === 'l' && k >= w.length - 2 && !(/[^aeıioöuü]/.test(w[k - 1]) && /[ae]/.test(w[k + 1] || '')); };   // kelime sonunda i -> l yalniz genis sozlukle kanitlanmaz: "acemii", "düşüncei" ("korkunuzia" -> "-la" eki haric)
    if (dict.genis && w.length >= 5) { const F = { s: 'ş', c: 'ç', g: 'ğ', o: 'ö', u: 'ü', i: 'ı', 'ı': 'i' }, yer = []; for (let k = 0; k < w.length; k++) if (F[w[k]]) yer.push(k);   // noktalari dusmus: "görmedigini" -> "görmediğini"; en cok uc harf, tek karsilik
      if (yer.length <= 12) { const Y = new Set(), dene = (a, j, f) => { if (f) { const v = a.join(''); if (kanit(v) && !(f === 1 && v.endsWith('ı') && w.endsWith('i') && !((dict.get(v) ?? 1e9) < 45000 || /(?:[dt]|lar|[aıou][sn])ı$/.test(v))) && ((V.T.get(v) || 0) >= 1 || kirik(v) < kirik(w) || sikKok(v, w))) Y.add(v); } if (f < 3) for (let q = j; q < yer.length; q++) { const k = yer[q], c = a[k]; a[k] = F[c]; dene(a, q + 1, f + 1); a[k] = c; } }; dene([...w], 0, 0); if (Y.size) return sec(Y); }
      // i/ı/l karismasi birden cok yerde: "glderslnlz", "endlşelenlyorsunuz"; q = g/ğ
      let C = [w]; for (let k = 0, n = 0; k < w.length; k++) { const y = 'iıl'.includes(w[k]) ? 'iıl' : w[k] === 'q' ? 'gğ' : ''; if (!y) continue; if (++n > 8) { C = []; break; } C = C.flatMap(c => [...y].map(z => c.slice(0, k) + z + c.slice(k + 1))); }
      const har = [...w].sort().join(''), Z = new Set(C.filter(v => v !== w && [...v].sort().join('') !== har && kirik(v) <= kirik(w) && kanit(v) && !(v.endsWith('ı') && w.endsWith('i') && v.slice(0, -1) === w.slice(0, -1)))); if (Z.size) { const y = sec(Z); if (y) return sonL(y) ? null : y; } }
    // ı/i: ekte unlu uyumu bozuk ("çıkti", "arkadaşlarımiz"). Ilk ek unlusu degisecekse sozluk sarttir ("saati" gibi ince ekli alintilar korunur)
    if (/[ıi]/.test(w)) { const yer = [...w].flatMap((c, k) => c === 'ı' || c === 'i' ? [k] : []), Y = new Set(); if (yer.length <= 6) for (let q = 1; q < 1 << yer.length; q++) { const a = [...w]; let f = 0; yer.forEach((k, j) => { if (q >> j & 1) { a[k] = a[k] === 'ı' ? 'i' : 'ı'; f++; } }); if (f > 2) continue; const v = a.join(''); if (kirik(v) >= kirik(w)) continue; if (dict.has(v) ? !(v.endsWith('ı') && w.endsWith('i') && f === 1 && !/[dt]ı$/.test(v)) : (gecerliCekim(v, dict) && /l[ae]r/.test(v) && [...v].findIndex((c, k) => c !== w[k]) > v.search(/l[ae]r/))) Y.add(v); } if (Y.size === 1) return [...Y][0]; if (Y.size) return null; }
    if (w.length < 6 || (dict.genis ? false : ekliOkunur(w, dict)) || morphKnown(w, dict, 2)) return null;
    const KK = dict.genis ? [...KALIP_KUCUK, ...KALIP_GENIS] : KALIP_KUCUK, bir = L => { const Y = new Set(); for (const c of L) for (const [x, y] of KK) for (let k = c.indexOf(x, 1); k >= 0; k = c.indexOf(x, k + 1)) Y.add(c.slice(0, k) + y + c.slice(k + x.length)); return Y; };
    if (/[^aeıioöuünyz]m$|mm$/.test(w)) return null;   // "kontroldm": unlu mu dusmus (kontroldüm), "in" mi "m" okunmus belli degil
    const b1 = bir([w]), y1 = [...b1].filter(kanit); if (y1.length) { const y = sec(y1); return y && sonL(y) ? null : y; }
    const g = new Set(); for (const [x, y] of [['m', 'ın'], ['m', 'in'], ['h', 'lı']]) for (let k = w.indexOf(x, 3); k >= 0; k = w.indexOf(x, k + 1)) { const v = w.slice(0, k) + y + w.slice(k + 1); if (gecerliCekim(v, dict)) g.add(v); }   // sozlukte olmayan cekim: yalniz kelime govdesinden sonra ve iki kesin kalipta
    if (g.size) return g.size === 1 ? [...g][0] : null; if (w.length < 9) return null; const y2 = [...bir(b1)].filter(kanit); return sec(y2); };
  for (const b of blocks) { if ((b.type !== 'p' && b.type !== 'h') || !b.runs) continue; const t = b.runs.map(r => r.t).join(''), W = [...t.matchAll(/[\p{L}\\1]*\p{L}[\p{L}\\1]*/gu)], E = [];
    W.forEach((m, k) => { const w0 = m[0]; if (w0.length < 4 || /[\d@/_\-\u00AD]/.test((t[m.index - 1] || '') + (t[m.index + w0.length] || '')) || /[.][\p{L}]/u.test(t.slice(m.index + w0.length, m.index + w0.length + 2)) || /\p{L}[.]$/u.test(t.slice(0, m.index))) return;
      let y = memo.get(w0); if (y === undefined) memo.set(w0, y = coz(w0)); if (!y || y === w0) return; const kom = [W[k - 1], W[k + 1]].filter(Boolean); if (kom.length && !kom.some(x => x[0].length > 1 && saglamKelime(trLower(x[0]), dict))) return;
      E.push([m.index, m.index + w0.length, y, w0]); });
    // kelime icine dusmus nokta: "vak.it", "özellik.le"
    for (const m of t.matchAll(/(?<![\p{L}.@\/])(\p{L}?\p{Ll}+)\.(\p{Ll}{2,})(?![\p{L}.@\/])/gu)) { const a = trLower(m[1]), c = trLower(m[2]), v = a + c; const kv = v.length >= 4 && (kesinKelime(v, dict) || genisVar(v, dict)) ? m[1] + m[2] : v.length >= 7 && !kesinKelime(a, dict) ? coz(m[1] + m[2]) : null; if (kv && !(kesinKelime(c, dict) && c.length > 3) && !/\/|www|@/.test(t.slice(Math.max(0, m.index - 12), m.index))) E.push([m.index, m.index + m[0].length, kv, m[0]]); }
    // dipnotta kapanmamis koseli ayrac: "[: ... Osteologie, kemikbilim.l" -> "]"
    if (b.cls === 'fn' && (t.match(/\[/g) || []).length === (t.match(/\]/g) || []).length + 1) { const m = /(?<=[.!?'"”])\s?[lJı1I|](?=\s*$)/u.exec(t); if (m) E.push([m.index, m.index + m[0].length, ']', m[0]]); }
    if (b.cls === 'fn' && !t.includes('[') && !t.includes(']')) { const a0 = /^\s*\d{1,3}\s\((?=:)/.exec(t), m = /(?<=[.!?'"”])\s?[lJı1I|](?=\s*$)/u.exec(t); if (a0 && m && (t.match(/\(/g) || []).length === (t.match(/\)/g) || []).length + 1) E.push([a0[0].length - 1, a0[0].length, '[', '('], [m.index, m.index + m[0].length, ']', m[0]]); }
    if (!E.length) continue; E.sort((x, y) => x[0] - y[0]); const F = E.filter((e, k) => !k || e[0] >= E[k - 1][1]);
    for (const e of F) { say++; st.corrected = (st.corrected || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: e[3], to: e[2], act: 'düzeltildi (tekrar eden harf kalıbı, tek karşılık)', seviye: 'yüksek' }); }
    applyEdits(b.runs, F.map(e => e.slice(0, 3))); b.text = b.runs.map(r => r.t).join(''); }
  return say;
}
// Son denetim: gecerli yazimi TANINMAYAN bir seye ceviren duzeltme geri alinir ("bir yatkınlığınız" -> "biryatkınlığınız"); bolunmus kelimenin bitisigi gecerliyse o yazilir ("açısın dan" -> "açısından", "açınından" degil).
// Tek kelimelik goruntu duzeltmesi (kanit sayfanin kendisi), sapka farki ve Turkce disi harf disarida.
function duzeltmeDenetle(blocks, dict, V, st) {
  const ok = w => dict.has(w) || genisVar(w, dict) || kesinKelime(w, dict) || (V.T.get(w) || 0) >= 2, duz = w => w.replace(/[âîû]/g, c => ({ 'â': 'a', 'î': 'i', 'û': 'u' })[c]), harf = /^[a-zçğıöşüâîû]+(?: [a-zçğıöşüâîû]+)*$/; let say = 0;
  const By = new Map(); for (const b of blocks) if ((b.type === 'p' || b.type === 'h') && b.runs) { if (!By.has(b.page)) By.set(b.page, []); By.get(b.page).push(b); }
  for (const x of st.report || []) { if (/şüpheli|Yunanca|dipnot|Roma/.test(x.act) || !x.to) continue; const a = trLower(x.from), c = trLower(x.to), A = a.split(' '); if (a === c || !harf.test(a) || !harf.test(c) || duz(a) === duz(c)) continue;
    const bitisik = A.length > 1 ? a.replace(/ /g, '') : '', okC = bitisik === c ? w => dict.has(w) || genisVar(w, dict) || kesinKelime(w, dict) : ok;   // yalniz birlestirilmisse kitapta ayni bitisik hatanin tekrari kanit degildir
    if (c.split(' ').every(okC) || !A.every(ok)) continue;
    let y = null; if (bitisik && bitisik !== c && (dict.has(bitisik) || genisVar(bitisik, dict))) y = x.from.replace(/ /g, ''); else if (!/görüntü/.test(x.act) && A.every(w => w.length >= 3) && A.some(w => w.length >= 8)) y = x.from;   // iki kisa parca ("hatırla manin") bolunmus kelime olabilir
    if (!y) continue;
    const re = new RegExp('(?<![\\p{L}\\d])' + x.to + '(?![\\p{L}\\d])', 'gu'), Y = []; for (const b of By.get(x.page) || []) for (const m of b.runs.map(r => r.t).join('').matchAll(re)) Y.push([b, m.index]); if (Y.length !== 1) continue;   // yeri belirsizse dokunulmaz
    const [b, o] = Y[0]; applyEdits(b.runs, [[o, o + x.to.length, y]]); b.text = b.runs.map(r => r.t).join(''); say++; x.denetim = y === x.from ? 'geri alındı' : 'bitişik yazıma çevrildi'; x.act += '; son denetimde ' + x.denetim + ' ("' + x.to + '" tanınmıyor)'; x.to = y; }
  return say;
}
// Her duzeltmenin kaynagi ve sonucun hangi sozlukte bulundugu (gunlukte gorunur)
function duzeltmeKaynak(x, dict) {
  if (x.kaynak) return x; if (/şüpheli/.test(x.act)) return { ...x, kaynak: 'sözlük' }; const a = x.act || '', W = trLower(x.to || '').match(/\p{L}+/gu) || [];
  const yontem = /görüntü/.test(a) ? 'sayfa görüntüsü (OCR)' : /dipnot/.test(a) ? 'dipnot sırası' : /Roma/.test(a) ? 'başlık dizisi' : /kitap adı/.test(a) ? 'kitap adı' : /noktalama|virgül|tire/.test(a) ? 'noktalama kuralı' : /kitapta/.test(a) ? 'kitabın kendi yazımı' : /karışan harf|harf kalıbı|rakam|n→rı|fı\/fi/.test(a) ? 'harf kalıbı' : /birleştirildi|boşluk/.test(a) ? 'kelime sınırı' : 'yazım kuralı';
  const son = /şüpheli/.test(a) || !dict || !W.length ? '' : W.every(w => dict.has(w)) ? 'sıklık sözlüğü' : W.every(w => dict.has(w) || genisVar(w, dict)) ? 'geniş sözlük' : W.every(w => dict.has(w) || kesinKelime(w, dict)) ? 'kök + ek' : 'sonuç sözlükte yok';
  return { ...x, kaynak: yontem + (son ? ' + ' + son : '') };
}
// Iki satira bolunmus buyuk harfli soru basligi: satirlar farkli hizalandigi icin ayri paragraf (biri ortali, biri alinti) olmustu. Ilk satir noktalamasiz, ikincisi "?" ile bitiyorsa tek basliktir
function buyukBaslikBirlestir(blocks) {
  const kap = b => b && b.type === 'p' && b.runs && !b.verse && b.text.trim().length <= 90 && (b.text.match(/\p{L}/gu) || []).length >= 8 && (b.text.match(/\p{Lu}/gu) || []).length >= 0.85 * b.text.match(/\p{L}/gu).length; let n = 0;
  for (let k = 0; k + 1 < blocks.length; k++) { const a = blocks[k], b = blocks[k + 1]; if (!kap(a) || !kap(b) || a.page !== b.page || !/[\p{L},]$/u.test(a.text.trim()) || !/^\p{Lu}[^.!?]*\?$/u.test(b.text.trim()) || kap(blocks[k - 1]) || kap(blocks[k + 2])) continue;
    a.runs.push({ ...a.runs[a.runs.length - 1], t: ' ', link: undefined }, ...b.runs); a.text = a.runs.map(r => r.t).join(''); a.type = 'h'; a.lvl = 3; a.cls = ''; delete a.lines; blocks.splice(k + 1, 1); n++; }
  return n;
}
function repairBlocks(blocks, mode, dict, nfd, title) {
  const st = { merged: 0, corrected: 0, camel: 0, samples: [], report: [], nfd: !!nfd };
  repairOff(blocks, dict, st);
  const apply = (fn) => { for (const b of blocks) { if (b.type !== 'p' && b.type !== 'h') continue;
    // Kelime iki parcaya (run) bolunmus olabilir: "gelmi|yordu". Parca, kelime sanilip duzeltilmez ("gelmi" -> "gelini" = "geliniyordu": anlam degisir). Komsu parcayla harf harfe bitisen bas/son oldugu gibi kalir.
    // Bicimi ayni olan komsu parcalarda kelime once tek parcada toplanir (butun kelime olarak degerlendirilir); bicim farkliysa parca korunur.
    for (let i = 0; i + 1 < b.runs.length; i++) { const x = b.runs[i], y = b.runs[i + 1]; if (!/\p{L}\u00AD?$/u.test(x.t) || !/^\p{L}/u.test(y.t)) continue;
      if (Object.keys({ ...x, ...y }).every(k => k === 't' || x[k] === y[k])) { const m = y.t.match(/^[\p{L}\u00AD]+/u)[0]; x.t += m; y.t = y.t.slice(m.length); if (!y.t) { b.runs.splice(i + 1, 1); i--; } } }
    const L0 = /^[\p{L}\u00AD]/u, L1 = /[\p{L}\u00AD]$/u, org = b.runs.map(r => r.t);
    b.runs.forEach((r, i) => { let bas = '', son = '', t = org[i];
      if (i > 0 && L1.test(org[i - 1]) && L0.test(t)) { bas = t.match(/^[\p{L}\u00AD]+/u)[0]; t = t.slice(bas.length); }
      if (i + 1 < org.length && L0.test(org[i + 1]) && L1.test(t)) { son = t.match(/[\p{L}\u00AD]+$/u)[0]; t = t.slice(0, t.length - son.length); }
      r.t = bas + (t ? fn(t, b.page) : '') + son; });
    b.text = b.runs.map(r => r.t).join(''); } };
  let V = vocabOf(blocks);
  fixBookTitle(blocks, title, dict, V, st);
  if (dict) { parcaBirlestir(blocks, dict, V, st); V = vocabOf(blocks); }
  apply(t => mergeSplits(t, V, st));
  if (dict) { V = vocabOf(blocks); apply((t, pg) => dictMerge(t, V, dict, st, pg)); V = vocabOf(blocks); apply((t, pg) => dictFix(t, V, dict, st, pg)); const memo = new Map(); apply((t, pg) => karisanHarfPass(t, dict, st, pg, memo)); if ([...memo].filter(([w, v]) => v && /n/.test(w) && /[rt][ıiuü]/.test(v)).length >= 8) { const m2 = new Map(); apply((t, pg) => kalanKalipPass(t, dict, st, pg, m2)); } tirnakU(blocks, dict, st); V = vocabOf(blocks); yapisikAyir(blocks, dict, V, st); buyukFi(blocks, dict, st); }
  if (mode === 'full') { V = vocabOf(blocks); const fix = buildFixer(V); apply(t => correctChars(t, V, fix, st)); }
  for (const x of st.report) if (!x.seviye) x.seviye = /şüpheli/.test(x.act) ? 'şüpheli' : 'yüksek';
  return st;
}

// ---- Goruntu dogrulama: metin katmani bozuksa sayfa GORUNTUSUNDEN (bagimsiz bir OCR okuyucusu) okunan kelimeyle karsilastirilir.
// Kural: kelime sozlukte/kitapta taninmiyor VE goruntu okumasinda hic gecmiyor VE goruntu okumasinda ona cok benzeyen, taninan TEK bir kelime var -> degistir ("goruntuyle dogrulandi").
// Her iki okuyucu da gecerli ama farkli kelime veriyorsa degistirmez, supheli olarak raporlar.
// Goruntuden okunan sayfa metni guvenilir mi? En az 25 kelime ve kelimelerin >=%80'i sozlukte taninmali; degilse sayfa resim olarak kalir (tahmin yok).
function recoverScanText(txt, dict) {
  const known = w => dict.has(trLower(w)) || morphKnown(trLower(w), dict, 2);
  const words = [...String(txt).matchAll(/\p{L}{3,}/gu)].map(m => m[0]); if (words.length < 25) return null;
  if (words.filter(known).length < 0.8 * words.length) return null;
  const paras = []; let cur = '';
  const flushP = () => { const t = cur.replace(/\s+/g, ' ').trim(); if (t) paras.push(t); cur = ''; };
  for (const raw of String(txt).split('\n')) {
    const line = raw.trim(); if (!line) { flushP(); continue; }
    if (cur && /\p{L}-$/u.test(cur)) { const m = (cur.match(/(\p{L}+)-$/u) || [])[1], nx = (line.match(/^\p{L}+/u) || [''])[0];
      if (m && nx && /^\p{Ll}/u.test(nx) && known(m + nx)) { cur = cur.slice(0, -1) + line; continue; }   // satir sonu tiresi: birlesik kelime taninirsa birlestir
      cur += line; continue; }
    cur += (cur ? ' ' : '') + line;
  }
  flushP(); return paras.length ? paras : null;
}
// Baslik gibi gorunen ama govde cumlesi/cop olan satir: harf yok, ya da kucuk harfle baslayip noktalama iceren, ya da >=5 kelimelik nokta/noktalivirgulle biten (buyuk harfli baslik degil) satir. Metin silinmez; paragraf olarak kalir.
function bodyLike(s) {
  const x = s.trim(); if (!/\p{L}/u.test(x)) return true;
  if (x === x.toLocaleUpperCase('tr')) return false;
  const words = x.split(/\s+/).length;
  if (/^\p{Ll}/u.test(x) && /[.;,]/.test(x)) return true;
  if (words >= 5 && /[.;]\s*\d*$/.test(x)) return true;
  return false;
}
// Harf yerine okunan rakam ("D0ŞM0Ş" -> "DÜŞMÜŞ", "b1ldi" -> "bildi"): rakamlar yalniz harf arasindaysa ve sozlukte taninan TEK kelime olusuyorsa duzeltilir.
function fixDigitInWord(blocks, dict, st) {
  const MAP = { '0': ['o', 'ö', 'ü', 'u', 'ğ', 'g', 'ç', 'c'], '1': ['i', 'ı', 'l'], '5': ['s', 'ş'], '8': ['b', 's'] };
  const known = w => dict.has(w) || morphKnown(w, dict, 2);
  let n = 0;
  for (const b of blocks) { if ((b.type !== 'p' && b.type !== 'h') || !b.runs) continue; let ch = false;
    for (const r of b.runs) r.t = r.t.replace(/\p{L}+(?:[0158]+\p{L}+)+/gu, w0 => {
      const w = trLower(w0); if (w.length < 4 || known(w)) return w0;
      let cands = [''], bad = false;
      for (const c of w) { if (MAP[c]) { const nx = []; for (const p of cands) for (const o of MAP[c]) nx.push(p + o); cands = nx; if (cands.length > 64) { bad = true; break; } } else cands = cands.map(p => p + c); }
      if (bad) return w0; const ok = cands.filter(known); if (ok.length !== 1) return w0;
      const up = w0.replace(/[0158]/g, '').toLocaleUpperCase('tr') === w0.replace(/[0158]/g, ''), t = ok[0];
      const out = up ? t.toLocaleUpperCase('tr') : /^\p{Lu}/u.test(w0) ? t[0].toLocaleUpperCase('tr') + t.slice(1) : t;
      ch = true; n++; st.corrected = (st.corrected || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: w0, to: out, act: 'düzeltildi (harf yerine rakam okunmuştu)', seviye: 'yüksek' }); return out; });
    if (ch) b.text = b.runs.map(r => r.t).join(''); }
  return n;
}
// Karisan harf sinifi (ClearScan/OCR yazi tipi hatasi): i-ı-l-1-I ve g-q-ğ-9. Sozlukte olmayan kelimede bu siniflardaki harfler birbirinin yerine konunca SOZLUKTE TANINAN TEK kelime cikiyorsa duzeltilir ("qeçtlnlz" -> "geçtiniz" degil, tek aday yoksa dokunulmaz). Ozel isim (buyuk harfle baslayan) ve kisa kelimeler hari.
const NISBE = new Set(['kasti', 'asli', 'cebri', 'nakli', 'fikri', 'lafzi', 'hissi', 'şekli', 'zihni', 'ırki', 'cezai', 'ahlaki', 'nakdi', 'kalbi', 'kavmi', 'kati', 'hukuki', 'mali', 'tarihi', 'dahili', 'harici']);   // sonu -i ile gecerli kelimeler: "-ı" yapilmaz
function fixConfusableClass(blocks, dict, st) {
  const CLS = { i: 'iıl1', 'ı': 'iıl1', l: 'iıl1', '1': 'iıl1şç', I: 'iıl1', 'İ': 'iıl1', g: 'gqğ9', q: 'gqğ9', 'ğ': 'gqğ9', '9': 'gqğ9', '8': 'ğ8g', '6': 'ğ6g' };
  const V = vocabOf(blocks), hiat = x => (x.match(/[aeıioöuüâî]{2}/g) || []).length, known = w => dict.has(w), knownV = (x, w) => dict.has(x) || (/[\d|]/.test(w) && (V.T.get(x) || 0) >= 1) || (/[\d]/.test(w) && x.length >= 6 && morphKnown(x, dict, 3, 0, true)) ; let n = 0;   // yalniz tam sozluk kelimesi ya da kitapta >=2 kez dogru yazilmis kelime; yeni 'ie/ia' gibi unlu yigilmasi yok
  const memo = new Map();
  const solve = w0 => {
    const w = trLower(w0); if (memo.has(w0)) return memo.get(w0);
    let out = null;
    if (w.length >= (/\d/.test(w0) ? 4 : 5) && (!/^\p{Lu}/u.test(w0) || /[\d|]/.test(w0)) && !known(w) && !/^l[ıiuü]kl[ae]r/.test(w) && (/[\d|]/.test(w0) || ((V.T.get(w) || 0) < 3 && !morphKnown(w, dict, 3, 0, true)))) {
      const pos = []; for (let k = 0; k < w.length; k++) if (CLS[w[k]]) pos.push(k);
      if (pos.length && pos.length <= 7) { let cands = [w.split('')];
        for (const k of pos) { const nx = []; for (const c of cands) for (const alt of CLS[w[k]]) { { const d = c.slice(); d[k] = alt; nx.push(d); } } cands = nx; if (cands.length > 6000) { cands = []; break; } }
        const ok = [...new Set(cands.map(c => c.join('')))].filter(x => x !== w && knownV(x, w) && !/[1968q]/.test(x) && hiat(x) <= hiat(w) && (w.length >= 6 || !/\d/.test(w) || (dict.get(x) ?? 1e9) < 8000)); if (ok.length === 1) out = ok[0]; else if (ok.length > 1 && /\d/.test(w)) { const rk = ok.map(x => [x, dict.get(x)]).filter(p => p[1] !== undefined).sort((p, q) => p[1] - q[1]); if (rk.length && (rk.length === 1 || rk[1][1] >= 5 * rk[0][1])) out = rk[0][0]; } }
    }
    if (out && NISBE.has(w)) out = null;
    memo.set(w0, out); return out;
  };
  for (const b of blocks) { if ((b.type !== 'p' && b.type !== 'h') || !b.runs) continue;
    const joined = b.runs.map(r => r.t).join(''), edits = [];
    joined.replace(/[\p{L}\d|]+/gu, (w0, off) => { if (!/\p{L}/u.test(w0) || /^\d+$/.test(w0)) return w0; const t = solve(w0); if (!t) return w0;
      if (/^\p{L}+$/u.test(w0) && [...trLower(w0)].filter((c, i) => c !== t[i]).length >= 2) { const on = (joined.slice(0, off).match(/(\p{L}+)\s*$/u) || [])[1]; const ar = (joined.slice(off + w0.length).match(/^\s*(\p{L}+)/u) || [])[1], yab = x => !dict.has(trLower(x)) && !ekliKelime(trLower(x), dict) && !morphKnown(trLower(x), dict, 2); if (on && yab(on) && (!ar || yab(ar))) return w0; }   // "Omnis animi": yabanci dilde alinti, Turkcelestirilmez
      const up = w0.length > 1 && w0.replace(/[\d|]/g, '') === w0.replace(/[\d|]/g, '').toLocaleUpperCase('tr'), o = up ? t.toLocaleUpperCase('tr') : /^\p{Lu}/u.test(w0) ? t[0].toLocaleUpperCase('tr') + t.slice(1) : t; edits.push([off, off + w0.length, o]); n++; st.corrected = (st.corrected || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: w0, to: o, act: 'düzeltildi (karışan harf sınıfı, tek sözlük karşılığı)', seviye: 'yüksek' }); return w0; });
    if (edits.length) { applyEdits(b.runs, edits); b.text = b.runs.map(r => r.t).join(''); } }
  return n;
}
// Buyuk harfli baslikta karisan harf (ClearScan/OCR: "HAKLlLlK", "BAÖIMLILIK", "DECIŞT1RMEK", "TORO"): kelime sozlukte yoksa ve harf sinifi (I/İ/ı/l/1, Ğ/Ö/O/C/Q/G/9, Ş/S/$/5, Ü/O/0) degisince SOZLUKTE TANINAN TEK kelime cikiyorsa duzeltilir; aksi halde dokunulmaz (supheli baslik olarak raporlanir).
const SKEL_IDX = new WeakMap();
const skel = w => w.replace(/[iıl1!]/g, 'i').replace(/[ğöocqg9üu0]/g, 'g').replace(/[şs$5]/g, 's');   // karisabilen harf siniflari tek simgeye iner (I-sinifi, Ğ/Ö/O/C/Q/G/9/Ü/0, Ş/S/$/5)
function fixCapsHeadings(blocks, dict, st) {
  const known = w => dict.has(w) || morphKnown(w, dict, 2);
  let idx = SKEL_IDX.get(dict);
  if (!idx) { idx = new Map(); for (const w of dict.keys()) { if (w.length < 4 || w.length > 24) continue; const k = skel(w); const a = idx.get(k); if (a) a.push(w); else idx.set(k, [w]); } SKEL_IDX.set(dict, idx); }
  const memo = new Map(); let n = 0;
  const solve = w0 => {
    if (memo.has(w0)) return memo.get(w0);
    const w = trLower(w0); let out = null; const letters = (w0.match(/\p{L}/gu) || []).length, up = (w0.match(/\p{Lu}/gu) || []).length;
    if (letters >= 4 && up >= 0.6 * w0.length && !known(w)) {
      const c = (idx.get(skel(w)) || []).filter(x => x !== w && x.length === w.length);
      if (c.length === 1) out = c[0];
    }
    memo.set(w0, out); return out;
  };
  for (const b of blocks) { if (b.type !== 'h' || !b.runs) continue;
    const joined = b.runs.map(r => r.t).join(''), edits = [];
    joined.replace(/[\p{L}\d$!]+/gu, (w0, off) => { const r = solve(w0); if (!r) return w0; const o = r.toLocaleUpperCase('tr'); edits.push([off, off + w0.length, o]); n++; st.corrected = (st.corrected || 0) + 1; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: w0, to: o, act: 'düzeltildi (başlıkta karışan harf, sözlükte tek aday)', seviye: 'yüksek' }); return w0; });
    if (edits.length) { applyEdits(b.runs, edits); b.text = b.runs.map(r => r.t).join(''); } }
  return n;
}
// Supheli baslik: sozlukte olmayan >=4 harfli kelime, rakam/simge karisimi ya da buyuk harf icinde kucuk harf. Degistirilmez, yalniz raporlanir.
function suspectHeadings(blocks, dict) {
  const known = w => dict.has(w) || morphKnown(w, dict, 2), out = [];
  for (const b of blocks) { if (b.type !== 'h' || !b.text) continue; const why = [];
    for (const w0 of b.text.match(/[\p{L}\d$]+/gu) || []) { const w = trLower(w0), L = (w0.match(/\p{L}/gu) || []).length; if (L < 4 && !/[\d$]/.test(w0)) continue;
      if (/\p{L}/u.test(w0) && /[\d$]/.test(w0)) why.push(w0); else if (L >= 4 && !known(w) && !/^\p{Lu}\p{Ll}+$/u.test(w0)) why.push(w0); else if (/^\p{Lu}{2,}\p{Ll}+\p{Lu}+/u.test(w0)) why.push(w0); }
    if (why.length) out.push({ page: b.page, text: b.text.slice(0, 80), words: [...new Set(why)].slice(0, 6) }); }
  return out;
}
// kelime birden fazla stil parcasina (run) bolunmus olabilir ("şerna|sı"): duzeltme birlesik metinde bulunur, parcalara geri yazilir (yeni metin ilk parcaya, kalan parcalardan yalniz eski harfler silinir)
function applyEdits(runs, edits) {
  if (!edits.length) return;
  let pos = 0; const bounds = runs.map(r => { const a = pos; pos += r.t.length; return [a, pos]; });
  const res = runs.map(r => r.t.split('')); 
  for (const [s0, e0, nw] of edits) { let first = true;
    for (let k = 0; k < runs.length; k++) { const [a, b] = bounds[k], x = Math.max(a, s0), y = Math.min(b, e0); if (x >= y) continue;
      for (let c = x; c < y; c++) res[k][c - a] = ''; if (first) { res[k][x - a] = nw; first = false; } } }
  runs.forEach((r, k) => { r.t = res[k].join(''); });
}
// Sayfa goruntusu okumasi ile PDF metin katmani, SIRA koruyarak hizalanir (yari-genel duzenleme uzakligi: OCR basi/sonu serbest, esit kelime 0, benzer kelime degisimi 1, ekleme/silme 1).
// Bir PDF kelimesi, goruntudeki karsiligiyla birebir ayni degil ama harf olarak benzer (ilk harf ya da son 2 harf ayni, fark <= %60) ve karsiligi SOZLUKTE taninan kelimeyse
// (harf KAYBI yok: karsilik en cok 1 harf kisa, en cok 3 harf uzun olabilir; yapisik kelimeler hizalanmaz) ve hizada yaninda en az bir birebir esleme varsa ("Ymidm Kqfldin" -> "Yeniden Keşfedin") eslestirilir. Kelimeyi degistirme karari imageVerify'da (PDF kelimesi sozlukte/gorselde yoksa) verilir.
function alignedPartners(wordsA, toks, known, lev) {
  const n = wordsA.length, m = toks.length, out = new Map(); if (!n || !m || n * m > 400000) return out;
  const W = m + 1, D = new Uint16Array((n + 1) * W), T = new Uint8Array((n + 1) * W);   // T: 1 = esle/degistir, 2 = PDF kelimesi eslesmedi, 3 = OCR kelimesi eslesmedi
  const simil = (x, y) => x.length >= 3 && y.length >= 3 && y.length >= x.length - 1 && y.length <= x.length + 3 && lev(x, y) <= Math.ceil(Math.max(x.length, y.length) * 0.6) && (x[0] === y[0] || x.slice(-2) === y.slice(-2));
  for (let i = 1; i <= n; i++) D[i * W] = i, T[i * W] = 2;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const x = wordsA[i - 1].w, y = toks[j - 1]; let best = D[(i - 1) * W + j] + 1, tr = 2;
    const l = D[i * W + j - 1] + 1; if (l < best) { best = l; tr = 3; }
    const dg = x === y ? D[(i - 1) * W + j - 1] : (simil(x, y) ? D[(i - 1) * W + j - 1] + 1 : 65535); if (dg <= best) { best = dg; tr = 1; }
    D[i * W + j] = best; T[i * W + j] = tr; }
  let bj = 0, bv = 65535; for (let j = 0; j <= m; j++) if (D[n * W + j] < bv) { bv = D[n * W + j]; bj = j; }
  const steps = []; let i = n, j = bj;
  while (i > 0) { const tr = j === 0 ? 2 : T[i * W + j]; if (tr === 1) { steps.push([i - 1, j - 1]); i--; j--; } else if (tr === 2) { steps.push([i - 1, -1]); i--; } else j--; }
  steps.reverse();
  for (let k = 0; k < steps.length; k++) { const [a, b] = steps[k]; if (b < 0) continue; const x = wordsA[a].w, y = toks[b]; if (x === y) continue;
    const nb = q => q >= 0 && q < steps.length && steps[q][1] >= 0 && wordsA[steps[q][0]].w === toks[steps[q][1]];
    const both = nb(k - 1) && nb(k + 1);   // 3 harfli kelimeler yalniz iki yanindan birebir capali ise
    if (known(y) && (x.length >= 4 && y.length >= 4 ? (nb(k - 1) || nb(k + 1) || (k > 0 && k + 1 < steps.length && steps[k - 1][1] >= 0 && steps[k + 1][1] >= 0)) : both)) out.set(wordsA[a].off, y); }
  return out;
}
// Gecerli Turkce cekim mi? Yalniz KORUMA icin: sozluk yalin kelimeleri bilir, fiil cekimlerinin cogunu bilmez ("başlatmıştı", "koyacaktı", "bulunuruz").
// Kok sozlukte, ek zinciri bilinen bir cekim ve unlu uyumu saglamsa sayfa goruntusu farkli okusa bile kelime DEGISTIRILMEZ (goruntu okumasi da yanilir: t/l, m/rn).
const CEKIM = (() => {
  const I = '[ıiuü]', A = '[ae]', K = `(?:m|n|k|n${I}z|l${A}r)?`, G = `[dt]${I}`;
  return new RegExp('^(?:' + [
    `(?:m${A})?${G}${K}`,                                                              // yatıştı, yönelttik
    `y?${A}?(?:m${A}|m)?(?:m${I}ş|y?${A}c${A}k|${I}?yor|${I}r|${A}r|m${A}z|m${A}l${I})(?:t${I}|d${I}|s${A}|yd${I}|ys${A})?(?:l${A}r|${I}m|s${I}n|${I}z|s${I}n${I}z|m|n|k|n${I}z)?`,   // başlatmıştı, koyacaktı, bulunuruz, alamıyordum
    `(?:m${A})?${G}(?:k(?:l${A}r(?:${I}|${I}n${I}|${I}nd${A}|${I}nd${A}n|${I}n${I}n|${I}m${I}z)?|t${A}n)?|ğ${I}(?:m|n|n${I}|nd${A}|nd${A}n|n${I}n|n${A}|m${I}z|m${I}|m${I}zd${A}|n${I}z)?)`,   // anlatmadığını, öğrettikleri
    `(?:l${A}r)?d${A}yd${I}${K}`, `(?:y|m${A}y)?${A}r${A}k`, `(?:m${A})?y?s${A}${K}`,       // ortadaydı, inceleyerek, sahipse(niz)
  ].join('|') + ')$', 'u');
})();
const uyumlu = (stem, ek) => { const on = /[eiöü]/, v = (stem.match(/[aıoueiöü]/g) || []).pop(), e = ek.match(/[aıoueiöü]/g) || []; if (!v) return false; let f = on.test(v); for (const c of e) { if (c === 'o') { f = false; continue; } if (on.test(c) !== f) return false; } return true; };
function gecerliCekim(w, dict) {
  if (w.length < 5) return false;
  for (let k = 3; k <= w.length - 2; k++) { const stem = w.slice(0, k), ek = w.slice(k); if (dict.has(stem) && CEKIM.test(ek) && uyumlu(stem, ek)) return true; }
  const m = w.match(/^(.*[aıoueiöü][^aıoueiöü])([^aıoueiöü])([aeıiuü])$/u);   // unlu dusmesi: burun -> burna, ağız -> ağza
  if (m) for (const v of 'ıiuü') if (dict.has(m[1] + v + m[2]) && dict.get(m[1] + v + m[2]) < 10000 && uyumlu(m[1] + v, m[3])) return true;
  return false;
}
// Hizalamadan gelen (sozlukle tek adaya inmemis) karsilik en fazla harflerin %40'i kadar farkli olabilir: "uhrle" -> "tatarle" gibi baska kelimeye cevirme yok
// (ya da gorunus olarak ayni: "giin" = "gün", "içm" = "için", "deıı" = "den").
const gorunus = w => w.replace(/m/g, 'iii').replace(/[nuü]/g, 'ii').replace(/[ıiîlr1]/g, 'i').replace(/ğ/g, 'g').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ö/g, 'o').replace(/â/g, 'a');
const yakinMi = (a, b) => lev(a, b) <= Math.max(1, Math.floor(Math.max(a.length, b.length) * 0.4)) || gorunus(a) === gorunus(b);
// Sozlukteki gurultu: "bır" gibi noktasi dusmus yazimlar; noktali bicimi 50 kat daha sik ise duzeltme hedefi olamaz
const noktasiz = (w, dict) => { if (!w.includes('ı')) return false; const r = dict.get(w), q = dict.get(w.replace(/ı/g, 'i')); return q !== undefined && r !== undefined && (q + 1) * 50 < r; };
// Gomulu OCR katmaninda bilinen karisma: "rı/ri/ru/rü" -> "n", "ın/in/un/ün" -> "m" ("aşırı"->"aşın", "alınan"->"alman").
// Kelime sozlukte VAR ama bu tek degisiklikle kitapta daha sik gecen baska bir sozluk kelimesine donusuyorsa dogrulama adayi olur (kelime degistirilmez).
function abbyyVaryantlar(w, V, dict) {
  const out = [];
  if ((V.T.get(w) || 0) > 3) return out;
  const tryV = v => { if ((V.T.get(v) || 0) >= 2 && (V.T.get(v) || 0) > (V.T.get(w) || 0) && dict.has(v)) out.push(v); };
  for (let k = 0; k < w.length; k++) {
    if (w[k] === 'n') { for (const r of ['rı', 'ri', 'ru', 'rü']) tryV(w.slice(0, k) + r + w.slice(k + 1)); }
    else if (w[k] === 'm') { for (const r of ['ın', 'in', 'un', 'ün']) tryV(w.slice(0, k) + r + w.slice(k + 1)); }
  }
  return out;
}
const abbyySupheli = (w, V, dict) => abbyyVaryantlar(w, V, dict).length > 0;
// PDF kelimeleri ile sayfa goruntusunden okunan kelimeler sayfadaki SIRAYA gore eslenir (1:1, bolunmus kelime 2:1, yapisik kelime 1:2). Komsulari birebir ayni olan ciftler "capali" sayilir.
function siraEsle(A, B) {
  const n = A.length, m = B.length; if (!n || !m || n * m > 1500000) return [];
  // Hiz: kelimeler sayiya cevrilir, ayni cift bir kez olculur; ortak harfi yetersiz ciftte uzaklik hesaplanmaz (alt sinir zaten esigi asar). Sonuc duz hesapla birebir aynidir.
  const W = m + 1, D = new Float32Array((n + 1) * W), T = new Uint8Array((n + 1) * W), memo = new Map();
  const maske = w => { let r = 0; for (let k = 0; k < w.length; k++) r |= 1 << (w.charCodeAt(k) & 31); return r; }, bit = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
  const kimlik = L => { const M = new Map(), id = new Int32Array(L.length), S = []; for (let k = 0; k < L.length; k++) { let q = M.get(L[k]); if (q === undefined) { q = S.length; M.set(L[k], q); S.push(L[k]); } id[k] = q; } return { id, S }; };
  const ka = kimlik(A), kb = kimlik(B), ub = kb.S.length, bel = new Float64Array(ka.S.length * ub).fill(-1), la = A.map(w => w.length), lb = B.map(w => w.length), ma = A.map(maske), mb = B.map(maske);
  const olc = (x, y, mx, my) => { if (x === y) return 0; const L = Math.max(x.length, y.length); if (Math.abs(x.length - y.length) > 3 || L < 3) return 9; const es = Math.ceil(L * 0.5); if (bit(mx & ~my) > es || bit(my & ~mx) > es) return 9; const d = lev(x, y); return d <= es && d < L ? 0.35 + d / L : 9; };
  const alt = (mx, my, p, q) => { const f = Math.max(1, Math.abs(p - q), bit(mx & ~my), bit(my & ~mx)); return 0.349999 + f / Math.max(p, q); };   // farkli iki kelimenin bedeli bundan kucuk olamaz
  const benB = (x, y, mx, my) => { const k = x + '|' + y; let v = memo.get(k); if (v === undefined) memo.set(k, v = olc(x, y, mx, my)); return v; };
  for (let i = 1; i <= n; i++) { D[i * W] = i; T[i * W] = 2; }
  for (let i = 1; i <= n; i++) { const xl = la[i - 1], pl = i > 1 ? la[i - 2] : 0, r = i * W, r1 = r - W, r2 = r1 - W, bs = ka.id[i - 1] * ub;
    for (let j = 1; j <= m; j++) { const yl = lb[j - 1]; let b = D[r1 + j] + 1, t = 2; const l = D[r + j - 1] + 1; if (l < b) { b = l; t = 3; }
      const q = bs + kb.id[j - 1]; let v = bel[q]; const c1 = D[r1 + j - 1];
      if (v < 0 && ((c1 + 0.35 <= b && c1 + alt(ma[i - 1], mb[j - 1], xl, yl) <= b) || (xl === yl && ma[i - 1] === mb[j - 1]))) bel[q] = v = olc(A[i - 1], B[j - 1], ma[i - 1], mb[j - 1]);   // farkli kelimenin bedeli en az 0.35: kazanamayacak cift olculmez
      if (v >= 0) { const d = c1 + v; if (d <= b) { b = d; t = 1; } }
      if (i > 1 && yl > pl && yl >= xl + pl - 1 && yl <= xl + pl + 2 && D[r2 + j - 1] + 0.2 < b && ((D[r2 + j - 1] + 0.55 < b && D[r2 + j - 1] + 0.2 + alt(ma[i - 2] | ma[i - 1], mb[j - 1], xl + pl, yl) < b) || (yl === xl + pl && B[j - 1].endsWith(A[i - 1])))) { const d2 = D[r2 + j - 1] + 0.2 + benB(A[i - 2] + A[i - 1], B[j - 1], ma[i - 2] | ma[i - 1], mb[j - 1]); if (d2 < b) { b = d2; t = 4; } }
      if (j > 1 && xl > lb[j - 2] + 1 && Math.abs(xl - yl - lb[j - 2]) <= 1 && D[r1 + j - 2] + 0.2 < b && ((D[r1 + j - 2] + 0.55 < b && D[r1 + j - 2] + 0.2 + alt(ma[i - 1], mb[j - 2] | mb[j - 1], xl, yl + lb[j - 2]) < b) || (xl === yl + lb[j - 2] && A[i - 1].endsWith(B[j - 1])))) { const d3 = D[r1 + j - 2] + 0.2 + benB(A[i - 1], B[j - 2] + B[j - 1], ma[i - 1], mb[j - 2] | mb[j - 1]); if (d3 < b) { b = d3; t = 5; } }
      D[r + j] = b; T[r + j] = t; } }
  let bj = 0; for (let j = 1; j <= m; j++) if (D[n * W + j] < D[n * W + bj]) bj = j;
  const st = []; let i = n, j = bj;
  while (i > 0) { const t = j === 0 ? 2 : T[i * W + j]; if (t === 1) { st.push({ i: i - 1, n: 1, j: j - 1, m: 1 }); i--; j--; } else if (t === 2) { st.push({ i: i - 1, n: 1, j: -1, m: 0 }); i--; } else if (t === 3) { st.push({ i: -1, n: 0, j: j - 1, m: 1 }); j--; } else if (t === 4) { st.push({ i: i - 2, n: 2, j: j - 1, m: 1 }); i -= 2; j--; } else { st.push({ i: i - 1, n: 1, j: j - 2, m: 2 }); i--; j -= 2; } }
  st.reverse(); const ayni = q => { const e = st[q]; return !!e && e.n === 1 && e.m === 1 && A[e.i] === B[e.j]; };
  return st.map((e, k) => ({ ...e, capa: (ayni(k - 1) && (ayni(k + 1) || ayni(k - 2))) || (ayni(k + 1) && ayni(k + 2)) })).filter(e => e.n && e.m);
}
// Capali ciftlerde karar: PDF kelimesi bozuk, goruntudeki yazim taninan bir kelime -> goruntudeki; yabanci kelimede yalniz l/1/I -> i duzelir; ikisi de gercek kelimeyse yalniz bilinen karisma yonunde (n -> rı, t -> l) degisir.
const kalipIskelet = w => w.replace(/m/g, 'ın').replace(/r[ıi]/g, 'n').replace(/t/g, 'l').replace(/i/g, 'ı');
// Sozlukte olmayan (yalniz ek kuraliyla taninan) goruntu okumasi, okunabilir gorunen bir PDF kelimesinin ("tezgâhtar", "işittiniz", "mikroifade") yerine gecemez: ya fark bilinen karisma kalibi olmali ya da PDF kelimesi okunamaz gorunmeli ("kıyafttlerimle", "uğraşttm").
const okunamaz = w => /[bcçdfgğhjklmnprsştvyzqwx]{4}|^[bcçdfgğhjklmnprsştvyz]{3}|[bcçdfgğhjkmpsştvyz]{2}$|[qxw]|(.)\1\1/.test(w) && !/(?:rt|rk|lk|lt|nk|nt|st|nç|rs|rç|lp|rp|ft|şk|sk)$/.test(w) || /[aeıioöuü]{3}/.test(w);
const yeniYigilma = (x, v) => (v.match(/[aeıioöuü]{2}/g) || []).length > (x.match(/[aeıioöuü]{2}/g) || []).length;
const kanitli = (x, v, dict, V) => dict.has(v) || ((V && (V.T.get(v) || 0) >= 2) || kalipIskelet(x.replace(/t/g, 'T')) === kalipIskelet(v.replace(/t/g, 'T')) || okunamaz(x) || (gorunus(x) === gorunus(v) && !yeniYigilma(x, v)) || (ekliKelime(v, dict) && !(v.length < x.length && /(.)\1/.test(x))));
// Sapkali harf (â î û): yalniz sayfa goruntusunde AYNI yerdeki kelime sapkali okunuyorsa, diger butun harfler PDF ile birebir ayniysa ve kelime Turkce ise geri konur; sozlukten tahminle eklenmez ("hala" / "hâlâ" ayri kelimelerdir).
// Olcum: motor Almanca "ä"yi de "â" okuyor (Gespräch), bu yuzden sapkali kok sozlukte olmali ya da sapka k/g/l'den sonra gelmeli ve kelime taninmali.
const sapkasiz = w => w.replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u');
function sapkaliTurkce(y, dict, taninan) {
  const son = Math.max(y.lastIndexOf('â'), y.lastIndexOf('î'), y.lastIndexOf('û')); if (son < 0) return false; if (dict.has(y)) return true;
  for (let k = y.length - 1; k > son && k >= 4; k--) if (dict.has(y.slice(0, k)) && SFX.some(x => y.slice(k).startsWith(x))) return true;
  if (!(taninan(sapkasiz(y)) || taninan(y))) { if (!/(kâr|gâr|gâh|gân)(?=$|[^âîû])/.test(y)) return false; }
  for (let k = y.length - 1; k > son && k >= 3; k--) if (dict.has(y.slice(0, k))) return true;
  return [...y.matchAll(/[âîû]/g)].every(m => m[0] === 'â' && /[kgl]/.test(y[m.index - 1] || ''));
}
let _sapkaMap = null; function sapkaAdayi(w, dict) { if (!_sapkaMap || _sapkaMap.d !== dict) { const m = new Set(); for (const k of dict.keys()) if (/[âîû]/.test(k) && k.length >= 3) m.add(sapkasiz(k)); _sapkaMap = { d: dict, m }; } return _sapkaMap.m.has(w); }
function siraDuzelt(b, hamToks, dict, V) {
  const text = b.runs.map(r => r.t).join(''), wa = [...text.matchAll(/\p{L}+/gu)].map(m => ({ r: m[0], o: m.index, w: trLower(m[0]) })), tk = hamToks.map(trLower);
  const taninan = w => !noktasiz(w, dict) && (dict.has(w) || gecerliCekim(w, dict) || morphKnown(w, dict, 3, 0, true)), norm = y => { if (taninan(y)) return y; const a = karisanHarf(y, dict) || kalanKalip(y, dict); return a && taninan(a) ? a : null; };
  const buyuk = x => /^\p{Lu}/u.test(x), hepBuyuk = x => x.length > 1 && x === x.toLocaleUpperCase('tr') && x !== x.toLocaleLowerCase('tr');
  const kapital = x => { const h = x.replace(/[iıİIl1\P{L}]/gu, ''); return h.length >= 2 && h === h.toLocaleUpperCase('tr'); };   // "SINYALLERi": karisan i/l disinda hepsi buyuk
  const yaz = (v, x, y) => kapital(x) ? (kapital(y) ? v.toLocaleUpperCase('tr') : null) : hepBuyuk(y) ? null : (buyuk(y) ? v[0].toLocaleUpperCase('tr') + v.slice(1) : v), edits = [], karar = new Map();
  for (const e of siraEsle(wa.map(x => sapkasiz(x.w)), tk.map(sapkasiz))) {
    const X = wa[e.i], son = wa[e.i + e.n - 1], end = son.o + son.r.length;
    if (e.n === 1 && e.m === 1) { if (e.capa) karar.set(X.o, tk[e.j]); } if (!e.capa) continue;
    if (e.n === 2) { const ara = text.slice(X.o + X.r.length, son.o); const y = tk[e.j], x = X.w + son.w, v = norm(y) || (x === y && !dict.has(X.w) && !dict.has(son.w) ? y : null);
      if (/^\d$/.test(ara) && y.length === x.length + 1 && y.startsWith(X.w) && y.endsWith(son.w) && taninan(y)) { edits.push([X.o, end, X.r + y[X.w.length] + son.r, X.r + ara + son.r]); karar.set(X.o, y); karar.set(son.o, y); continue; }   // "e9ecek", goruntude "edecek": diger butun harfler ayni
      if (!/^[ \u00AD]$/.test(ara) && !(/^ ?[.(\/\\|] ?$/.test(ara) && v && kalipIskelet(x) === kalipIskelet(v) && !(dict.has(son.w) && son.w.length > 3))) continue;   // tarama lekesi noktalama sanilmis: "özellik.le", "görüyor(um"; goruntu tek kelime okuyor
      if (ara === '.' && x === y && dict.has(y) && !dict.has(X.w + '.') && !(dict.has(X.w) && dict.has(son.w) && son.w.length > 3)) { edits.push([X.o, end, X.r + son.r, X.r + ara + son.r]); karar.set(X.o, y); karar.set(son.o, y); continue; }   // "k.i"
      if (v && v !== son.w && v !== X.w && v.length >= 4 && (x === v || !dict.has(X.w) || kanitli(x, v, dict, V)) && lev(x, v) <= (v.length >= 7 ? 2 : 1) && v.length >= x.length - (dict.has(X.w) ? 0 : 1) && !(dict.has(X.w) && dict.has(son.w) && son.w.length > 3 && X.w.length > 3)) { const o = yaz(v, X.r, hamToks[e.j]); if (o) { edits.push([X.o, end, o, X.r + ara + son.r]); karar.set(X.o, y); karar.set(son.o, y); } } continue; }
    if (e.m === 2) { const p = tk[e.j], q = tk[e.j + 1]; if (p + q === X.w && !taninan(X.w) && taninan(p) && taninan(q) && !SUFFIX_ONLY.has(q)) { edits.push([X.o, end, X.r.slice(0, p.length) + ' ' + X.r.slice(p.length), X.r]); karar.set(X.o, X.w); } continue; }
    const x = X.w, y = tk[e.j]; if (x === y || x.length < 3) continue;
    if (/[âîû]/.test(y) && !/[âîû]/.test(x) && x === sapkasiz(y)) { if (sapkaliTurkce(y, dict, taninan)) { const o = yaz(y, X.r, hamToks[e.j]); if (o) edits.push([X.o, end, o, X.r]); } continue; }
    if (/[âîû]/.test(y) && !/[âîû]/.test(x) && y.length >= 4 && x.length === y.length && dict.has(y) && lev(x, sapkasiz(y)) === 1) { const o = yaz(y, X.r, hamToks[e.j]); if (o) edits.push([X.o, end, o, X.r]); continue; }   // "bala", "hata" / goruntude "hâlâ": sapkali okuma guclu kanittir (olcum: Turkce kelimede yanlis sapka yok)
    if (/^[IVXl]+$/.test(X.r)) { const rm = X.r.replace(/l/g, 'I'); karar.set(X.o, x); if (rm !== X.r && /^[IVXl1ıi]+$/i.test(hamToks[e.j]) && /[VX]|II/.test(rm)) edits.push([X.o, end, rm, X.r]); continue; }
    const xT = taninan(x), v = norm(y);
    if (v && v !== x && !xT) { if (kanitli(x, v, dict, V) && v.length >= x.length - 1 && lev(x, v) <= Math.max(2, Math.floor(v.length * 0.4)) && (x.length > 3 || lev(x, v) === 1)) { const o = yaz(v, X.r, hamToks[e.j]); if (o) edits.push([X.o, end, o, X.r]); } continue; }
    if (v && v === y && xT && !dict.has(x) && kalipIskelet(x) === kalipIskelet(y) && (/l[ae]rt[ae]$/.test(x) ? dict.has(y) : /n/.test(x) && /r[ıi]|rm/.test(y) && y.replace(/[^tl]/g, '') === x.replace(/[^tl]/g, ''))) { const o = yaz(v, X.r, hamToks[e.j]); if (o) edits.push([X.o, end, o, X.r]); continue; }   // yalniz ek kuraliyla taninan "aynının", "şeylerte", "düşünnemekti": goruntu taninan bir kelime okuyor ve fark bilinen karisma kalibi
    if (v && v !== x && xT) {   // iki gercek kelime: "olduktan" / "oldukları", "çıkan" / "çıkarı"
      const klan = x.replace(/kt([ae])n/, 'kl$1n'), yy = y.replace(/r[ıiuü]$/, 'n'); if ((/kt[ae]n$/.test(x) && (y === klan || yy === klan)) || (y.length === x.length + 1 && /n$/.test(x) && /r[ıi]$/.test(y) && y.slice(0, -2) === x.slice(0, -1))) { const o = yaz(v, X.r, hamToks[e.j]); if (o) edits.push([X.o, end, o, X.r]); } continue; }
    if (!xT && !v && x.length >= 7 && /n/.test(x) && /rm|r[ıi]/.test(y) && y.replace(/rm/g, 'nn').replace(/r[ıi]/g, 'n') === x.replace(/rm/g, 'nn').replace(/r[ıi]/g, 'n')) { const o = yaz(y, X.r, hamToks[e.j]); if (o) edits.push([X.o, end, o, X.r]); continue; }   // "düşünnemekti": sozlukte olmasa da goruntu ayni yerde "düşürmemekti" okuyor ve fark tam olarak bilinen karisma (okuma hatasi ters yonde olur: rı -> n)
    // yabanci kelime: ayni uzunluk, farklar yalniz l/1/I/J -> i ya da i -> l
    if (!xT && !v && x.length >= 4 && !/[çğşöüâîû]/.test(x + y) && [...x].length === [...y].length) { const h = hamToks[e.j]; let out = '', d = 0, ok = true; for (let k = 0; k < x.length; k++) { const a = X.r[k], c = h[k]; if (x[k] === y[k]) out += a; else if (/[lIİ1J]/.test(a) && /[iıIİl]/.test(c) && !(a === 'l' && (k > 0 ? /[ry]/.test(x[k - 1]) : /[aeıioöuü]/.test(x[1])))) { out += k === 0 && /[Iİı]/.test(c) ? 'I' : c === 'İ' || c === 'ı' ? 'i' : c; d++; } else if ('q' === x[k] && 'g' === y[k]) out += a; else ok = false; } if (ok && d && out !== X.r) edits.push([X.o, end, out, X.r]); }
  }
  return { edits, karar };
}
// Siir satirlari ayri saklanir (b.lines); blok metninde yapilan duzeltmeler ayni sirayla satirlara da yazilir.
function siirEsitle(blocks) {
  for (const b of blocks) { if (!b.verse || !b.lines || !b.runs) continue; const say = t => [...t.matchAll(/\p{L}+/gu)].map(m => ({ r: m[0], o: m.index }));
    const L = []; b.lines.forEach((l, k) => { for (const x of say(l.runs.map(r => r.t).join(''))) L.push({ ...x, k }); }); const B = say(b.runs.map(r => r.t).join('')); if (L.map(x => x.r).join(' ') === B.map(x => x.r).join(' ')) continue;
    const ed = b.lines.map(() => []); for (const e of siraEsle(L.map(x => x.r), B.map(x => x.r))) { const a = L[e.i], z = L[e.i + e.n - 1]; if (a.k !== z.k) continue; const y = B.slice(e.j, e.j + e.m).map(x => x.r).join(' '); if (e.n === 1 && a.r === y) continue; ed[a.k].push([a.o, z.o + z.r.length, y]); }
    b.lines.forEach((l, k) => { if (ed[k].length) { l.runs = l.runs.map(r => ({ ...r })); applyEdits(l.runs, ed[k]); l.text = l.runs.map(r => r.t).join(''); } }); }
}
// Okunamayan harf yuzunden resim olarak konan satir (temada beyaz kutu, yaziyla buyumez): sayfa goruntusunden okunan satir, PDF'teki saglam kelimelerle ortusuyor ve BUTUN kelimeleri taniniyorsa yaziya cevrilir ve paragrafa katilir. Aksi halde resim kalir.
function satirYaziya(blocks, metin, dict, info, yun = null) {
  const kel = t => [...t.matchAll(/\p{L}+/gu)].map(m => trLower(m[0])), iyi = w => !noktasiz(w, dict) && (dict.has(w) || gecerliCekim(w, dict) || ekliKelime(w, dict) || morphKnown(w, dict, 3, 0, true) || (/[ıiuü]p$/.test(w) && ['mak', 'mek', 'dı', 'di', 'du', 'dü', 'an', 'en', 'arak', 'erek', 'ma', 'me'].some(e => dict.has(w.slice(0, -2) + e)))), son = q => /(\p{L}+)[-\u00AD]\s*$/u.exec(q), bas = q => /^\s*(\p{L}+)/u.exec(q);
  for (let i = 0; i < blocks.length; i++) { const f = blocks[i]; if (f.type !== 'fig' || !f.satir || !metin.has(f.page)) continue;
    const ham = kel(f.satir.t).filter(w => w.length >= 3), H = new Set(ham); if (ham.length < 2 || /[#$&@§]/.test(f.satir.t)) continue;
    const YK = yun && yun.get(f.page) ? yun.get(f.page).ok : null, satirlar = String(metin.get(f.page)).split('\n').map(x => x.trim()).filter(Boolean), puan = satirlar.map(x => { const k = new Set(kel(x).filter(w => w.length >= 3)); let n = 0; for (const w of k) if (H.has(w)) n++; return k.size ? n / Math.max(k.size, H.size) : 0; });
    const en = Math.max(...puan), y0 = puan.indexOf(en); if (en < 0.5 || puan.filter(p => p > en - 0.15).length > 1) continue;
    let y = satirlar[y0]; const lekeli = []; y = y.replace(/(\p{Ll}{3,})\.(\p{Ll}{2,})/gu, (t, a, b) => { if (iyi(a + b)) return a + b; if (iyi(a) && iyi(b)) return t; const A = [...'abcçdefgğhıijklmnoöprsştuüvyzâîû'].filter(c => dict.has(a + c + b) || gecerliCekim(a + c + b, dict)); if (A.length !== 1) return t; lekeli.push([t, a + A[0] + b]); return a + A[0] + b; });   // basili sayfada tek harfin yeri lekeli: yalniz TEK harf gecerli kelime veriyorsa
    const kom = d => { let q = i + d; while (blocks[q] && blocks[q].type === 'anchor' && blocks[q].page >= f.page) q += d; return blocks[q]; }, P = kom(-1), N = kom(1), tire = son(y), sonra = N && N.type === 'p' && N.runs && !N.verse && N.page === f.page && N.cls !== 'li' && (N.cls !== 'fn' || (blocks[i - 1] && blocks[i - 1].cls === 'fn')) ? N : null, once = P && P.type === 'p' && P.runs && !P.verse ? P : null;
    if (/[^\p{L}\d\s.,;:!?'’‘"“”()\-\u00AD–—…/%]/u.test(y) || /\d\p{L}|\p{L}\d|\p{Ll}\p{Lu}/u.test(y) || /\p{Ll}[.,;:!?]\p{L}/u.test(y)) continue;
    if (YK && kel(y).some(w => YUN_HARF.test(w) && !YK.has(w))) continue; const yVar = YK && YUN_HARF.test(y);
    if (ham.some(w => w.length >= 5 && !(yVar && !iyi(w)) && !kel(y).some(q => q === w || q.includes(w) || lev(q, w) <= Math.ceil(q.length * 0.45)))) continue;   // PDF satirindaki bir kelimenin goruntu satirinda karsiligi yoksa kelime kaybolmasin: resim kalir
    const oncekiS = y0 > 0 ? son(satirlar[y0 - 1]) : null, oncekiK = once && /(\p{L}+)\s*$/u.exec(once.text), ps = once && (son(once.text) || (oncekiS && oncekiK && trLower(oncekiS[1]) === trLower(oncekiK[1]) ? oncekiK : null)), K = [...y.matchAll(/\p{L}+/gu)], kb = K.length ? trLower(K[0][0]) : ''; if (tire && !(sonra && bas(sonra.text))) continue;
    const sb = tire ? trLower(bas(sonra.text)[1]) : '', tamam = tire && !iyi(trLower(tire[1]) + sb) && sb.length > tire[1].length + 1 && sb.startsWith(trLower(tire[1])) && iyi(sb), ek = tamam ? sb.slice(tire[1].length) : sb;   // sonraki satirin basi daha once tamamlanmissa ("sa-" + "sadakat") parca iki kez yazilmaz
    const tam = K.every((m, k) => { let w = trLower(m[0]); if (k === 0 && ps) w = trLower(ps[1]) + w; if (k === K.length - 1 && tire) w += ek; if (/[iı]{2}/.test(w) && !dict.has(w)) return false; return iyi(w) || (YK && YK.has(w)) || (k === 0 && !ps && !f.satir.bas && H.has(kb)) || (m[0].length >= 3 && !(k === 0 && ps) && !(k === K.length - 1 && tire) && f.satir.t.replace(/\s/g, '').includes(m[0])) || (m[0].length === 1 && /^[oO]$/.test(m[0])); }); if (!tam) continue;
    const ekle = (b, t) => { b.runs.push({ t }); b.text = b.runs.map(r => r.t).join(''); }, birlesOnce = once && !f.satir.bas && (ps || !/[.!?…:]["”'’)]*\s*$/.test(once.text) || !once.satirSonu); let hedef;
    if (birlesOnce) { hedef = once; if (ps) { const r = [...once.runs].reverse().find(q => q.t.trim()); r.t = r.t.replace(/[-\u00AD]\s*$/, ''); ekle(once, y); } else ekle(once, ' ' + y); blocks.splice(i, 1); i--; }
    else { hedef = blocks[i] = { type: 'p', cls: once ? once.cls : '', runs: [{ t: y }], text: y, page: f.page, nlines: 1 }; }
    if (sonra && (tire || !f.satir.kisa)) { if (tire) { const r = hedef.runs[hedef.runs.length - 1]; r.t = r.t.replace(tamam ? /\p{L}+[-\u00AD]\s*$/u : /[-\u00AD]\s*$/, ''); } else ekle(hedef, ' '); hedef.runs.push(...sonra.runs); hedef.text = hedef.runs.map(r => r.t).join(''); hedef.nlines = (hedef.nlines || 1) + (sonra.nlines || 1); blocks.splice(blocks.indexOf(sonra), 1); }
    info.satir = (info.satir || 0) + 1; (info.satirlar = info.satirlar || []).push([f.page, f.satir.t, y]); for (const [a, b] of lekeli) (info.lekeli = info.lekeli || []).push([f.page, a, b]); }
}
// ---- Yunanca (Eski Yunanca dahil): Turkce okuma motoru Yunanca harf uretemez, PDF katmani da bu yerlerde anlamsiz harf dizisidir ("7toA.A.oi").
// Sayfa "tur+grc" ile IKINCI kez okunur; Turkce metin bu okumadan ALINMAZ, yalniz Yunanca kelimeler alinir. Kosullar: motorun guveni >= YUN_GUVEN, dizide en az bir 3+ harfli kelime,
// soldaki ve sagdaki komsu kelimeler PDF metninde de ayni sirada ve TEK yerde, aradaki PDF parcasinda taninan Turkce kelime yok, uzunluk uyumlu. Biri tutmazsa metin oldugu gibi kalir.
const YUN_GUVEN = 80, YUN_HARF = /[\u0370-\u03FF\u1F00-\u1FFF]/u;
export function tsvSatirlari(tsv) {   // tesseract TSV -> satir satir [{ t, c }]
  const out = []; let onceki = ''; for (const l of String(tsv || '').split('\n')) { const c = l.split('\t'); if (c.length < 12 || c[0] !== '5' || !c[11].trim()) continue; const k = c.slice(1, 5).join('.'); if (k !== onceki) { out.push([]); onceki = k; } out[out.length - 1].push({ t: c[11].trim().normalize('NFC'), c: +c[10] }); }
  return out;
}
function yunancaBelirti(t) {   // sayfada yabanci alfabe olabilir mi: harf arasinda isaret/rakam, kelime ortasinda buyuk harf, ya da PDF'te dogrudan Yunanca harf
  let n = 0; for (const w of String(t).match(/\S+/g) || []) if (/\p{L}/u.test(w) && (/\p{Ll}\p{Lu}/u.test(w) || /\p{L}[€$£&@<>{}|\\^~=]\p{L}|\p{Ll}\d\p{L}/u.test(w) || YUN_HARF.test(w))) n++; return n;
}
function yunancaDiziler(satirlar) {   // okunan sayfa -> kelime dizisi (satir sonu tiresi birlestirilmis) ve guvenilir Yunanca diziler
  const K = []; let tire = false; for (const s of satirlar) s.forEach((x, k) => { if (k === 0 && tire && K.length) { const o = K[K.length - 1]; o.t = o.t.replace(/[-\u00AD]$/, '') + x.t; o.c = Math.min(o.c, x.c); } else K.push({ ...x }); if (k === s.length - 1) tire = /\p{L}[-\u00AD]$/u.test(x.t); });
  for (const x of K) { x.w = (x.t.match(/\p{L}/gu) || []).join(''); x.g = !!x.w && [...x.w].every(h => YUN_HARF.test(h)) && !/\d/.test(x.t); }
  const D = []; for (let i = 0; i < K.length; i++) { if (!K[i].g) continue; let j = i; while (j + 1 < K.length && K[j + 1].g) j++; const d = K.slice(i, j + 1); if (d.every(x => x.c >= YUN_GUVEN && !/[^\p{L}\p{M}\s.,;:'’‘´᾽"“”()\[\]·\-–—…]/u.test(x.t)) && d.some(x => x.w.length >= 3)) D.push({ i, j, t: d.map(x => x.t).join(' '), c: Math.min(...d.map(x => x.c)) }); i = j; }
  return { K, D };
}
function yunancaYaz(bl, satirlar, dict, info, st, pg) {
  const { K, D } = yunancaDiziler(satirlar), hw = x => trLower((x.match(/\p{L}/gu) || []).join('')), ayni = (a, b) => a && b && (a === b || (a.length >= 5 && b.length >= 5 && lev(a, b) <= 1));
  for (const d of D) { const kw = q => q >= 0 && q < K.length ? trLower(K[q].w) || K[q].t : '', L1 = kw(d.i - 1), L2 = kw(d.i - 2), R1 = kw(d.j + 1), R2 = kw(d.j + 2), n = d.j - d.i + 1, yer = [];
    for (const b of bl) { if (!b.runs) continue; const text = b.runs.map(r => r.t).join(''), W = [...text.matchAll(/\S+/g)].map(m => ({ r: m[0], o: m.index, w: hw(m[0]) || m[0] }));
      for (let a = 0; a < W.length; a++) { if (!ayni(W[a].w, L1)) continue; const l2 = a > 0 && ayni(W[a - 1].w, L2);
        for (let z = a + 2; z <= W.length && z - a - 1 <= 2 * n + 3; z++) { const son = z === W.length, r1 = !son && ayni(W[z].w, R1), r2 = r1 && W[z + 1] && ayni(W[z + 1].w, R2); if (!(r1 ? (L1.length + R1.length >= 5 || l2 || r2) : son && l2 && L1.length + L2.length >= 5)) continue;
          const ara = W.slice(a + 1, z), ham = ara.map(x => x.r).join(''), u = d.t.replace(/\s/g, '').length; if (ham.length < u * 0.5 || ham.length > u * 2.2 + 2 || ara.some(x => x.w.length >= 4 && dict.has(x.w)) || (ham.match(/\p{L}/gu) || []).every(h => YUN_HARF.test(h) && h !== 'μ')) continue;
          yer.push({ b, s: ara[0].o, e: ara[ara.length - 1].o + ara[ara.length - 1].r.length, p: (l2 ? 1 : 0) + (r1 ? 1 : 0) + (r2 ? 1 : 0) }); break; } } }
    const en = Math.max(0, ...yer.map(x => x.p)), iyi = yer.filter(x => x.p === en); if (iyi.length !== 1) { info.yunancaAtlanan = (info.yunancaAtlanan || 0) + 1; continue; }
    const { b, s, e } = iyi[0], eski = b.runs.map(r => r.t).join('').slice(s, e); let L = null;
    if (b.verse && b.lines) { L = b.lines.filter(l => l.runs.map(r => r.t).join('').split(eski).length === 2); if (L.length !== 1) { info.yunancaAtlanan = (info.yunancaAtlanan || 0) + 1; continue; } }   // siir satirlari ayri saklanir: ayni parca tek satirda bulunmali
    if (L) { const l = L[0], o = l.runs.map(r => r.t).join('').indexOf(eski); l.runs = l.runs.map(r => ({ ...r })); applyEdits(l.runs, [[o, o + eski.length, d.t]]); l.text = l.runs.map(r => r.t).join(''); }
    applyEdits(b.runs, [[s, e, d.t, eski]]); b.text = b.runs.map(r => r.t).join('');
    info.yunanca = (info.yunanca || 0) + n; info.fixed++; st.corrected++; if (info.log.length < 6000) info.log.push([pg, eski, d.t]); if (st.report && st.report.length < 6000) st.report.push({ page: pg, from: eski, to: d.t, act: 'düzeltildi (Yunanca, sayfa görüntüsünden)', seviye: 'yüksek', kaynak: 'OCR tur+grc', guven: Math.round(d.c) }); }
}
async function yunancaGec(blocks, metin, hepsi, dict, imageText, st, info, bitti) {
  if (!imageText.yunanca) return null; const adet = new Map(); for (const [pg, t] of metin) { const n = yunancaBelirti(t) + (hepsi.get(pg) || []).reduce((q, b) => q + yunancaBelirti(b.text), 0) + blocks.reduce((q, b) => q + (b.type === 'p' && b.page < pg && b.sonSayfa >= pg ? yunancaBelirti(b.text) : 0), 0); if (n) adet.set(pg, n); }
  const sira = [...adet].sort((a, b) => b[1] - a[1]).map(x => x[0]), Y = new Map(); let bulunan = 0; info.yunancaAday = sira.length;
  for (let k = 0; k < sira.length; k += 2) { if (bitti() || (k >= 4 && bulunan < 2)) break;   // en belirgin 4 sayfada Yunanca yoksa kitapta aranmaz
    await Promise.all(sira.slice(k, k + 2).map(async (pg, m) => { let s = null; try { s = await imageText.yunanca(pg, k + m + 1, sira.length); } catch { s = null; } if (!s) return;
      info.yunancaSayfa = (info.yunancaSayfa || 0) + 1; const { D } = yunancaDiziler(s); bulunan += D.reduce((q, d) => q + d.t.split(' ').reduce((m, w) => m + (w.length >= 7 ? 2 : 1), 0), 0); if (D.length) Y.set(pg, { s, ok: new Set(D.flatMap(d => (d.t.match(/\p{L}+/gu) || []).map(trLower))) }); })); }
  if (bulunan < 2) return null;
  for (const [pg, y] of Y) yunancaYaz([...blocks.filter(b => b.type === 'p' && b.runs && b.page < pg && b.sonSayfa >= pg), ...(hepsi.get(pg) || [])], y.s, dict, info, st, pg);
  return Y;
}
// Yunanca harfler PDF'te baska boyda/aralikta durdugundan cumle ortasindaki satir baslik ya da yeni paragraf sanilabiliyor ("...bilgelerin kanaatine" | baslik | "kimsenin kanaatine").
// Yalniz ayni sayfada, onceki parca cumle sonu isaretiyle BITMIYORSA, sonraki buyuk harfle BASLAMIYORSA ve birlesme yerinde yabanci alfabe belirtisi varsa birlestirilir; harf eklenmez/silinmez.
function yabanciSatirBirlestir(blocks) {
  let n = 0; const duz = b => b && b.runs && !b.verse && !['c', 'li', 'fn'].includes(b.cls) && (b.type === 'p' || b.type === 'h'), son = t => t.slice(-22), bas = t => t.slice(0, 22);
  for (let i = 1; i < blocks.length; i++) { const a = blocks[i - 1], b = blocks[i]; if (!duz(a) || !duz(b) || a.type !== 'p' || a.page !== b.page || a.text.length < 40) continue;
    if (/([.!?…:;]["”'’)\]]*|\d)\s*$/.test(a.text) || /^\s*["“]*(\p{Lu}\p{Ll}|\d|[-–—•])/u.test(b.text) || !(a.yabanci || yunancaBelirti(b.type === 'h' ? b.text : bas(b.text)) || yunancaBelirti(son(a.text)))) continue;
    let s = i + 1; while (blocks[s] && (blocks[s].type === 'anchor' || blocks[s].cls === 'fn')) s++; const c = blocks[s], asan = b.type === 'h' && c && duz(c) && c.type === 'p' && s > i + 1 && (c.page === b.page || (c.page === b.page + 1 && /\u00AD\s*$/.test(b.text))) && /^\s*\p{Ll}/u.test(c.text);   // arada sayfa isareti ya da dipnot var: devam paragrafi da birlesir
    if (b.type === 'h' && !asan && !(blocks[i + 1] && duz(blocks[i + 1]) && blocks[i + 1].page === b.page && !/^\s*\p{Lu}/u.test(blocks[i + 1].text))) continue;
    const r = a.runs[a.runs.length - 1]; if (/\u00AD\s*$/.test(a.text)) r.t = r.t.replace(/\u00AD\s*$/, ''); else if (!/\s$/.test(a.text)) a.runs.push({ t: ' ' }); a.runs.push(...b.runs.map(q => b.type === 'h' ? { ...q, b: false } : q)); a.text = a.runs.map(q => q.t).join(''); a.nlines = (a.nlines || 1) + (b.nlines || 1); if (a.lines) a.lines = b.lines ? [...a.lines, ...b.lines] : undefined; a.yabanci = b.type === 'h';
    if (asan) { const q = a.runs[a.runs.length - 1]; if (/\u00AD\s*$/.test(q.t)) q.t = q.t.replace(/\u00AD\s*$/, ''); else if (!/\s$/.test(q.t)) a.runs.push({ t: ' ' }); a.runs.push(...c.runs); a.text = a.runs.map(x => x.t).join(''); a.nlines += c.nlines || 1; a.sonSayfa = c.sonSayfa || c.page; blocks.splice(s, 1); }
    blocks.splice(i, 1); i--; n++; }
  return n;
}
async function imageVerify(blocks, dict, imageText, st, isCancelled, budgetMs = 0, info0 = null) {   // info0: sayfa -> dipnot bolgesinin ilk kelimeleri
  const T0v = Date.now(), overBudget = () => budgetMs > 0 && Date.now() - T0v > budgetMs;
  const info = st.imageVerify = { pages: 0, fixed: 0, differ: 0, unresolved: 0, failedPages: 0, log: [], open: [] };
  const V = vocabOf(blocks), known = w => dict.has(w) || morphKnown(w, dict, 2) || (V.T.get(w) || 0) >= 3;
  const WORDS = /\p{L}+/gu, byPage = new Map(), cnt = new Map(), hepsi = new Map();   // hepsi: okunan sayfanin butun bloklari eslenir (gercek kelime gibi duran yanlis icin)
  for (const b of blocks) { if ((b.type !== 'p' && b.type !== 'h') || !b.runs) continue;
    const sus = []; for (const m of b.text.matchAll(WORDS)) { const w = trLower(m[0]); if (w.length >= 4 && ((!dict.has(w) && !morphKnown(w, dict, 2)) || abbyySupheli(w, V, dict) || /l[ae]rt[ae]$/.test(w))) sus.push(w); }
    if (/\p{L}{4} l[ae](?!\p{L})/u.test(b.text)) sus.push('le'); hepsi.has(b.page) ? hepsi.get(b.page).push(b) : hepsi.set(b.page, [b]);   // 2. kosul: gercek sozcuk ama bilinen OCR kaliplariyla (rı->n, ın->m) baska bir sozcuge benziyor; yalniz DOGRULAMA adayi (degistirilmez)   // 2. kosul: gercek sozcuk ama "ları/leri" -> "lan/len" ABBYY kalibi olabilir; yalniz DOGRULAMA adayi (degistirilmez)
    if (sus.length) { if (!byPage.has(b.page)) byPage.set(b.page, []); byPage.get(b.page).push(b); cnt.set(b.page, (cnt.get(b.page) || 0) + sus.length); for (let q = b.page + 1; q <= (b.sonSayfa || 0); q++) { if (!byPage.has(q)) byPage.set(q, []); cnt.set(q, (cnt.get(q) || 0) + 1); } } }
  for (const b of blocks) if (b.type === 'fig' && b.satir) { if (!byPage.has(b.page)) byPage.set(b.page, []); cnt.set(b.page, (cnt.get(b.page) || 0) + 5); }   // satir resmi olan sayfa da okunur
  const sim = (a, b, tol) => { if (Math.abs(a.length - b.length) > tol) return false; return lev(a, b) <= tol; };
  let pk = 0;
  // iki sayfa ayni anda okunur (ilk sayfa islenirken sonraki cihazda okunmaya baslar)
  const cached = pg => !!(imageText.cached && imageText.cached(pg)), entries = [...byPage].sort((a, b) => (cached(b[0]) - cached(a[0])) || (cnt.get(b[0]) - cnt.get(a[0]))), jobs = new Map(), launch = i => { if (i < entries.length && !jobs.has(i) && !isCancelled() && !overBudget()) jobs.set(i, (async () => { try { return await imageText(entries[i][0], i + 1, entries.length); } catch { return null; } })()); };
  const okunan = [];   // once sayfalar okunur, sonra eslenir: sayfa sonunda bolunen paragrafin devami sonraki sayfanin okumasinda aranir
  launch(0); launch(1);
  for (let ei = 0; ei < entries.length; ei++) {
    const [pg, bl] = entries[ei];
    if (isCancelled() || overBudget()) { info.skipped = entries.length - ei; if (overBudget()) info.timeLimit = true; break; }
    launch(ei + 1); launch(ei + 2);
    let txt = null;
    try { const left = budgetMs > 0 ? Math.max(0, budgetMs - (Date.now() - T0v)) : 0; const job = jobs.get(ei);
      txt = budgetMs > 0 ? await Promise.race([job, new Promise(res => setTimeout(() => res(undefined), left))]) : await job;
      if (txt === undefined) { info.skipped = entries.length - ei; info.timeLimit = true; break; } } catch { txt = null; } jobs.delete(ei); pk++;
    if (txt == null) { info.failedPages++; continue; }
    info.pages++; okunan.push([pg, hepsi.get(pg) || bl, txt]);
    if (ei === entries.length - 1 && !info.sapkaEk) { info.sapkaEk = -1;   // okunan sayfalarda sapkalar kayipsa, henuz okunmayan ve sapka alabilecek kelime iceren sayfalar da okunur
      const say = t => [...String(t).matchAll(WORDS)].filter(m => /[âîû]/.test(trLower(m[0])) && dict.has(trLower(m[0]))).length; let g = 0, p = 0; for (const [, bs, t] of okunan) { g += say(t); p += bs.reduce((q, b) => q + say(b.text || ''), 0); }
      if (g >= 3 && p < g * 0.5) { const var_ = new Set(entries.map(x => x[0])), ek = [...hepsi].filter(([q, bs]) => !var_.has(q) && bs.some(b => [...b.text.matchAll(WORDS)].some(m => sapkaAdayi(trLower(m[0]), dict)))); entries.push(...ek); info.sapkaEk = ek.length; launch(ei + 1); launch(ei + 2); } }
  }
  // Dipnotlu sayfada govde ile dipnot ayri dizidir: sayfa asan paragraf aradaki dipnotlarin uzerinden atlamak zorunda kalmasin
  const dnAyir = (pg, T) => { const D = info0 && info0.get(pg); if (!D || D.length < 3) return [T, T]; const L = T.map(trLower);
    for (let w = 0; w === 0 || w + 8 <= D.length; w += 4) { const P = D.slice(w, w + 8); let en = 0, yer = -1; for (let j = 0; j < L.length; j++) { let n = 0; for (let k = 0; k < P.length; k++) if (L[j + k] && (L[j + k] === P[k] || (P[k].length > 3 && lev(L[j + k], P[k]) <= 2))) n++; if (n > en) { en = n; yer = j; } } if (en >= Math.max(3, 0.6 * P.length)) { const q = Math.max(0, yer - w); return [T.slice(0, q), T.slice(q)]; } }   // ilk kelimeler bozuksa (Yunanca, Latince) sonraki kelimelerden geri sayilir
    return [T, T]; };
  const metin = new Map(okunan.map(([pg, , t]) => [pg, t])), hamTok = t => [...String(t).replace(/(\p{L})[-\u00AD]\s*\n\s*(\p{L})/gu, '$1$2').matchAll(WORDS)].map(m => m[0]);
  // sayfa olcumu (duzeltmeden ONCE): PDF ve goruntu metni ne kadar ayri, kac kelime supheli
  info.sayfaOlcum = okunan.map(([pg, bl, t]) => { const a = (bl || []).flatMap(b => [...(b.text || '').matchAll(WORDS)].map(m => trLower(m[0]))), o = hamTok(t).map(trLower), S = new Map(); for (const w of o) S.set(w, (S.get(w) || 0) + 1); let ortak = 0; for (const w of a) if (S.get(w)) { ortak++; S.set(w, S.get(w) - 1); }
    const uz = a.filter(w => w.length >= 4), sup = uz.filter(w => !dict.has(w) && !morphKnown(w, dict, 2)).length; return { s: pg, pdf: a.join('').length, ocr: o.join('').length, fark: a.length ? Math.round(100 * (1 - ortak / a.length)) : null, supheli: uz.length ? Math.round(100 * sup / uz.length) : 0 }; });
  const uzat = (b, pg, T) => { for (let q = pg + 2; q <= (b.sonSayfa || 0) && metin.has(q); q++) { const h = dnAyir(q, hamTok(metin.get(q))); T = [...T, ...h[b.cls === 'fn' ? 1 : 0]]; } return T; };   // ucuncu ve sonraki sayfalar
  for (const [pg, bl, txt] of okunan) {
    const h1 = dnAyir(pg, hamTok(txt)), h2 = metin.has(pg + 1) ? dnAyir(pg + 1, hamTok(metin.get(pg + 1))) : [[], []], bolunen = h1[0] !== h1[1] || h2[0] !== h2[1], hepsiT = bolunen ? null : hamTok(txt + (metin.has(pg + 1) ? '\n' + metin.get(pg + 1) : '')), govdeT = bolunen ? [...h1[0], ...h2[0]] : null, notT = bolunen ? [...h1[1], ...h2[1]] : null;
    const toks = [...String(txt).replace(/(\p{L})[-\u00AD]\s*\n\s*(\p{L})/gu, '$1$2').matchAll(WORDS)].map(m => trLower(m[0])), tw = new Set(toks), cand = [], bg = new Set();
    for (let k = 0; k + 1 < toks.length; k++) bg.add(toks[k] + ' ' + toks[k + 1]);
    const tri = new Map(); for (let k = 1; k + 1 < toks.length; k++) { const key = toks[k - 1] + '|' + toks[k + 1]; if (!tri.has(key)) tri.set(key, new Set()); tri.get(key).add(toks[k]); }
    for (const w of tw) if (w.length >= 4 && (known(w) || morphKnown(w, dict, 2, 0, true))) cand.push(w);
    const caseLike = (w0, t) => (w0.length > 1 && w0.replace(/[lI1iı]/g, 'X') === w0.replace(/[lI1iı]/g, 'X').toLocaleUpperCase('tr') && (w0.match(/\p{Lu}/gu) || []).length >= 2 ? t.toLocaleUpperCase('tr') : /^\p{Lu}/u.test(w0) ? t[0].toLocaleUpperCase('tr') + t.slice(1) : t);
    for (const b of bl) {
      let ch = false, partner = new Map();
      const sd = siraDuzelt(b, uzat(b, pg, hepsiT || (b.cls === 'fn' ? notT : govdeT)), dict, V); if (sd.edits.length) { applyEdits(b.runs, sd.edits); ch = true; for (const [, , y, x] of sd.edits) { info.fixed++; info.sira = (info.sira || 0) + 1; if (/[âîû]/.test(trLower(y)) && !/[âîû]/.test(trLower(x))) info.sapka = (info.sapka || 0) + 1; if (info.log.length < 6000) info.log.push([pg, x, y]); st.corrected++; if (st.report && st.report.length < 6000) st.report.push({ page: pg, from: x, to: y, act: 'düzeltildi (sayfa görüntüsünde aynı yerdeki kelime)', seviye: 'yüksek' }); } }
      const kay = o => { let d = 0; for (const [s0, e0, y] of sd.edits) if (s0 <= o) d += y.length - (e0 - s0); return o + d; }, karar = new Map(); for (const [o, y] of sd.karar) if (!sd.edits.some(([s0, e0]) => o >= s0 && o < e0)) karar.set(kay(o), y); const degisti = new Set(sd.edits.map(([s0, e0, y]) => kay(s0) - (y.length - (e0 - s0))));
      const repl = (w0, off, whole) => {
        const w = trLower(w0);
        if (w.length === 3 && !dict.has(w) && !tw.has(w)) { const y = partner.get(off); if (y && y !== w && /^\p{L}+$/u.test(w0)) { const out = caseLike(w0, y); ch = true; info.fixed++; info.aligned = (info.aligned || 0) + 1; info.alignedShort = (info.alignedShort || 0) + 1; if (info.log.length < 6000) info.log.push([pg, w0, out]); st.corrected++; if (st.report && st.report.length < 6000) st.report.push({ page: pg, from: w0, to: out, act: 'düzeltildi (sayfa görüntüsüyle sıra hizalı doğrulandı)', seviye: 'yüksek' }); return out; } return w0; }
        if (w.length >= 4 && dict.has(w) && !tw.has(w)) {   // sozluk kelimesi ama bilinen OCR kalibi: sayfa goruntusu yalniz TEK kalip-varyantini okuyorsa (kaynak katman farkli, goruntu farkli) degisir
          const pv0 = (whole.slice(0, off).match(/(\p{L}+)\P{L}*$/u) || [])[1], nx0 = (whole.slice(off + w0.length).match(/^\P{L}*(\p{L}+)/u) || [])[1];
          const vs = abbyyVaryantlar(w, V, dict).filter(v => (pv0 && bg.has(trLower(pv0) + ' ' + v)) || (nx0 && bg.has(v + ' ' + trLower(nx0))));   // ayni KONUMDA: komsu kelime goruntude de yaninda (sayfanin baska yerindeki kelime kanit sayilmaz)
          if (vs.length === 1) { const out = caseLike(w0, vs[0]); ch = true; info.fixed++; info.kalip = (info.kalip || 0) + 1; if (info.log.length < 6000) info.log.push([pg, w0, out]); st.corrected++; if (st.report && st.report.length < 6000) st.report.push({ page: pg, from: w0, to: out, act: 'düzeltildi (sayfa görüntüsüyle doğrulandı, rı/ın kalıbı)', seviye: 'yüksek' }); return out; } }
        if (w.length < 4 || dict.has(w) || morphKnown(w, dict, 2)) return w0;
        if (tw.has(w)) { info.same = (info.same || 0) + 1; return w0; }   // sayfa goruntusunde de ayni yaziliyor: kaynak PDF'te de boyle (ozel ad / kaynak hatasi olabilir), degistirilmez
        if (gecerliCekim(w, dict)) { info.korunan = (info.korunan || 0) + 1; info.unresolved++; if (info.open.length < 6000) info.open.push([pg, w0, 'farkli']); return w0; }   // gecerli cekim: goruntu farkli okudu, kelime korunur, kontrol listesine yazilir
        const open = () => { const y = partner.get(off); if (y && y !== w) { const out = caseLike(w0, y); ch = true; info.fixed++; info.aligned = (info.aligned || 0) + 1; if (info.log.length < 6000) info.log.push([pg, w0, out]); st.corrected++; if (st.report && st.report.length < 6000) st.report.push({ page: pg, from: w0, to: out, act: 'düzeltildi (sayfa görüntüsüyle sıra hizalı doğrulandı)', seviye: 'yüksek' }); return out; }
          info.unresolved++; const cls = toks.length < 15 ? 'belirsiz' : 'farkli'; if (cls === 'belirsiz') info.unclear = (info.unclear || 0) + 1; if (info.open.length < 6000) info.open.push([pg, w0, cls]); return w0; };
        const pv = (whole.slice(0, off).match(/(\p{L}+)\P{L}*$/u) || [])[1], nx = (whole.slice(off + w0.length).match(/^\P{L}*(\p{L}+)/u) || [])[1];
        const P = pv && trLower(pv), N = nx && trLower(nx);
        // 1) yapisik kelime: "Kıskançlıkve" -> "Kıskançlık ve" (harf kaybi yok; goruntude on ek taninan kelime olarak geciyor)
        for (const t of cand) if (w.length > t.length + 1 && w.startsWith(t)) { const rest = w.slice(t.length); if (rest.length >= 2 && dict.has(rest) && tw.has(rest) && bg.has(t + ' ' + rest)) { ch = true; info.fixed++; info.glue = (info.glue || 0) + 1; if (info.log.length < 6000) info.log.push([pg, w0, caseLike(w0, t) + ' ' + w0.slice(t.length)]); st.corrected++; return caseLike(w0, t) + ' ' + w0.slice(t.length); } }
        for (const t of cand) if (w.length > t.length && w.endsWith(t)) { const rest = w.slice(0, w.length - t.length); if (rest.length <= 3 && ['o', 'bu', 'şu', 've', 'de', 'da', 'ki', 'mi', 'mı', 'mu', 'mü', 'ya', 'ne', 'çok', 'daha'].includes(rest) && bg.has(rest + ' ' + t)) { ch = true; info.fixed++; info.glue = (info.glue || 0) + 1; if (info.log.length < 6000) info.log.push([pg, w0, w0.slice(0, rest.length) + ' ' + w0.slice(rest.length)]); st.corrected++; return w0.slice(0, rest.length) + ' ' + w0.slice(rest.length); } }
        // 2) konum capasi: onceki ve sonraki kelime goruntude de ayni, aradaki kelime tek ve taninan ise (cok harf bozulsa bile) o kelime alinir
        if (P && N && tri.has(P + '|' + N)) { const mids = [...tri.get(P + '|' + N)].filter(t => t !== w && known(t) && yakinMi(w, t));
          if (mids.length === 1) { const out = caseLike(w0, mids[0]); ch = true; info.fixed++; info.anchor = (info.anchor || 0) + 1; if (info.log.length < 6000) info.log.push([pg, w0, out]); st.corrected++; return out; } }
        // i/ı/l/I/1 birbirine karisan harf sinifi: kelime yalniz bu harflerin farkiyla goruntudeki taninan TEK kelimeyle ayni ise (bllmezslnlz = bilmezsiniz) kac harf farkli olursa olsun alinir
        { const cf = x => x.replace(/[lıiI1İ|]/g, 'i'), cw = cf(w); if (cw !== w || /[li1]/.test(w)) { const same = cand.filter(t => t !== w && t.length === w.length && cf(t) === cw); if (same.length === 1 && lev(w, same[0]) >= 1) { const out = caseLike(w0, same[0]); ch = true; info.fixed++; info.conf = (info.conf || 0) + 1; if (info.log.length < 6000) info.log.push([pg, w0, out]); st.corrected++; return out; } } }
        // rn <-> m karisikligi (ClearScan/OCR): "şernalara" -> "şemalara". Yalniz kelime sozlukte yoksa, tum rn->m degisimleri sozlukte taninan TEK kelime uretiyorsa ve ozel isim degilse (gorunum kaniti: goruntude yazim bu degil)
        if (w.length >= 6 && w.includes('rn') && !/^\p{Lu}/u.test(w0)) { const alts = new Set(); let idx = -1; while ((idx = w.indexOf('rn', idx + 1)) >= 0) alts.add(w.slice(0, idx) + 'm' + w.slice(idx + 2)); const ok = [...alts].filter(t => dict.has(t) || morphKnown(t, dict, 3, 0, true) || (V.T.get(t) || 0) >= 2);
          if (ok.length === 1 && alts.size === 1) { const out = caseLike(w0, ok[0]); ch = true; info.fixed++; info.rnm = (info.rnm || 0) + 1; if (info.log.length < 6000) info.log.push([pg, w0, out]); st.corrected++; return out; } }
        const tol = w.length >= 9 ? 2 : 1;
        const hits = cand.filter(t => t !== w && Math.abs(t.length - w.length) <= tol && lev(w, t) <= tol && !(w.startsWith(t) && w.length - t.length >= 2));   // uc harf silerek kelime kisaltma yok
        let hh = hits;
        if (hh.length !== 1 && w.length >= 6) { const h2 = cand.filter(t => t !== w && Math.abs(t.length - w.length) <= 2 && lev(w, t) <= 2 && !(w.startsWith(t) && w.length - t.length >= 2) && ((P && bg.has(P + ' ' + t)) || (N && bg.has(t + ' ' + N)))); if (h2.length === 1) hh = h2; }   // 2 harf farkta yalniz baglam kanitiyla
        if (hh.length !== 1) return open();
        const t = hh[0], ctx = (P && bg.has(P + ' ' + t)) || (N && bg.has(t + ' ' + N));
        if (!ctx && w.length < 7) return open();   // kisa kelimede baglam kaniti sart
        const out = caseLike(w0, t);
        ch = true; info.fixed++; if (ctx) info.ctx = (info.ctx || 0) + 1; if (info.log.length < 6000) info.log.push([pg, w0, out]); st.corrected++; if (st.report && st.report.length < 6000) st.report.push({ page: pg, from: w0, to: out, act: 'düzeltildi (sayfa görüntüsüyle doğrulandı)', seviye: 'yüksek' }); return out; };
      { const joined = b.runs.map(r => r.t).join(''), edits = [];
        const wa = [...joined.matchAll(WORDS)].map(m => ({ w: trLower(m[0]), off: m.index })); partner = alignedPartners(wa, toks, x => dict.has(x) || morphKnown(x, dict, 2), lev); { const at = new Map(wa.map(x => [x.off, x.w])); for (const [o, y] of [...partner]) if (!yakinMi(at.get(o), y) || noktasiz(y, dict)) partner.delete(o); }
        joined.replace(WORDS, (w0, off, whole) => { if (degisti.has(off) || /^[IVXl]+$/.test(w0)) return w0; const say = [info.log.length, info.fixed, st.corrected, st.report ? st.report.length : 0]; const o = repl(w0, off, whole), y0 = karar.get(off), oncekiKisa = /(?<!\p{L})\p{L}{1,2} $/u.test(whole.slice(0, off)) && !dict.has(trLower((whole.slice(0, off).match(/(\p{L}+) $/u) || [])[1] || '')) && trLower(o).length > w0.length;
          let op = 0; { const a = trLower(w0), c = trLower(o); while (op < a.length && a[op] === c[op]) op++; } const xk = trLower(w0), ok2 = trLower(o), baskaEk = !y0 && op >= 5 && op >= xk.length - 4 && /^\p{L}+$/u.test(o) && xk.slice(op) !== '' && kalipIskelet(xk) !== kalipIskelet(ok2) && gorunus(xk) !== gorunus(ok2) && !okunamaz(xk);   // "kaynaşmasını" / "kaynaşmasında": sayfadaki baska bir cekim, harf hatasi degil
          if (o !== w0 && (oncekiKisa || baskaEk || (!/ /.test(o) && !kanitli(trLower(w0), trLower(o), dict, V)) || (y0 && lev(trLower(o), y0) >= lev(trLower(w0), y0)))) { info.log.length = say[0]; info.fixed = say[1]; st.corrected = say[2]; if (st.report) st.report.length = say[3]; info.unresolved++; return w0; }   // goruntudeki ayni yerdeki kelimeden uzaklastiran ya da bolunmus kelimenin parcasini tamamlayan degisiklik yapilmaz
          if (o !== w0) edits.push([off, off + w0.length, o]); return w0; }); applyEdits(b.runs, edits); }
      if (ch) b.text = b.runs.map(r => r.t).join('');
    }
  }
  const yun = await yunancaGec(blocks, metin, hepsi, dict, imageText, st, info, () => isCancelled() || overBudget());
  satirYaziya(blocks, metin, dict, info); if (yun) satirYaziya(blocks, new Map([...yun].map(([pg, y]) => [pg, y.s.map(l => l.map(x => x.t).join(' ')).join('\n')])), dict, info, yun);
  return info;
}
// OCR'li belgede rakam yerine okunan kucuk l: "l 8 l 3'te" -> "1813'te", "20 l l" -> "2011", "… 7 l" -> "… 71". "5 l su" (litre) ve harfe bitisik l'ye dokunulmaz.
function rakamL(t) {
  return t.replace(/(?<![\p{L}\d'’.,])[l\d](?: ?[l\d]){1,3}(?![\p{L}\d]| ?[l\d](?!\p{L}))/gu, (m, off) => { if (!m.includes('l') || !/\d/.test(m)) return m; const rk = (m.match(/\d/g) || []).length; if (rk < 2 && !/^l ?\d$/.test(m) && !/…\s*$/.test(t.slice(0, off))) return m; if (/^\d+ l$/.test(m) && !/…\s*$/.test(t.slice(0, off))) return m; return m.replace(/ /g, '').replace(/l/g, '1'); })
    .replace(/(?<![\d.,] ?)1 ([89]\d\d)(?! ?[\d]|[.,]\d)/g, '1$1').replace(/^(\s*)(\d) (\d{1,2}|\d \d)(?= ?[\[(] ?:)/, (m, a, b, c) => a + b + c.replace(' ', ''))   // "1 995." -> "1995.", dipnot basi "1 27 (:" -> "127 (:"
    .replace(/(…\s*)(\d(?: \d){1,2}|\d \d\d|\d\d \d)\s*$/u, (m, a, b) => a + b.replace(/ /g, ''));
}
// Acilis tirnagi "u" okunmus: uirade" -> "irade". Yalniz kelime u ile taninmiyor, u'suz taniniyor ve kapanis tirnagi var, oncesinde acilis yoksa.
function tirnakU(blocks, dict, st) {
  for (const b of blocks) { if ((b.type !== 'p' && b.type !== 'h') || !b.runs) continue; let ch = false;
    for (const r of b.runs) r.t = r.t.replace(/(?<![\p{L}\d"“'’])u(\p{L}{3,})((?: [\p{L},]+){0,6}["”])/gu, (m, w, k) => { const lw = trLower(w); if (dict.has('u' + lw) || dict.has('v' + lw) || dict.has('ü' + lw) || morphKnown('u' + lw, dict, 2) || !(dict.has(lw) || morphKnown(lw, dict, 2))) return m; ch = true; st.corrected++; if (st.report && st.report.length < 6000) st.report.push({ page: b.page, from: 'u' + w, to: '"' + w, act: 'düzeltildi (açılış tırnağı harf okunmuştu)', seviye: 'yüksek' }); return '"' + w + k; });
    if (ch) b.text = b.runs.map(r => r.t).join(''); }
}
function countSplits(blocks) {   // kuru calistirma: belgede kac bolunmus kelime var?
  const V = vocabOf(blocks), st = { merged: 0, corrected: 0, samples: [] };
  for (const b of blocks) if (b.type === 'p') for (const r of b.runs) mergeSplits(r.t, V, st);
  return { n: st.merged, total: V.total };
}

// ---------------------------------------------------------------- XHTML uretimi
function runsHtml(runs, hrefOf) {
  // ardisik ayni stilleri birlestir
  const m = []; for (const r of runs) { const l = m[m.length - 1]; if (l && !!l.b === !!r.b && !!(l.i || l.ie) === !!(r.i || r.ie) && !!l.sup === !!r.sup && !!l.sub === !!r.sub && JSON.stringify(l.link || null) === JSON.stringify(r.link || null)) l.t += r.t; else m.push({ ...r }); }
  let out = '';
  for (const r of m) {
    if (!r.t) continue;
    const ws = r.t.match(/^(\s*)([\s\S]*?)(\s*)$/); const lead = ws[1] ? ' ' : '', trail = ws[3] ? ' ' : '';
    if (!ws[2]) { out += ' '; continue; }
    let h = esc(ws[2]);
    if (r.b) h = `<b>${h}</b>`; if (r.i || r.ie) h = `<i>${h}</i>`; if (r.sup) h = `<sup>${h}</sup>`; else if (r.sub) h = `<sub>${h}</sub>`;
    const href = r.link ? hrefOf(r.link) : null;
    if (href) h = `<a href="${esc(href)}">${h}</a>`;
    out += lead + h + trail;
  }
  return out.trim();
}

const CSS_KLASIK = `body{line-height:1.5;margin:0;padding:0 .2em}
h1,h2,h3,h4{font-weight:bold;line-height:1.25;text-align:start;hyphens:none;page-break-after:avoid;break-after:avoid}
h1{font-size:1.6em;margin:1.4em 0 .7em;page-break-before:always;break-before:page}
h2{font-size:1.3em;margin:1.2em 0 .5em}h3{font-size:1.12em;margin:1em 0 .4em}h4{font-size:1em;margin:.9em 0 .3em}
p{margin:0;text-indent:1.2em;widows:2;orphans:2;hyphens:none;-webkit-hyphens:none;-epub-hyphens:none}
p.n,h1+p,h2+p,h3+p,h4+p,figure+p{text-indent:0}
body.j p{text-align:justify}body.j p.c,body.j p.fn,body.j p.li,body.j p.v{text-align:start}body.j p.c{text-align:center}
p.c{text-align:center;text-indent:0;margin:.6em 0}
p.q{margin:.6em 1.5em;text-indent:0;font-size:.95em}
p.v{margin:0 0 1em 0;text-indent:0;text-align:start;page-break-inside:avoid;break-inside:avoid}
p.v span.vl{display:block;margin-left:1.5em;text-indent:-1.5em}
p.li{text-indent:-1em;margin:.25em 0 .25em 1.2em}
p.fn{font-size:.8em;text-indent:0;margin:.35em 0}
figure{margin:1em 0;padding:0;text-align:center;page-break-inside:avoid;break-inside:avoid}
figure img{max-width:100%;height:auto}
span.pg{display:block;height:0;width:0;overflow:hidden}
`;
// "Dengeli yogunluk" okuma duzeni (varsayilan): yazi boyutunu KENDISI BELIRLEMEZ (okuyucunun yazi boyutu ayari gecerli kalir);
// satir araligi 1.45-1.55, yan bosluk %5-7 (ekran genisligine gore), harf araligi .01em, paragraflar arasinda ince bosluk, uzun satirlar sinirli.
const sub = (str, a, b) => { if (!str.includes(a)) throw new Error('CSS kalibi bulunamadi: ' + a); return str.replace(a, b); };
const CSS_DENGELI = sub(sub(CSS_KLASIK,
  'body{line-height:1.5;margin:0;padding:0 .2em}',
  'html{-webkit-text-size-adjust:100%;text-size-adjust:100%}\nbody{box-sizing:border-box;line-height:1.5;margin:0 auto;padding:0 6%;max-width:50em;letter-spacing:.01em}'),
  'p{margin:0;text-indent:1.2em;', 'p{margin:0 0 .4em;text-indent:1.2em;') + `@media (max-width:430px){body{padding:0 5%;line-height:1.46}}
@media (min-width:431px) and (max-width:700px){body{padding:0 6%;line-height:1.5}}
@media (min-width:701px){body{padding:0 7%;line-height:1.54}}
`;
// "Siki" okuma duzeni (varsayilan): ekrana daha cok satir; satir araligi 1.35, dar yan bosluk (%3.5-5), harf/kelime araligi normal,
// paragraf alt boslugu .35em. Yazi boyutu, yazi tipi ve tema KILITLENMEZ (!important, sabit olcu ve yukseklik yok); serif yalniz "Orijinal" yazi tipinde gecerli olur.
const CSS_SIKI = sub(sub(CSS_KLASIK,
  'body{line-height:1.5;margin:0;padding:0 .2em}',
  'html{-webkit-text-size-adjust:100%;text-size-adjust:100%}\nbody{box-sizing:border-box;font-family:Georgia,Baskerville,"Times New Roman",serif;line-height:1.28;margin:0 auto;padding:0 3%;max-width:50em}'),
  'p{margin:0;text-indent:1.2em;', 'p{margin:0;text-indent:1.5em;') + `/* klasik basili kitap gorunumu: iki yana yasli duzyazi, 1.5em girinti, ortali kalin serif basliklar; siir/alinti/liste/dipnot/ortali blok bozulmaz */
h1,h2,h3,h4{text-align:center;font-family:Georgia,Baskerville,"Times New Roman",serif}
p,li,blockquote{line-height:inherit}
p{font-size:.74em}p.q{font-size:.7em}p.fn{font-size:.6em}
p{text-align:justify;-webkit-hyphens:auto;-epub-hyphens:auto;hyphens:auto}
p.c,p.fn,p.li,p.v,p.q{text-align:start;-webkit-hyphens:none;-epub-hyphens:none;hyphens:none}
ol.nl{font-size:.74em;list-style:none;margin:.3em 0;padding:0 0 0 1.6em}ol.nl li{list-style:none;margin:.2em 0;text-indent:-1.6em;text-align:start;-webkit-hyphens:none;-epub-hyphens:none;hyphens:none}
p.c{text-align:center}
@media (max-width:430px){body{padding:0 2.5%;line-height:1.27}}
@media (min-width:431px) and (max-width:700px){body{padding:0 3.5%;line-height:1.28}}
@media (min-width:701px){body{padding:0 6%;line-height:1.31}}
`;
const CSS_TOC = 'table.tb{border-collapse:collapse;margin:1em 0;font-size:.92em}table.tb td{border-bottom:1px solid #999;padding:.3em .7em .3em 0;text-align:left;vertical-align:top}\np.toc{text-indent:-1.5em;margin:.15em 0 .15em 1.5em;text-align:start;-webkit-hyphens:none;-epub-hyphens:none;hyphens:none}\n';
// yogunluk: yalniz "Siki" duzende; normal = degisiklik yok (satir araligi ve paragraf yazisi daha dar/genis)
const DENS = { yogun: ['p{font-size:.68em}p.q{font-size:.64em}p.fn{font-size:.56em}', 'html body{line-height:1.22}'], rahat: ['p{font-size:.84em}p.q{font-size:.8em}p.fn{font-size:.68em}', 'html body{line-height:1.38}'] };
export const cssFor = (layout, density = 'normal') => {
  if (layout === 'klasik') return CSS_KLASIK;
  if (layout === 'dengeli') return CSS_DENGELI + CSS_TOC;
  const d = DENS[density]; return CSS_SIKI + CSS_TOC + (d ? d.join('\n') + '\n' : '');
};

// ---------------------------------------------------------------- ana akis
// Bir sayfanin (ya da ornek sayfanin) bosluk ayarina gore metin olcumleri: harf dizisi (gercek kayip kontrolu), bilinmeyen kelime, suphelenilen yanlis ayrilma/birlesme. Deterministik, sozluk yalniz YARDIMCI.
function spaceMetrics(items, cfg, dict) {
  const txt = buildLines(items.filter(i => !i.rot), cfg.gapThr, cfg.explicit).filter(l => l.kind === 't').map(l => l.text).join(' ');
  const toks = txt.match(/\p{L}+/gu) || [], r = { kelime: toks.length, total: 0, known: 0, joinable: 0, glued: 0, shortUnk: 0, letters: toks.join('') };
  if (!dict) return r;
  const kn = w => dict.has(w) || morphKnown(w, dict, 2), glueSplit = w => { for (let k = 3; k <= w.length - 3; k++) if (dict.has(w.slice(0, k)) && dict.has(w.slice(k))) return true; return false; };
  for (const w of toks) { const lw = trLower(w); if (w.length >= 4) { r.total++; if (kn(lw)) r.known++; else if (lw.length >= 7 && glueSplit(lw)) r.glued++; } else if (!kn(lw)) r.shortUnk++; }
  for (let q = 0; q + 1 < toks.length; q++) { const x = trLower(toks[q]), y = trLower(toks[q + 1]); if ((x.length <= 3 || y.length <= 3) && (!kn(x) || !kn(y) || x.length + y.length >= 5) && dict.has(x + y)) r.joinable++; }
  return r;
}
export async function convertReflowable({ pdf, pdfjs, env, addFile, title, author, imgMaxW = 1500, jpegQ = 0.88, repair = 'auto', dict = null, layout = 'siki', density = 'normal',  imageText = null, onProgress = () => {}, isCancelled = () => false, isImageSkipped = () => false, imageBudgetMs = 60000, spaceMode = SPACE_MODE_VARSAYILAN }) {
  // son guvenlik agi: okunamayan karakter (U+FFFD) ve dahili isaret karakterleri metne sizmissa atilir; sayisi rapora yazilir (dogrulama bu yuzden reddetmez)
  const fffdResolve = dict ? makeFffdResolver(dict) : null;
  let sanitizedChars = 0; const sanitize = x => x.replace(/[\uFFFD\uFDD0-\uFDEF\uFFFE\uFFFF]/g, () => { sanitizedChars++; return ''; });
  const n = pdf.numPages; NFD_COUNT = 0;
  const T0m = Date.now(); MEM.canvasPx = 0; MEM.canvasMax = 0; MEM.crops = 0;
  const destPage = async dest => {
    try {
      let d = dest; if (typeof d === 'string') d = await pdf.getDestination(d);
      if (!Array.isArray(d) || !d.length) return 0;
      const r = d[0];
      const idx = (typeof r === 'object' && r !== null) ? await pdf.getPageIndex(r) : (Number.isInteger(r) ? r : -1);
      return idx >= 0 && idx < n ? idx + 1 : 0;
    } catch { return 0; }
  };
  if (!['eski', 'yeni', 'otomatik'].includes(spaceMode)) spaceMode = SPACE_MODE_VARSAYILAN;
  let spacing = await calibrateSpacing(pdf, n, spaceMode !== 'eski');
  // kelime boslugu modu: 'eski' (VARSAYILAN, onceki algoritma aynen; yeni kod yolu hic calismaz), 'yeni' (aday sinirlar icinde zorla), 'otomatik' (aday yalniz ayni sayfalarda kiyas basarili ise)
  spacing.mode = spaceMode; spacing.chosen = 'eski'; spacing.explicit = false; spacing.thrEski = spacing.thr; spacing.kontrol = { sayfa: 0, harfFarkli: 0, geri: [], ayrilmaSuphe: 0, birlesmeSuphe: 0 };
  if (spaceMode !== 'eski' && spacing.cand) {
    const cand = spacing.cand;
    if (cand.rejected) { spacing.neden = cand.rejected; }
    else {
      let take = spaceMode === 'yeni';
      if (dict && spacing.stratSamples.length) {
        const keep = NFD_COUNT, R = {};
        const glueSplit = w => { for (let k = 3; k <= w.length - 3; k++) if (dict.has(w.slice(0, k)) && dict.has(w.slice(k))) return true; return false; };
        for (const [k, cfg] of [['eski', { thr: spacing.thrEski, gapThr: spacing.gapThr, explicit: false }], ['yeni', { thr: cand.thr, gapThr: spacing.gapThr, explicit: true }]]) {
          const A = { kelime: 0, total: 0, known: 0, joinable: 0, glued: 0, shortUnk: 0 }, pageLetters = [];
          for (const sp of spacing.stratSamples) {
            try { const page = await pdf.getPage(sp); const pg = await extractPage(pdf, pdfjs, page, sp, { destPage: async () => 0, thr: cfg.thr, resolve: fffdResolve });
              const m = spaceMetrics(pg.items, cfg, dict); for (const f in A) A[f] += m[f]; pageLetters.push(m.letters); page.cleanup(); } catch { pageLetters.push(null); }
          }
          R[k] = { sayfa: spacing.stratSamples.length, kelime: A.kelime, bilinen: A.known, bilinmeyen: A.total - A.known, oran: A.total ? +(A.known / A.total).toFixed(4) : 0, yanlis_birlesme_suphe: A.glued, yanlis_ayrilma_suphe: A.joinable, kisa_bilinmeyen_parca: A.shortUnk, esik: +cfg.thr.toFixed(3), pageLetters };
        }
        NFD_COUNT = keep;
        // gercek kelime kaybi: bosluk degisikligi HARF dizisini degistirmemeli (sayfa basina)
        let lossPages = 0, lossLetters = 0;
        R.eski.pageLetters.forEach((a, ix) => { const b = R.yeni.pageLetters[ix]; if (a == null || b == null) return; if (a !== b) { lossPages++; lossLetters += Math.max(0, a.length - b.length); } });
        delete R.eski.pageLetters; delete R.yeni.pageLetters;
        const gain = R.eski.bilinmeyen - R.yeni.bilinmeyen, splitUp = R.yeni.yanlis_ayrilma_suphe - R.eski.yanlis_ayrilma_suphe, joinUp = R.yeni.yanlis_birlesme_suphe - R.eski.yanlis_birlesme_suphe;
        const why = []; if (lossPages) why.push('harf kaybi/degisimi ' + lossPages + ' sayfada'); if (gain <= 0) why.push('bilinmeyen kelime azalmadi'); if (splitUp > gain / 2) why.push('suphelenilen yanlis ayrilma artisi (' + splitUp + ') kazancin yarisini (' + gain / 2 + ') asiyor'); if (joinUp > 0) why.push('suphelenilen yanlis birlesme artti'); if (R.yeni.oran < R.eski.oran) why.push('sozluk bilinen orani dustu');
        spacing.scores = { ...R, gercek_kayip: { sayfa: lossPages, harf: lossLetters }, kazanc: gain, ayrilma_artis: splitUp, birlesme_artis: joinUp, kabul: !why.length, ret_nedenleri: why };
        if (spaceMode === 'otomatik') { take = !why.length; if (!take) spacing.neden = why.join('; '); }
      } else if (spaceMode === 'otomatik') { take = false; spacing.neden = 'sozluk/ornek sayfa yok: kiyas yapilamadi, eski algoritma'; }
      if (take) { spacing.chosen = 'yeni'; spacing.thr = cand.thr; spacing.explicit = true; }
    }
  } else if (spaceMode !== 'eski') spacing.neden = 'aday yok';
  const pages = [], failed = [], errors = [], egimOrnek = []; let figCount = 0, figures = [];
  for (let i = 1; i <= n; i++) {
    if (isCancelled()) throw new Error('İptal edildi');
    const page = await pdf.getPage(i);
    let pg;
    try {
      pg = await extractPage(pdf, pdfjs, page, i, { destPage, thr: spacing.thr, resolve: dict ? fffdResolve : null });
      if (!pg.ocr) { const g = new Map(); for (const o of pg.items) { if (!o.fn || o.rot) continue; const k = (o.s.match(/\p{L}/gu) || []).length; if (k >= 3) g.has(o.fn) ? g.get(o.fn).push({ n: i, fn: o.fn, x: o.x, x1: o.x1, base: o.base, fs: o.fs, k }) : g.set(o.fn, [{ n: i, fn: o.fn, x: o.x, x1: o.x1, base: o.base, fs: o.fs, k }]); } for (const l of g.values()) egimOrnek.push(...l.sort((a, b) => b.k - a.k).slice(0, 5)); }
      let pexp = spacing.explicit;
      if (spacing.chosen === 'yeni') {   // TUM KITAP kontrolu (her sayfa, deterministik harf dizisi): yeni ayar harf dizisini degistirirse (gercek kayip / uydurma harf) O SAYFA eski ayarla uretilir
        spacing.kontrol.sayfa++;
        const pgE = spacing.thr === spacing.thrEski ? pg : await extractPage(pdf, pdfjs, page, i, { destPage, thr: spacing.thrEski, resolve: dict ? fffdResolve : null });
        const mN = spaceMetrics(pg.items, { gapThr: spacing.gapThr, explicit: true }, dict), mE = spaceMetrics(pgE.items, { gapThr: spacing.gapThr, explicit: false }, dict);
        const why = []; if (mN.letters !== mE.letters) { why.push('harf dizisi degisti'); spacing.kontrol.harfFarkli++; }
        spacing.kontrol.ayrilmaSuphe += mN.joinable - mE.joinable; spacing.kontrol.birlesmeSuphe += mN.glued - mE.glued;   // yalniz RAPOR (sayfa duzeyinde gurultulu; karar vermez)
        if (why.length) { spacing.kontrol.geri.push({ sayfa: i, neden: why.join('; ') }); pexp = false; pg = pgE; }
      }
      const { regions, scan } = buildRegions(pg);
      // metin katmani olmayan / bozuk harfli sayfa: kullanici goruntu dogrulamayi actiysa sayfa cihazda okunur; okuma guvenilirse (cok sayida taninan kelime) metin olarak eklenir, degilse sayfa resmi kalir
      let rec = null;
      if (scan && imageText && dict && !isCancelled()) { let txt = null; try { txt = await imageText(i, 0, 0); } catch { txt = null; } rec = txt ? recoverScanText(txt, dict) : null; }
      if (rec) { pg.lines = [{ kind: 'o', paras: rec, group: 0, top: 0, bottom: pg.H, base: pg.H, fs: 0 }]; pg.scan = false; pg.lossy = false; pg.ocrText = true; }
      else {
      const swallowed = new Set(); regions.forEach(r => r.inside.forEach(it => swallowed.add(it)));
      const els = [];
      for (const it of pg.items) { if (!swallowed.has(it)) els.push(it); }
      for (const r of regions) {
        const name = `f${pad4(++figCount)}.${r.kind === 'vec' ? 'png' : 'jpg'}`;
        const bytes = await cropRegion(page, pdfjs, r, env, imgMaxW, jpegQ);
        await addFile(`OEBPS/images/${name}`, bytes);
        figures.push({ name, mime: r.kind === 'vec' ? 'image/png' : 'image/jpeg' });
        const satirIc = r.line ? [...(r.inside || [])].filter(i => i.s && i.s.trim()).sort((a, b) => a.x - b.x) : [];
        els.push({ kind: 'f', fig: name, satir: satirIc.length ? { t: satirIc.map(i => i.s).join(' '), x0: satirIc[0].x, x1: Math.max(...satirIc.map(i => i.x1)) } : null, x: r.x0, x1: r.x1, top: r.y0, bottom: r.y1, base: r.y1, fs: 0, s: '', rot: false });
      }
      liftDropCaps(els);
      // okuma sirasi
      const main = els.filter(e => !e.rot), rot = els.filter(e => e.rot);
      const groups = orderGroups(main, pg.W);
      pg.ngroups = groups.length;
      const lines = []; groups.forEach((g, gi) => { for (const L of yanYana(buildLines(g, spacing.gapThr, pexp), spacing.gapThr, pexp)) { L.group = gi + (L.alt || 0) / 10; lines.push(L); } });
      for (const L of buildLines(rot.map(r => ({ ...r, rot: false })), spacing.gapThr, pexp)) { L.group = -1; lines.push(L); }
      // OCR'li sayfada tek basina kalan simge satirlari ("/'", "(", "••") dekoratif harflerin cop kalintisidir
      if (pg.ocr) pg.lines = lines.filter(l => l.kind !== 't' || !/^[^\p{L}\p{N}]{1,3}$/u.test(l.text.trim()) || /^(.)\1*$/u.test(l.text.trim()));
      else pg.lines = lines;
      pg.scan = scan;
      }
    } catch (err) {
      failed.push(i); errors.push({ page: i, message: String((err && err.message) || err) });
      pg = { n: i, W: 1, H: 1, lines: [], items: [] };
    }
    delete pg.items; delete pg.imgs; delete pg.paths;
    pages.push(pg);
    page.cleanup();
    onProgress(i, n);
  }
  // Sayfalar bitti, kitap bitmedi: sonraki adimlar adiyla bildirilir (k: 0-1, bitis asamasindaki pay). Kisa ara, arayuzun cizilmesi ve "İptal"in duyulmasi icindir
  const asama = async (ad, k) => { onProgress(n, n, ad, k); await new Promise(r => setTimeout(r, 20)); if (isCancelled()) throw new Error('İptal edildi'); };
  // OCR'li kitap: metin katmani guvenilmez sayfalar (kapak, baslik, suslu sayfalar) sayfa goruntusu olarak eklenir
  const ocrPages0 = pages.filter(p => p.ocr).length, ocrDoc0 = ocrPages0 >= Math.max(1, 0.3 * n);
  const junkPages = ocrDoc0 ? findJunkPages(pages) : [];
  for (const pn of junkPages) {
    try {
      const pg = pages[pn - 1], page = await pdf.getPage(pn), name = `f${pad4(++figCount)}.jpg`;
      const bytes = await cropRegion(page, pdfjs, { x0: 0, y0: 0, x1: pg.W, y1: pg.H, kind: 'scan', dens: pg.dens }, env, imgMaxW, jpegQ);
      await addFile(`OEBPS/images/${name}`, bytes); figures.push({ name, mime: 'image/jpeg' });
      pg.lines = [{ kind: 'f', fig: name, items: [], top: 0, bottom: pg.H, base: pg.H, fs: 0, group: 0 }]; pg.junk = true; pg.scan = true; page.cleanup();
    } catch { /* goruntu alinamazsa metin kalir */ }
  }
  // Uretici bilgisi: metin katmani bir OCR programindan mi (Acrobat Paper Capture/ClearScan, ABBYY...)? Boyle dosyada metin gorunur yazi gibi durur ama taramadan okunmustur: onarim acilir, "guvenilir" denmez
  let ocrMeta = false; try { const inf = (await pdf.getMetadata()).info || {}; ocrMeta = /paper capture|clearscan|abbyy|finereader|tesseract|ocrmypdf|omnipage|readiris/i.test((inf.Producer || '') + ' ' + (inf.Creator || '')); } catch { /* bilgi yok */ }
  if (ocrMeta || ocrDoc0) for (const pg of pages) for (const l of pg.lines || []) if (l.kind === 't') { let ch = false; for (const r of l.runs) { const t = rakamL(r.t); if (t !== r.t) { r.t = t; ch = true; } } if (ch) l.text = l.runs.map(r => r.t).join(''); }
  let egim = null; if (egimOrnek.length && !isCancelled()) { await asama('İtalik yazılar aranıyor', 0.05); try { egim = await egimOlc(pdf, egimOrnek, env, isCancelled); } catch { egim = null; } }
  await asama('Paragraflar kuruluyor', 0.25);
  const { blocks, dropped, justified } = analyze(pages, { ocr: ocrDoc0, ocrMeta });
  const nfdMarks = NFD_COUNT, nfdDoc = nfdMarks >= 8;   // ayrisik (NFD) metin: ayri harf+isaret
  const srcLetters = pages.reduce((a, pg) => a + pg.lines.reduce((b, l) => b + (l.kind === 't' ? (l.text.match(/\p{L}/gu) || []).length : 0), 0), 0);
  for (const b of blocks) if (b.runs) { for (const r of b.runs) if (r.t && r.t.includes('\u00AD')) r.t = r.t.replace(/\u00AD/g, ''); if (b.text && b.text.includes('\u00AD')) b.text = b.text.replace(/\u00AD/g, ''); }   // artakalan yumusak tire (birlesmeyen satir sonu) silinir
  // OCR'li (taranmis + gorunmez metin katmani) kitap mi? Oyleyse bolunmus kelimeleri onar.
  const ocrPages = pages.filter(p => p.ocr).length, ocrDoc = ocrPages >= Math.max(1, 0.3 * n);
  let repairMode = repair, repairInfo = { mode: 'off', merged: 0, corrected: 0, samples: [], report: [], ocrPages, splitsFound: 0, nfdMarks, dict: !!dict, layout };
  if (repair === 'auto') {
    const c = countSplits(blocks); repairInfo.splitsFound = c.n;
    // OCR'li olarak algilanmasa da metin OCR hatasi doluysa (sozlukle sinanir: duzeltilebilir kelime sayisi) onarim acilir
    let probe = 0; if (dict && !(ocrDoc || nfdDoc)) { const V0 = vocabOf(blocks), st0 = { corrected: 0, merged: 0, samples: [], report: [] }; for (const b of blocks) if (b.type === 'p') dictFix(b.text, V0, dict, st0, b.page); probe = st0.corrected + (st0.spaced || 0) + fixMidCaps(blocks, dict, st0, true); const memo = new Map(); for (const b of blocks) if (b.type === 'p') karisanHarfPass(b.text, dict, { corrected: 0, get report() { probe++; return null; } }, b.page, memo); }
    repairInfo.probe = probe;
    repairMode = (ocrDoc || ocrMeta || nfdDoc || c.n >= Math.max(25, 0.002 * c.total) || probe >= 15) ? 'safe' : 'off';
  }
  await asama('Kelimeler düzeltiliyor', 0.35);
  buyukBaslikBirlestir(blocks);
  if (repair === 'auto' && repairMode === 'off') { const st0 = { merged: 0, corrected: 0, camel: 0, samples: [], report: [] }; repairOff(blocks, dict, st0); repairInfo = { ...repairInfo, camel: st0.camel, corrected: st0.corrected, midcap: st0.midcap || 0, samples: st0.samples, report: st0.report }; }
  if (repairMode === 'safe' || repairMode === 'full') { const st = repairBlocks(blocks, repairMode, dict, nfdDoc, title); repairInfo = { ...repairInfo, mode: repairMode, ...st };
    }
  if (dict && repairMode !== 'off') { const stD = { corrected: 0, report: repairInfo.report || [] }; const nd = fixDigitInWord(blocks, dict, stD); if (nd) { repairInfo.corrected = (repairInfo.corrected || 0) + stD.corrected; repairInfo.report = stD.report; repairInfo.digitFixed = nd; } }
  // sayfa goruntusuyle dogrulama (kullanici actiysa onarim kipinden bagimsiz calisir; yalniz goruntude de dogrulanan kelimeler degisir)
  if (dict) { const n = yabanciSatirBirlestir(blocks); if (n) repairInfo.yabanciBirlesen = n; }
  if (ocrDoc || ocrMeta) try { if (dict) noktaLeke(blocks, dict, repairInfo); romaEsszet(blocks, repairInfo); } catch { /* metin aynen kalir */ }
  if (imageText && dict && !isCancelled()) { const stI = { corrected: 0, report: repairInfo.report || [] }; try { await imageVerify(blocks, dict, imageText, stI, () => isCancelled() || isImageSkipped(), imageBudgetMs, new Map(pages.map(p => [p.n, (p.lines || []).filter(l => l.dn && l.dn !== 'resim').slice(0, 8).flatMap(l => [...l.text.matchAll(/\p{L}+/gu)].map(m => trLower(m[0]))).slice(0, 48)]).filter(x => x[1].length))); } catch (e) { stI.imageVerify = { error: String((e && e.message) || e) }; } repairInfo.imageVerify = stI.imageVerify; repairInfo.corrected = (repairInfo.corrected || 0) + stI.corrected; repairInfo.report = stI.report; }
  await asama('Dipnotlar ve italikler işleniyor', 0.6);
  siirEsitle(blocks);
  let dizi = []; if (ocrDoc || ocrMeta) try { dipnotBasNo(blocks, repairInfo); dizi = romaDizi(blocks, repairInfo); } catch { /* metin aynen kalir */ }
  try { const d = dipnotNo(blocks, repairInfo); if (d.say) repairInfo.dipnot = d; } catch { /* dipnot isareti konamazsa metin aynen kalir */ }
  if (dict) try { const k = dipnotKalan(blocks, dict, repairInfo); if (k) repairInfo.dipnotKalan = k; } catch { /* metin aynen kalir */ }
  if (dizi.length) try { diziBitir(blocks, dizi, repairInfo); } catch { /* metin aynen kalir */ }
  if (egim && egim.italik.size) { let kelime = 0; try { kelime = italikYaz(blocks, pages, egim.italik); } catch { /* italik yazilamazsa metin duz kalir */ } repairInfo.italik = { tip: egim.tip, italikTip: egim.italik.size, sayfa: egim.sayfa, kelime }; }
  if (dict && repairMode !== 'off') { const stC = { corrected: 0, report: repairInfo.report || [] }; const nc = fixConfusableClass(blocks, dict, stC); if (nc) { repairInfo.corrected = (repairInfo.corrected || 0) + stC.corrected; repairInfo.report = stC.report; repairInfo.classFixed = nc; } }
  if (dict && repairMode !== 'off') { const stH = { corrected: 0, report: repairInfo.report || [] }; const nh = fixCapsHeadings(blocks, dict, stH); if (nh) { repairInfo.corrected = (repairInfo.corrected || 0) + stH.corrected; repairInfo.report = stH.report; repairInfo.headFixed = nh; } }
  if (dict && repairMode !== 'off') { const stK = { corrected: 0, report: repairInfo.report || [] }; try { if (kalanHarf(blocks, dict, vocabOf(blocks), stK)) { repairInfo.corrected = (repairInfo.corrected || 0) + stK.corrected; repairInfo.report = stK.report; } } catch { /* metin aynen kalir */ } }
  if (dict && repairMode !== 'off') try { const k = duzeltmeDenetle(blocks, dict, vocabOf(blocks), repairInfo); if (k) repairInfo.denetim = k; } catch { /* metin aynen kalir */ }
  const headSuspect = dict ? suspectHeadings(blocks, dict) : [];
  await asama('Bölümler hazırlanıyor', 0.8);
  // ----- bolumlere ayir
  let outline = await getOutline(pdf, destPage);
  const norm = s => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  // PDF icindekiler kaydi anlamsizsa (butun kayitlar ayni baslik, ornegin 3 x "Bos Sayfa") kullanilmaz; sezilen basliklardan icindekiler uretilir
  let outlineYoksayilan = 0;
  if (outline.length && new Set(outline.map(o => norm(o.title))).size < 2 ) { const tek = norm(outline[0].title); if (outline.length > 1 || /^(bo[sş]sayfa|blankpage|untitled|ad[sş]?[ıi]z|page\d*|sayfa\d*)$/.test(tek)) { outlineYoksayilan = outline.length; outline = []; } }
  // her sayfa icin bir kayit ("10-tartışma sanatı - 0001", "scan_002"): bolum degil, tarama dosyasi adlari. "Bölüm 1..12" gibi gercek bolumler sayfa basina bir tane olmadigi icin etkilenmez
  if (n >= 8 && outline.length >= 0.8 * n && new Set(outline.map(o => o.page)).size >= 0.8 * n) { const kok = new Map(); for (const o of outline) { const k = norm(o.title).replace(/\d+/g, '#'); kok.set(k, (kok.get(k) || 0) + 1); } if (Math.max(...kok.values()) >= 0.8 * outline.length) { outlineYoksayilan = outline.length; outline = []; } }
  const headIdx = []; blocks.forEach((b, i) => { if (b.type === 'h') headIdx.push(i); });
  const findBlockFor = (pageNo, titleText) => {
    const t = norm(titleText), t2 = t.replace(/^\d+/, '');
    for (const i of headIdx) { const b = blocks[i]; if (b.page === pageNo) { const bt = norm(b.text); if (t && bt && (bt.includes(t) || t.includes(bt) || (t2.length > 2 && (bt.includes(t2) || t2.includes(bt))))) return i; } }
    return blocks.findIndex(b => b.type === 'anchor' && b.page === pageNo);
  };
  let starts = new Set([0]);
  // Kitabin BASILI icindekiler sayfasi: "Baslik ... 85" girisi, bir sayfanin basindaki satirlarla birebir (en cok %10 harf farki) eslesirse o satir bolum basligidir (tahmin degil, kitabin kendi listesi)
  const basili = []; let basiliTam = false;   // basiliTam: kitabin listesinin en az %80'i bulundu; degilse sezilen basliklar da icindekilerde kalir
  if (!outline.length) {
    const giris = new Map(); let ilkSay = 0;
    for (const pg of pages.slice(0, Math.max(25, Math.ceil(pages.length * 0.08)))) { const E = [];
      for (const l of pg.lines || []) { if (l.kind !== 't') continue; const m = l.text.trim().match(/^(.{3,120}?)[\s.…·]+(\d{1,4})$/u); if (m && /\p{L}{3}/u.test(m[1])) E.push([m[1].trim(), +m[2]]); }
      if (ilkSay && pg.n - ilkSay > 2) break;   // icindekiler sayfalari ardisiktir
      if (E.length >= 4 && E.filter((x, k) => !k || x[1] >= E[k - 1][1]).length >= 0.8 * E.length) { ilkSay = pg.n; for (const [t, p] of E) giris.set(t.replace(/\s*…[\s.,…·]*$/u, '').replace(/^(?:[IVXLC]{1,5}|\d{1,2})[.)]?\s+(?=\p{L}{2})/u, ''), p); } }
    if (giris.size >= 4) { const n0 = x => trLower(x || '').replace(/[^\p{L}\p{N}]+/gu, '');
      const bas = new Map(); let pgN = 0, k = 0; blocks.forEach((b, i) => { if (b.type === 'anchor') { pgN = b.page; k = 0; return; } if (b.type === 'fig') return; if (k++ < 5 && pgN > ilkSay && ['p', 'h'].includes(b.type) && b.text.trim().length <= 160) { if (!bas.has(pgN)) bas.set(pgN, []); bas.get(pgN).push(i); } });
      const bul = [];
      for (const [t, no] of giris) { const hedef = n0(t); if (hedef.length < 4) continue; const hits = [];
        for (const [p, ids] of bas) for (let a = 0; a < ids.length; a++) { let w = ''; for (let z = a; z < Math.min(ids.length, a + 3) && ids[z] === ids[a] + z - a; z++) { w += n0(blocks[ids[z]].text); if (w === hedef || (hedef.length >= 10 && lev(w, hedef) <= Math.floor(hedef.length * 0.1))) { hits.push({ p, a: ids[a], z: ids[z] }); a = ids.length; break; } if (w.length > hedef.length + 3) break; } }
        if (hits.length) bul.push({ t, no, hits }); }
      // basili sayfa no ile PDF sayfasi arasindaki fark yavas degisir (numarasiz resim sayfalari): sayfasi artan ve farki en cok 3 oynayan EN UZUN zincir alinir; zincire uymayan eslesme (ust bilgi, yanlis okunmus sayfa no) birakilir
      const ad = bul.flatMap(x => x.hits.map(h => ({ ...h, no: x.no, title: x.t }))).filter(h => h.p >= h.no - 2 && h.p - h.no <= 80).sort((a, b) => a.a - b.a || a.no - b.no);
      const uz = ad.map(() => 1), on = ad.map(() => -1); let son = -1;
      for (let v = 0; v < ad.length; v++) { for (let u = 0; u < v; u++) if (ad[u].z < ad[v].a && ad[v].no >= ad[u].no && Math.abs(ad[v].p - ad[v].no - ad[u].p + ad[u].no) <= 3 && uz[u] + 1 > uz[v]) { uz[v] = uz[u] + 1; on[v] = u; } if (son < 0 || uz[v] > uz[son]) son = v; }
      if (son >= 0 && uz[son] >= 4) for (let v = son; v >= 0; v = on[v]) basili.push(ad[v]);
      basili.sort((a, b) => a.a - b.a); basiliTam = basili.length >= 4 && basili.length >= 0.8 * giris.size;
      for (const x of basili) { const b = blocks[x.a];
        for (let q = x.a + 1; q <= x.z; q++) { b.runs.push({ t: ' ' }, ...blocks[q].runs); b.text += ' ' + blocks[q].text; blocks[q] = { type: 'bos', page: b.page }; }
        if (b.verse && b.lines) { b.verse = false; } b.lvl0 = b.type === 'h' ? b.lvl : 9; if (b.type !== 'h') { b.type = 'h'; b.lvl = 2; b.cls = ''; } b.basili = true; b.navAd = n0(b.text).endsWith(n0(x.title)) ? x.title : '';
        // sayfa basinda ise (oncesinde yalniz "I", "Birinci Kısım" gibi kisa satirlar / resim) yeni bolum dosyasi; sayfa ortasindaki alt baslik bolum bolmez
        const ids = bas.get(x.p), k0 = ids.indexOf(x.a); if (ids.slice(0, k0).every(q => (blocks[q].text || '').trim().length <= 80)) { let q = ids[0]; while (q > 0 && blocks[q - 1].type === 'fig' && blocks[q - 1].page === x.p) q--; if (q > 0 && blocks[q - 1].type === 'anchor') q--; starts.add(q); } }
    }
  }
  const outlineTargets = [], outlineMiss = [];   // outlineMiss: PDF icindekiler kaydi var ama o sayfada eslesen baslik metni yok
  if (outline.length) {
    let lastBi = 0;
    for (const o of outline) { let bi = findBlockFor(o.page, o.title); if (bi < 0 || !blocks[bi] || blocks[bi].type !== 'h') outlineMiss.push({ page: o.page, title: String(o.title || '').slice(0, 80) }); if (bi >= 0) { if (bi < lastBi) bi = lastBi; lastBi = bi; o.block = bi; outlineTargets.push(o); if (o.depth === 0) starts.add(bi); } }
  }
  if (starts.size < 2) { const h1 = Math.min(...blocks.filter(b => b.type === 'h').map(b => b.lvl), 9); blocks.forEach((b, i) => { if (b.type === 'h' && b.lvl === h1 && h1 <= 2) starts.add(i); }); }
  // cok uzun bolumleri sayfa sinirinda bol (okuyucu performansi)
  let st = [...starts].sort((a, b) => a - b); const MAXP = 40; const fin = [];
  for (let k = 0; k < st.length; k++) {
    fin.push(st[k]); const end = k + 1 < st.length ? st[k + 1] : blocks.length;
    let lastPage = blocks[st[k]].page || 1;
    for (let j = st[k] + 1; j < end; j++) if (blocks[j].type === 'anchor' && blocks[j].page - lastPage >= MAXP) { fin.push(j); lastPage = blocks[j].page; }
  }
  st = [...new Set(fin)].sort((a, b) => a - b);
  if (st.length > 1 && st[0] === 0 && blocks.slice(0, st[1]).every(b => b.type === 'anchor' || b.type === 'bos')) st.splice(1, 1);   // yalniz sayfa isareti olan bos ilk bolum olusmasin
  // icerigi olmayan (yalniz sayfa isareti) bolumler birlestirilir: PDF icindekiler kaydi bos sayfaya isaret ediyorsa bos bolum dosyasi olusmaz
  for (let k = st.length - 1; k >= 0; k--) { const end = k + 1 < st.length ? st[k + 1] : blocks.length; if (st.length > 1 && blocks.slice(st[k], end).every(b => b.type === 'anchor' || b.type === 'bos')) st.splice(k, 1); }
  if (!st.length) st = [0];
  const chapterOf = i => { let c = 0; for (let k = 0; k < st.length; k++) if (st[k] <= i) c = k; return c; };
  const file = c => `c${pad4(c + 1)}.xhtml`;
  // sayfa ve baslik hedefleri
  const pageBlock = new Map(); blocks.forEach((b, i) => { if (b.type === 'anchor') pageBlock.set(b.page, i); });
  const hrefOfLink = l => l.url ? l.url : (l.page && pageBlock.has(l.page) ? `${file(chapterOf(pageBlock.get(l.page)))}#pg${l.page}` : null);
  // basliklara kimlik
  let hid = 0; blocks.forEach(b => { if (b.type === 'h') b.id = `h${++hid}`; });
  // ----- xhtml
  const chapters = st.map(() => []);
  // numarali maddeler ("1. ...", "2. ..." ardisik, en az 2 madde, ayni bolumde) gercek HTML listesi olur; numara metinde kalir, sira/aciklama korunur
  const olInfo = new Map();
  for (let i = 0; i < blocks.length;) {
    const num = b => b && b.type === 'p' && b.cls === 'li' && !b.verse && (b.text.match(/^\s*(\d{1,3})\.\s+\S/) || [])[1];
    const n0 = num(blocks[i]); if (!n0) { i++; continue; }
    let j = i + 1, prev = +n0; while (j < blocks.length && num(blocks[j]) && +num(blocks[j]) === prev + 1 && chapterOf(j) === chapterOf(i)) { prev++; j++; }
    if (j - i >= 2) for (let k = i; k < j; k++) olInfo.set(k, { first: k === i, last: k === j - 1, start: +n0 });
    i = j;
  }
  blocks.forEach((b, i) => {
    const c = chapterOf(i); let h = '';
    if (b.type === 'anchor') h = `<span class="pg" id="pg${b.page}"></span>`;
    else if (b.type === 'fig') h = `<figure><img src="images/${b.fig}" alt="Şekil (sayfa ${b.page})"/></figure>`;
    else if (b.type === 'table') h = `<table class="tb">${b.rows.map(r => `<tr>${r.map(c => `<td>${c.length ? runsHtml(c, hrefOfLink) : ''}</td>`).join('')}</tr>`).join('\n')}</table>`;
    else if (b.type === 'h') { const lv = Math.min(b.lvl, 4); h = `<h${lv} id="${b.id}">${runsHtml(b.runs.map(r => ({ ...r, b: false })), hrefOfLink)}</h${lv}>`; }
    else if (b.type === 'p' && b.verse) { const body = b.lines.map(l => runsHtml(l.runs.map(r => ({ ...r })), hrefOfLink)).filter(Boolean).map(x => `<span class="vl">${x}</span>`).join('\n'); if (!body) return; h = `<p class="v">${body}</p>`; }
    else if (b.type === 'p' && olInfo.has(i)) { const o = olInfo.get(i), body = runsHtml(b.runs, hrefOfLink); if (!body) return;   // numara metinde kalir (aranabilir/kopyalanir), liste isareti CSS ile gizlenir
      h = `${o.first ? `<ol class="nl"${o.start !== 1 ? ` start="${o.start}"` : ''}>` : ''}<li>${body}</li>${o.last ? '</ol>' : ''}`; }
    else if (b.type === 'p') { const body = runsHtml(b.runs, hrefOfLink); if (!body) return; h = `<p${b.cls ? ` class="${b.cls}"` : ''}>${body}</p>`; }
    if (h) chapters[c].push(h);
  });
  const chTitle = c => { const b = blocks.slice(st[c], c + 1 < st.length ? st[c + 1] : blocks.length).find(x => x.type === 'h'); return b ? clean(b.text).trim() : `Bölüm ${c + 1}`; };
  const manifest = ['<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>', '<item id="css" href="style.css" media-type="text/css"/>'];
  const spine = [];
  for (let c = 0; c < chapters.length; c++) {
    const t = chTitle(c);
    await addFile(`OEBPS/${file(c)}`, sanitize(`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="tr" xml:lang="tr"><head><meta charset="utf-8"/><title>${esc(t)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body${justified && IKI_YANA_YASLA ? ' class="j"' : ''}>\n${chapters[c].join('\n')}\n</body></html>`));
    manifest.push(`<item id="c${c + 1}" href="${file(c)}" media-type="application/xhtml+xml"/>`); spine.push(`<itemref idref="c${c + 1}"/>`);
  }
  figures.forEach((f, i) => manifest.push(`<item id="fig${i + 1}" href="images/${f.name}" media-type="${f.mime}"/>`));
  // kapak: ilk sayfa
  let coverOk = false;
  try {
    const p1 = await pdf.getPage(1); const vp1 = gorunum(p1, { scale: 1 });
    const bytes = await cropRegion(p1, pdfjs, { x0: 0, y0: 0, x1: vp1.width, y1: vp1.height, kind: 'scan' }, env, 1400, 0.9);
    await addFile('OEBPS/images/cover.jpg', bytes); manifest.push('<item id="cover-img" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>'); coverOk = true;
  } catch { /* kapak olmadan da gecerli */ }
  // icindekiler
  let navItems = '';
  const navLink = (bi, p) => { const b = blocks[bi]; const f = file(chapterOf(bi)); return b && b.type === 'h' ? `${f}#${b.id}` : `${f}#pg${p}`; };
  if (outlineTargets.length) {
    const build = (list, depth) => { let h = ''; let i = 0; while (i < list.length) { const o = list[i]; if (o.depth !== depth) { i++; continue; } let j = i + 1; const kids = []; while (j < list.length && list[j].depth > depth) kids.push(list[j++]); h += `<li><a href="${navLink(o.block, o.page)}">${esc(o.title || '-')}</a>${kids.length ? `<ol>${build(kids, depth + 1)}</ol>` : ''}</li>`; i = j; } return h; };
    const minD = Math.min(...outlineTargets.map(o => o.depth)); navItems = build(outlineTargets.map(o => ({ ...o, depth: o.depth - minD })), 0);
  } else {
    // en ust 2 seviye yeterli kayit vermezse (baslik seviyeleri 3-4'ten basliyorsa) seviye genisletilir
    let hs = [], maxL = 2; if (basiliTam) hs = basili.map(x => [blocks[x.a], x.a]); else for (; maxL <= 4; maxL++) { hs = blocks.map((b, i) => [b, i]).filter(([b]) => b.type === 'h' && (b.lvl <= maxL || b.basili) && (clean(b.text).match(/\p{L}/gu) || []).length >= 3); if (hs.filter(([b]) => !b.basili || b.lvl0 <= maxL).length >= 4) break; }
    navItems = hs.map(([b, i]) => `<li><a href="${file(chapterOf(i))}#${b.id}">${esc(clean(b.navAd || b.text).trim() || '-')}</a></li>`).join('');
    if (!navItems) navItems = chapters.map((_, c) => `<li><a href="${file(c)}">${esc(chTitle(c))}</a></li>`).join('');
  }
  await addFile('OEBPS/nav.xhtml', `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="tr" xml:lang="tr"><head><meta charset="utf-8"/><title>İçindekiler</title></head><body><nav epub:type="toc" id="toc"><h1>İçindekiler</h1><ol>${navItems}</ol></nav></body></html>`);
  await addFile('OEBPS/style.css', cssFor(layout, density));
  const uid = 'urn:uuid:' + (env.uuid ? env.uuid() : Date.now() + '-' + Math.random().toString(16).slice(2));
  await addFile('OEBPS/content.opf', `<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="tr"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${uid}</dc:identifier><dc:title>${esc(title)}</dc:title>${author ? `<dc:creator>${esc(author)}</dc:creator>` : ''}<dc:language>tr</dc:language><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>${coverOk ? '<meta name="cover" content="cover-img"/>' : ''}</metadata><manifest>${manifest.join('')}</manifest><spine>${spine.join('')}</spine></package>`);
  const scanPages = pages.filter(p => p.scan).length, lossyPages = pages.filter(p => p.lossy).map(p => p.n);
  // sayfa bazli kalite: her sayfa kendi kanitiyla siniflanir (metin uzunlugu degil: bozuk harf, supheli kelime, duzeltme yogunlugu, OCR)
  const pq = (() => {
    const rep = (repairInfo && repairInfo.report) || [], supBy = new Map(), fixBy = new Map();
    for (const x of rep) { if (!x.page) continue; const m = /şüpheli/.test(x.act) ? supBy : fixBy; m.set(x.page, (m.get(x.page) || 0) + 1); }
    const failedSet = new Set(failed || []), junkSet = new Set(junkPages || []), counts = { yuksek: 0, orta: 0, dusuk: 0, cok_dusuk: 0, resim: 0 }, review = [];
    // sayfa metni gercek sayfasina atfedilir (PDF metin katmani satirlari: bloklar sayfalar arasi surebildiginden blok.page baslangic sayfasidir)
    const pageText = pg => pg.lines ? pg.lines.map(l => l.kind === 't' || l.kind === 'tb' ? l.text : (l.kind === 'o' && l.paras ? l.paras.join(' ') : '')).join(' ') : '';
    const wordsBy = new Map(); for (const p of pages) wordsBy.set(p.n, (pageText(p).match(/\p{L}+/gu) || []).length);
    // 5 durumlu karar icin metin gostergeleri (sozluk orani tek olcut degil): kelime ici BuYuK harf, kelime ici rakam
    const sigBy = new Map();
    for (const p of pages) {
      const g = { w: 0, mid: 0, dig: 0 };
      for (const w of (pageText(p).match(/[\p{L}\d]{3,}/gu) || [])) { g.w++; if (/\p{Ll}\p{Lu}/u.test(w)) g.mid++; else if (/\p{L}\d|\d\p{L}/u.test(w)) g.dig++; }
      sigBy.set(p.n, g);
    }
    const KARAR_ESIK = { supheliKelime: 1, ocrGerekliKelime: 4, ortaBuyuk: 0.03, kelimeIciRakam: 0.03, minKelime: 20 };
    const kararCounts = { guvenilir: 0, supheli: 0, ocr_gerekli: 0, ocr_guvenilmez: 0, manuel: 0 };
    const stats = [];
    for (const p of pages) {
      const sup = supBy.get(p.n) || 0, fx = fixBy.get(p.n) || 0, why = [];
      let lv = 'yuksek';
      if (failedSet.has(p.n)) { lv = 'cok_dusuk'; why.push('sayfa işlenemedi, metin eksik olabilir'); }
      else if (p.lossy) { lv = 'cok_dusuk'; why.push('harfler güvenle okunamadı, sayfa resim'); }
      else if (junkSet.has(p.n)) { lv = 'cok_dusuk'; why.push('OCR metni anlamsız, sayfa resim'); }
      else if (p.ocrText) { lv = 'orta'; why.push('metin sayfa görüntüsünden okundu (OCR), kontrol et'); }
      else if (p.scan) { lv = 'resim'; why.push('metin katmanı yok, sayfa resim'); }
      else {
        if (sup >= 4) { lv = 'dusuk'; why.push(sup + ' şüpheli kelime'); } else if (sup >= 1) { lv = 'orta'; why.push(sup + ' şüpheli kelime'); }
        if (fx >= 6 && lv === 'yuksek') { lv = 'orta'; why.push(fx + ' otomatik düzeltme'); }
        if ((ocrDoc || ocrMeta) && lv === 'yuksek') { lv = 'orta'; why.push('OCR katmanı (doğrulanamaz)'); }
      }
      // 5 durum: guvenilir / supheli / ocr_gerekli / ocr_guvenilmez / manuel
      const sg = sigBy.get(p.n) || { w: 0, mid: 0, dig: 0 }, bozukOr = sg.w >= KARAR_ESIK.minKelime && (sg.mid / sg.w >= KARAR_ESIK.ortaBuyuk || sg.dig / sg.w >= KARAR_ESIK.kelimeIciRakam);
      let karar = 'guvenilir';
      if (p.lossy || failedSet.has(p.n)) karar = 'manuel';
      else if (junkSet.has(p.n)) karar = 'ocr_guvenilmez';
      else if (p.scan && !p.ocrText) karar = 'ocr_gerekli';
      else if (p.ocrText) karar = 'supheli';
      else if (sup >= KARAR_ESIK.ocrGerekliKelime || bozukOr) { karar = (p.ocr || ocrDoc) ? 'manuel' : 'ocr_gerekli'; if (bozukOr) why.push('kelime içi büyük harf/rakam oranı yüksek'); }
      else if (sup >= KARAR_ESIK.supheliKelime || lv !== 'yuksek') karar = 'supheli';
      kararCounts[karar]++;
      stats.push({ karar, n: p.n, chars: p.chars || 0, words: wordsBy.get(p.n) || 0, trProblem: (p.glyphBad || 0) + (p.damaged || 0), suspect: sup, fixed: fx, ocr: !!(p.ocrText || p.ocr), image: !!(p.scan || p.lossy || junkSet.has(p.n)), level: lv, why: why.join('; ') });
      counts[lv]++; p.q = lv; if (lv !== 'yuksek' && lv !== 'resim') review.push({ page: p.n, level: lv, karar, why: why.join('; ') });
    }
    const sev = { cok_dusuk: 0, dusuk: 1, orta: 2 }; review.sort((a, b) => sev[a.level] - sev[b.level] || a.page - b.page);
    return { counts, kararCounts, kararEsik: KARAR_ESIK, review: review.slice(0, 200), reviewTotal: review.length, stats };
  })();
  // kaynak PDF metni ile uretilen EPUB metni kelime duzeyinde karsilastirilir (etiketler/bicimlendirme sayilmaz; satir sonu tireleri birlestirilir)
  const srcCompare = (() => {
    const tok = t => (t.toLocaleLowerCase('tr').match(/\p{L}{3,}/gu) || []);
    const src = new Map(), out = new Map(); let ns = 0, no = 0;
    for (const pg of pages) { if (pg.scan || pg.lossy) continue; let txt = pg.lines.filter(l => l.kind === 't').map(l => l.text).join('\n').replace(/(\p{L})[-\u00AD\u00B7]\n(\p{L})/gu, '$1$2'); for (const w of tok(txt)) { src.set(w, (src.get(w) || 0) + 1); ns++; } }
    for (const b of blocks) if ((b.type === 'p' || b.type === 'h') && b.text) for (const w of tok(b.text.replace(/\u00AD/g, ''))) { out.set(w, (out.get(w) || 0) + 1); no++; }
    let missing = 0, extra = 0; const mEx = [], eEx = [];
    for (const [w, c] of src) { const d = c - (out.get(w) || 0); if (d > 0) { missing += d; if (mEx.length < 25) mEx.push(w); } }
    for (const [w, c] of out) { const d = c - (src.get(w) || 0); if (d > 0) { extra += d; if (eEx.length < 25) eEx.push(w); } }
    // kaynakta olup ciktada bulunmayan kelime: ciktada yakin bir kelime (<=2 harf farki: duzeltme, birlesme, bolunme) varsa 'degisen'; yoksa gercek 'kayip' sayilir
    const extras = [...out.keys()].filter(w => (out.get(w) || 0) > (src.get(w) || 0)), idx = new Map();
    for (const w of extras) for (const k of new Set([w.slice(0, 3), w.slice(-3)])) { if (!idx.has(k)) idx.set(k, []); idx.get(k).push(w); }
    let lost = 0; const lostEx = [];
    for (const [w, c] of src) { const d = c - (out.get(w) || 0); if (d <= 0) continue; const cand = new Set([...(idx.get(w.slice(0, 3)) || []), ...(idx.get(w.slice(-3)) || [])]); let near = false; for (const e of cand) if (Math.abs(e.length - w.length) <= 3 && lev(w, e) <= 2) { near = true; break; }
      if (!near) { lost += d; if (lostEx.length < 25) lostEx.push(w); } }
    return { srcWords: ns, outWords: no, missing, extra, changed: missing - lost, lost, lostEx, missingEx: mEx, extraEx: eEx };
  })();
  const fontReport = (() => { const m = new Map(); for (const p of pages) for (const f of (p.fonts || [])) { const k = f.name; const e = m.get(k) || { name: k, embedded: f.embedded, pages: 0, chars: 0, weird: 0, digitMix: 0 }; e.pages++; e.chars += f.chars; e.weird += f.weird; e.digitMix += f.digitMix; e.embedded = e.embedded && f.embedded; m.set(k, e); }
    return [...m.values()].map(e => ({ ...e, flag: e.weird / Math.max(1, e.chars) > 0.005 ? 'okunamayan/özel karakter oranı yüksek (ToUnicode eşlemesi şüpheli)' : e.digitMix >= 3 ? 'harf arasında rakam çıkıyor (eşleme şüpheli)' : !e.embedded ? 'gömülü değil (sistem fontu yerine geçti)' : '' })).sort((a, b) => b.chars - a.chars).slice(0, 60); })();
  if (repairInfo && repairInfo.report) repairInfo.report = repairInfo.report.map(x => duzeltmeKaynak(x, dict));
  const perf = (() => {   // surec tanisi: sure, bellek (varsa), kirpma/canvas toplami; sayfa/baslik/gorsel/bos sayfa sayilari
    let heapMB = null; try { if (typeof process !== 'undefined' && process.memoryUsage) heapMB = Math.round(process.memoryUsage().rss / 1048576); else if (typeof performance !== 'undefined' && performance.memory) heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576); } catch { /* yok say */ }
    const st = (pq && pq.stats) || [];
    return { seconds: +((Date.now() - T0m) / 1000).toFixed(1), memMB: heapMB, crops: MEM.crops, canvasMpxTotal: +(MEM.canvasPx / 1e6).toFixed(1), canvasMpxMax: +(MEM.canvasMax / 1e6).toFixed(2),
      pages: n, extractedPages: n - failed.length, emptyPages: st.filter(s => !s.image && s.words < 5).map(s => s.n), headings: blocks.filter(b => b.type === 'h').length, figures: figCount, drawnFigures: pages.reduce((a, p) => a + (p.vecRegions || 0), 0) };
  })();
  return { n, failed, errors, sanitizedChars, spacing, fontReport, srcCompare, pageQuality: pq, perf, headSuspect, outlineMiss, outlineCount: outline.length, outlineYoksayilan, scanPages, ocrTextPages: pages.filter(p => p.ocrText).length, cropSuspectPages: pages.filter(p => p.cropSusp).map(p => p.n), vecRegions: pages.reduce((a, p) => a + (p.vecRegions || 0), 0), lossyPages, junkPages, repair: repairInfo, ocrPages, chapters: chapters.length, figures: figures.length, droppedLines: dropped, srcLetters, outLetters: blocks.reduce((a, bl) => a + (bl.type === 'p' || bl.type === 'h' ? (bl.text.match(/\p{L}/gu) || []).length : 0), 0), blocks, debugPages: env.debug ? pages : undefined };
}

async function getOutline(pdf, destPage) {
  const out = [];
  try {
    const walk = async (arr, depth) => { for (const o of arr || []) { const p = o.dest ? await destPage(o.dest) : 0; if (p) out.push({ title: clean(o.title || '').trim(), page: p, depth }); await walk(o.items, depth + 1); } };
    await walk(await pdf.getOutline(), 0);
  } catch { /* ana hat yoksa basliklardan uretilir */ }
  return out;
}

const MEM = { canvasPx: 0, canvasMax: 0, crops: 0 };   // bellek tanisi: toplam/en buyuk kirpma (piksel)
async function cropRegion(page, pdfjs, r, env, maxW = 1500, jq = 0.88) {
  const pad = r.kind === 'scan' ? 0 : 2;
  const x0 = Math.max(0, r.x0 - pad), y0 = Math.max(0, r.y0 - pad), w = r.x1 - x0 + pad, h = r.y1 - y0 + pad;
  let scale = Math.min(3, maxW / w, Math.sqrt(9e6 / (w * h)));
  if (r.kind === 'scan' && r.dens > 0) scale = Math.min(scale, Math.max(1, r.dens * 1.05));   // kaynaktan fazla piksel uretme
  const cw = Math.max(1, Math.ceil(w * scale)), ch = Math.max(1, Math.ceil(h * scale));
  const { canvas, ctx } = env.makeCanvas(cw, ch);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
  const vp = gorunum(page, { scale, offsetX: -x0 * scale, offsetY: -y0 * scale });
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const png = r.kind === 'vec';
  const out = await env.encode(canvas, png ? 'png' : 'jpeg', r.kind === 'scan' && r.dens > 0 ? Math.min(jq, 0.72) : jq);   // tarama sayfasi: kalite 0.72 (metin okunur kalir, dosya ~%30 kuculur)
  MEM.canvasPx += cw * ch; MEM.canvasMax = Math.max(MEM.canvasMax, cw * ch); MEM.crops++;
  try { canvas.width = 0; canvas.height = 0; } catch { /* yerel canvas belleğini hemen bırak */ }
  return out;
}

// ---------------------------------------------------------------- Uretilen EPUB'un kalite kapisi
// Zip'i bitmis haliyle yeniden okur: paket sagligi, OPF/nav/bolum yapisi, XHTML gecerliligi, UTF-8, Turkce harfler, kapak, baglantilar.
const CRCT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crcOf = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRCT[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
export async function verifyEpub(blob, opts = {}) {
  const errors = [], warnings = [], st = { files: 0, chapters: 0, textChars: 0, trChars: 0, images: 0, cover: false, nav: false };
  const done = () => ({ ok: errors.length === 0, errors, warnings, stats: st });
  if (!blob || !blob.size) { errors.push('EPUB dosyası boş (0 bayt).'); return done(); }
  const dec = new TextDecoder('utf-8', { fatal: true });
  const size = blob.size, tailLen = Math.min(size, 65557);
  const tail = new DataView(await blob.slice(size - tailLen).arrayBuffer());
  let e = -1; for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) { errors.push('EPUB (zip) paketi açılamıyor: dosya sonu kaydı yok.'); return done(); }
  const count = tail.getUint16(e + 10, true), csize = tail.getUint32(e + 12, true), coff = tail.getUint32(e + 16, true);
  if (coff + csize > size) { errors.push('EPUB paketi bozuk: dizin dosya dışında.'); return done(); }
  const cd = new Uint8Array(await blob.slice(coff, coff + csize).arrayBuffer()), cv = new DataView(cd.buffer);
  const ents = new Map(), order = []; let p = 0;
  for (let k = 0; k < count; k++) {
    if (p + 46 > cd.length || cv.getUint32(p, true) !== 0x02014b50) { errors.push('EPUB paketi bozuk: dizin kaydı okunamadı.'); return done(); }
    const nlen = cv.getUint16(p + 28, true), elen = cv.getUint16(p + 30, true), clen = cv.getUint16(p + 32, true);
    const name = new TextDecoder().decode(cd.subarray(p + 46, p + 46 + nlen));
    if (ents.has(name)) errors.push(`Pakette aynı ad iki kez var: ${name}.`);
    ents.set(name, { method: cv.getUint16(p + 10, true), crc: cv.getUint32(p + 16, true), csz: cv.getUint32(p + 20, true), usz: cv.getUint32(p + 24, true), off: cv.getUint32(p + 42, true) }); order.push(name);
    p += 46 + nlen + elen + clen;
  }
  st.files = ents.size;
  const read = async name => {
    const en = ents.get(name); if (!en) return null;
    const lh = new DataView(await blob.slice(en.off, en.off + 30).arrayBuffer());
    if (lh.getUint32(0, true) !== 0x04034b50) { errors.push(`Paket bozuk: ${name} başlığı geçersiz.`); return null; }
    const start = en.off + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
    const u8 = new Uint8Array(await blob.slice(start, start + en.csz).arrayBuffer());
    let out = u8;
    if (en.method === 8) {
      if (typeof DecompressionStream === 'undefined') return u8.subarray(0, 0);
      try { out = new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
      catch { errors.push(`Paket bozuk: ${name} açılamıyor.`); return null; }
    } else if (en.method !== 0) { errors.push(`${name}: desteklenmeyen sıkıştırma türü.`); return null; }
    if (crcOf(out) !== en.crc) { errors.push(`Paket bozuk: ${name} sağlama toplamı (CRC) tutmuyor.`); return null; }
    return out;
  };
  const text = async name => { const u8 = await read(name); if (!u8) return null; try { return dec.decode(u8); } catch { errors.push(`${name} geçerli UTF-8 değil.`); return null; } };
  // mimetype: ilk girdi, sikistirilmamis
  if (order[0] !== 'mimetype' || ents.get('mimetype').method !== 0) errors.push('"mimetype" dosyası pakette ilk ve sıkıştırılmamış olmalı.');
  else if ((await text('mimetype')) !== 'application/epub+zip') errors.push('"mimetype" içeriği yanlış.');
  const cont = await text('META-INF/container.xml'), opfPath = cont && (cont.match(/full-path="([^"]+)"/) || [])[1];
  if (!opfPath || !ents.has(opfPath)) { errors.push('container.xml geçerli bir paket (OPF) dosyasına işaret etmiyor.'); return done(); }
  const opf = await text(opfPath); if (opf == null) return done();
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const dp = opts.DOMParser;
  const wellFormed = (name, src, mime) => { if (!dp) return true; const d = new dp().parseFromString(src, mime); const bad = d.getElementsByTagName('parsererror').length > 0; if (bad) errors.push(`${name} geçerli XML/XHTML değil.`); return !bad; };
  wellFormed(opfPath, opf, 'application/xml');
  const manifest = new Map(); for (const m of opf.matchAll(/<item\b([^>]*)\/?>/g)) { const a = m[1], g = k => (a.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1]; if (g('id')) manifest.set(g('id'), { href: decodeURIComponent(g('href') || ''), type: g('media-type'), props: g('properties') || '' }); }
  { const say = (re, ad) => { const g = new Set(); for (const m of opf.matchAll(re)) { if (g.has(m[1])) errors.push(`${ad} iki kez tanımlı: ${m[1]}.`); g.add(m[1]); } };
    say(/<item\b[^>]*?\bid="([^"]+)"/g, 'Paket listesinde kimlik'); say(/<item\b[^>]*?\bhref="([^"]+)"/g, 'Paket listesinde dosya'); say(/<itemref\b[^>]*?idref="([^"]+)"/g, 'Okuma sırasında bölüm');
    const uid = (opf.match(/unique-identifier="([^"]+)"/) || [])[1]; if (!uid || !new RegExp('<dc:identifier[^>]*\\bid="' + uid.replace(/[^\w-]/g, '\\$&') + '"[^>]*>\\s*[^<\\s]').test(opf)) errors.push('Kitap kimliği (dc:identifier) eksik.');
    const L = new Set([...manifest.values()].map(i => base + i.href)), F = order.filter(n => !n.endsWith('/') && n !== 'mimetype' && n !== opfPath && !n.startsWith('META-INF/') && !L.has(n)); if (F.length) warnings.push(`${F.length} dosya pakette var ama listede yok (${F[0]}).`); }
  for (const it of manifest.values()) { const en = ents.get(base + it.href), t = it.type || ''; if (!en || !en.usz || en.method !== 0 || !/^image\/(jpeg|png)$/.test(t)) continue;   // gorselin turu gercek icerigiyle ayni mi
    const lh = new DataView(await blob.slice(en.off, en.off + 30).arrayBuffer()), o = en.off + 30 + lh.getUint16(26, true) + lh.getUint16(28, true), h = new Uint8Array(await blob.slice(o, o + 4).arrayBuffer()); if (t === 'image/jpeg' ? h[0] !== 0xFF || h[1] !== 0xD8 : h[0] !== 0x89 || h[1] !== 0x50) errors.push(`Görsel açılamaz: ${it.href} (${t} değil).`); }
  const title = (opf.match(/<dc:title[^>]*>([^<]*)</) || [])[1], lang = (opf.match(/<dc:language[^>]*>([^<]*)</) || [])[1];
  if (!title || !title.trim()) errors.push('Kitap adı (dc:title) boş.'); if (!lang) errors.push('Dil (dc:language) tanımlı değil.'); else if (!/^tr/i.test(lang)) warnings.push(`Dil "${lang}" (Türkçe kitap için "tr" beklenir).`);
  if (!/<meta[^>]*property="dcterms:modified"/.test(opf)) errors.push('dcterms:modified eksik (EPUB 3 için zorunlu).');
  for (const [id, it] of manifest) { const en = ents.get(base + it.href); if (!en) errors.push(`Eksik dosya: ${it.href} (paket listesinde var, pakette yok).`); else if (!en.usz && !/xhtml|css/.test(it.type || '')) errors.push(`Boş dosya: ${it.href}.`); }
  const nav = [...manifest.values()].find(i => /\bnav\b/.test(i.props)); st.nav = !!nav;
  if (!nav) errors.push('İçindekiler belgesi (nav) tanımlı değil.');
  const cov = [...manifest.values()].find(i => /cover-image/.test(i.props)); st.cover = !!(cov && ents.has(base + cov.href) && ents.get(base + cov.href).usz > 500);
  if (!st.cover) warnings.push('Kapak görseli bulunamadı.');
  const spine = [...opf.matchAll(/<itemref\b[^>]*idref="([^"]+)"/g)].map(m => m[1]);
  if (!spine.length) { errors.push('Okuma sırası (spine) boş.'); return done(); }
  // bolumler
  const ids = new Map(), links = [];
  for (const idr of spine) {
    const it = manifest.get(idr); if (!it) { errors.push(`Okuma sırasında tanımsız öğe: ${idr}.`); continue; }
    const full = base + it.href, x = await text(full); if (x == null) continue;
    st.chapters++;
    if (!/^<\?xml[^>]*encoding="UTF-8"/i.test(x) && !/<meta charset="utf-8"/i.test(x)) errors.push(`${it.href}: UTF-8 bildirimi yok.`);
    wellFormed(it.href, x, 'application/xhtml+xml');
    const bi = x.indexOf('<body'), bodyHtml = bi < 0 ? '' : x.slice(bi);
    const plain = bodyHtml.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;|&gt;|&quot;|&#?\w+;/g, ' ').replace(/\s+/g, ' ').trim();
    const imgs = [...bodyHtml.matchAll(/<img\b[^>]*src="([^"]+)"/g)].map(m => m[1]);
    st.textChars += plain.length; st.images += imgs.length; st.trChars += (plain.match(/[çğıöşüÇĞİÖŞÜ]/g) || []).length;
    if (!plain.length && !imgs.length) errors.push(`${it.href}: bölüm boş (ne metin ne görsel var).`);
    if (/�/.test(plain)) errors.push(`${it.href}: bozuk karakter (\\uFFFD) var.`);
    if (/[﷐-﷯￾￿]/.test(plain)) errors.push(`${it.href}: dönüştürücü işaret karakterleri metne sızmış.`);
    if (/[-]/.test(plain)) warnings.push(`${it.href}: özel kullanım alanı karakterleri var (PDF fontu eşlenemedi).`);
    if (/[̀-ͯ]/.test(plain)) warnings.push(`${it.href}: ayrı duran aksan işareti var (birleşik harf bozulmuş olabilir).`);
    for (const s of imgs) { const t = base + decodeURIComponent(s.replace(/#.*/, '')); if (!ents.has(t)) errors.push(`${it.href}: görsel bulunamadı (${s}).`); else if (!ents.get(t).usz) errors.push(`${it.href}: görsel boş (${s}).`); }
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(x)) errors.push(`${it.href}: denetim karakteri var (Apple Books bölümü açamaz).`);
    { const g = new Set(), c = new Set(); for (const m of x.matchAll(/\sid="([^"]+)"/g)) (g.has(m[1]) ? c : g).add(m[1]); if (c.size) warnings.push(`${it.href}: aynı kimlik birden çok yerde (${[...c][0]}); bağlantı yanlış yere gidebilir.`); }
    for (const m of x.matchAll(/<link\b[^>]*href="([^"]+)"/g)) if (!/^[a-z]+:/i.test(m[1]) && !ents.has(base + decodeURIComponent(m[1]))) errors.push(`${it.href}: biçim dosyası bulunamadı (${m[1]}).`);
    for (const m of bodyHtml.matchAll(/<a\b[^>]*href="#([^"]+)"/g)) links.push([it.href, it.href, m[1]]);
    ids.set(it.href, new Set([...x.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])));
    for (const m of bodyHtml.matchAll(/<a\b[^>]*href="([^"#]*)(#[^"]*)?"/g)) if (m[1] && !/^[a-z]+:/i.test(m[1])) links.push([it.href, m[1], m[2] && m[2].slice(1)]);
  }
  if (!st.textChars && !st.images) errors.push('EPUB içinde hiç metin ya da görsel yok.');
  else if (!st.textChars) warnings.push('EPUB metin içermiyor, yalnızca sayfa görselleri var.');
  if (st.textChars > 3000 && !st.trChars) warnings.push('Metinde hiç Türkçe harf (ç ğ ı ö ş ü) yok; kitap Türkçe değilse sorun değil.');
  // nav
  if (nav) {
    const nx = await text(base + nav.href); if (nx != null) {
      wellFormed(nav.href, nx, 'application/xhtml+xml');
      const nl = [...nx.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(m => m[1]);
      if (!nl.length) errors.push('İçindekiler boş.');
      for (const h of nl) { const [f, fr] = h.split('#'); if (!ids.has(f)) errors.push(`İçindekiler bozuk bağlantı: ${h} (bölüm yok).`); else if (fr && !ids.get(f).has(fr)) errors.push(`İçindekiler bozuk bağlantı: ${h} (hedef yok).`); }
    }
  }
  let bl = 0; for (const [from, f, fr] of links) { if (ids.has(f) ? (fr && !ids.get(f).has(fr)) : !ents.has(base + f)) bl++; }
  if (bl) warnings.push(`${bl} iç bağlantı geçersiz bir yere gidiyor.`);
  return done();
}
// Dosya adindan yazar: "Yazar - Kitap" ya da "Kitap - Yazar". Yalniz iki taraftan TAM BIRI kisi adi gibiyse (yaygin on ad + 1-4 kelime, hepsi buyuk harfle) ayrilir; belirsizse baslik aynen kalir.
const ON_AD = new Set(('abdullah adalet adam ahmet akif alain albert aldous alexander alexandre alfred ali alice amin andré andrew anna anne anthony antoine anton arthur aslı attilâ attila atilla ayfer ayn ayşe aziz barış bell benjamin bertrand bessel bilge brené brian buket burhan cal cahit canan carl carlos cemal cemil cengiz charles charlotte christopher cenk dale dan daniel daron david dean delia dennis doğan don donna doris douglas edgar elena elif elizabeth emily emine emrah engin epiktetos erdal eric erich ernest esther etgar eugene falih faruk ferit fernando frank franz françois friedrich fyodor gabor gabriel gary george georges gustave gülten hakan haldun halide halil hannah harper haruki hasan henry herman hermann hüseyin ian ihsan ilber immanuel irvin isaac isabel italo ivan jack jacques jakob james jane janet jared jean jeffrey jeremy joe johann john jonathan jordan jorge josé joseph jostein jules julian kahraman karl kemal ken kurt latife leo leyla lev lewis louis louise ludwig mahatma malcolm marcel marcus margaret mario mark martin mary matt matthew mehmet michael michel miguel mihail milan mina murat mustafa namık nazan nazım neil nassim necip nedim nicholas niccolò nihan nikolay noam nurullah oğuz oliver orhan oscar osman ömer patrick patrik paul paulo peter peyami philip platon rainer ray reşat richard robert robin roger rollo ruth ryan sabahattin sadık sait salman samuel sarah selim sevgi sezai sigmund simon sinan simone stefan stephen steve steven stieg sun suzanne süleyman tahsin tarık thomas tim tolstoy toni tuna turgut umberto ursula victor viktor virginia vladimir walter wilhelm william yaşar yakup yusuf yuval zülfü').split(' '));
export function adYazarAyir(ad) {
  const t = String(ad || '').normalize('NFC').replace(/[_\s]+/g, ' ').replace(/\s*\(?(?:www\.)?(?:pdfdrive|z-?lib(?:rary)?|1lib)(?:\.\w+)*\)?\s*$/i, '').trim(), p = t.split(/\s+[-–—]\s+/).map(x => x.trim());
  if (p.length !== 2 || !p[0] || !p[1]) return null;
  const kisi = x => { const w = x.split(/\s+(?:ve|&|and)\s+|,\s*/)[0].split(' '); return w.length >= 2 && w.length <= 5 && ON_AD.has(trLower(w[0])) | ON_AD.has(w[0].toLowerCase()) && w.every(q => /^(?:\p{Lu}[\p{L}.'’-]*|van|von|de|der|den|la|le|du|di|da|bin|ibn|el)$/u.test(q)); };
  const a = !!kisi(p[0]), b = !!kisi(p[1]); if (a === b) return null;
  return a ? { yazar: p[0], baslik: p[1] } : { yazar: p[1], baslik: p[0] };
}
