/**
 * İzometrik kafe sahnesi — ÇİZİM KATMANI (SVG). Veri katmanından (sahne.ts) gelen nesneleri çizer.
 * Neden SVG: oyunun haritası ve dükkân resimleri zaten SVG; dokunma testi ücretsiz (her nesne bir <g data-o>),
 * yakınlaştırma viewBox ile yapıldığı için her ölçekte keskin; ~300 düğümlük statik sahne mobilde hafiftir.
 * Işık kaynağı sol üst: üst yüz %100, sol (+y) yüz %80, sağ (+x) yüz %62.
 */
import { derinlikSirala, type Nokta, type Obj, type Sahne } from './sahne';

export const TW = 32, TH = 16, ZU = 28, PAD = 26;
type V3 = [number, number, number];
const hex = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const sh = (h: string, k: number): string => { const [r, g, b] = hex(h), f = (v: number): string => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0'); return `#${f(r)}${f(g)}${f(b)}`; };
const C = { bg: '#202124', bo: '#46232D', bo2: '#783D4A', sam: '#E6D6C5', altin: '#C6A477' };


/** Personel figürü (ayak noktası 0,0; yaklaşık 1,5 kare yüksekliğinde). Görünüm tohumu çalışanın kaydından gelir. */
const TEN = ['#F1D3B8', '#E2B48F', '#C98E65', '#9C6A48', '#6F4A32'], SAC = ['#2B1D16', '#4A3022', '#7A4F2E', '#1B1B1D', '#A8743F'];
function kisiFigur(tip: string, tohum: number, renk: string, renk2: string, gez: boolean, oturan = false): string {
  const ten = TEN[Math.abs(tohum) % TEN.length]!, sac = SAC[Math.abs(tohum * 7 + 3) % SAC.length]!;
  const MGOM = ['#6F8FB5', '#B5766F', '#7FA37A', '#C9A15B', '#8C7BB0', '#D8D2C6'];
  const gom = tip === 'musteri' ? MGOM[Math.abs(tohum) % MGOM.length]! : { barista: '#F2ECE3', kasiyer: renk2, servis: '#F2ECE3', temizlik: '#2E7D7A', vardiya_sor: '#E6D6C5', sube_muduru: '#2A2B30' }[tip] ?? '#F2ECE3';
  const pant = tip === 'musteri' ? '#3B4658' : tip === 'sube_muduru' ? '#1D1E21' : tip === 'temizlik' ? '#24605E' : '#2A2B30';
  let ek = '';
  if (tip === 'barista') ek = `<path d="M-6.5 -22 L6.5 -22 L7.5 -9 L-7.5 -9 Z" fill="${renk}" stroke="rgba(0,0,0,.3)" stroke-width=".6"/><rect x="-3" y="-21" width="6" height="3" rx=".8" fill="rgba(255,255,255,.35)"/>`;
  else if (tip === 'servis') ek = `<path d="M-6 -23 L6 -23 L5 -13 L-5 -13 Z" fill="#1D1E21" opacity=".88"/><ellipse cx="9" cy="-17" rx="6" ry="2.2" fill="#C6A477" stroke="rgba(0,0,0,.3)" stroke-width=".6"/><circle cx="9" cy="-19.2" r="2" fill="#F2ECE3"/>`;
  else if (tip === 'sube_muduru') ek = `<path d="M0 -24 L2 -22 L0 -14 L-2 -22 Z" fill="#C6A477"/>`;
  else if (tip === 'vardiya_sor') ek = `<rect x="5" y="-19" width="6" height="8" rx="1" fill="#C6A477" stroke="rgba(0,0,0,.35)" stroke-width=".6"/><rect x="6.3" y="-17.5" width="3.4" height=".9" fill="#46232D"/><rect x="6.3" y="-15.5" width="3.4" height=".9" fill="#46232D"/>`;
  else if (tip === 'temizlik') ek = `<line x1="9" y1="-30" x2="12" y2="-1" stroke="#9A7B4F" stroke-width="1.6" stroke-linecap="round"/><path d="M8 -2 L15 -2 L16 1 L7 1 Z" fill="#E6D6C5" stroke="rgba(0,0,0,.35)" stroke-width=".6"/>`;
  else if (tip === 'kasiyer') ek = `<rect x="-3.5" y="-20" width="7" height="3.5" rx=".8" fill="${sh(renk, 0.9)}"/>`;
  const sapka = tip === 'barista' ? `<path d="M-5.6 -32 Q0 -39 5.6 -32 L5.6 -30.5 L-5.6 -30.5 Z" fill="${renk}" stroke="rgba(0,0,0,.3)" stroke-width=".6"/>` : '';
  return `<ellipse cx="0" cy="1" rx="9" ry="3.6" fill="#000" opacity=".28"/><g class="kb${gez ? ' yurur' : ''}"${oturan ? ' transform="translate(0 5)"' : ''}>${oturan ? '' : `<rect x="-4.6" y="-10" width="3.8" height="10.5" rx="1.4" fill="${pant}"/><rect x="0.8" y="-10" width="3.8" height="10.5" rx="1.4" fill="${pant}"/><rect x="-5" y="-1" width="4.6" height="2.4" rx="1.1" fill="#16171A"/><rect x="0.4" y="-1" width="4.6" height="2.4" rx="1.1" fill="#16171A"/>`}`
    + `<path d="M-7 -27 Q0 -29.5 7 -27 L8 -10 L-8 -10 Z" fill="${gom}" stroke="rgba(0,0,0,.32)" stroke-width=".7"/><rect x="-9.6" y="-26" width="3.2" height="12" rx="1.5" fill="${gom}" stroke="rgba(0,0,0,.25)" stroke-width=".5"/><rect x="6.4" y="-26" width="3.2" height="12" rx="1.5" fill="${gom}" stroke="rgba(0,0,0,.25)" stroke-width=".5"/><circle cx="-8" cy="-13.4" r="1.7" fill="${ten}"/><circle cx="8" cy="-13.4" r="1.7" fill="${ten}"/>${ek}`
    + `<rect x="-1.8" y="-29.5" width="3.6" height="3" fill="${sh(ten, 0.9)}"/><circle cx="0" cy="-33" r="5.2" fill="${ten}" stroke="rgba(0,0,0,.28)" stroke-width=".6"/><path d="M-5.3 -34 Q0 -41 5.3 -34 Q3 -37 0 -37 Q-3 -37 -5.3 -34 Z" fill="${sac}"/>${sapka}<circle cx="-1.9" cy="-32.6" r=".6" fill="#222"/><circle cx="1.9" cy="-32.6" r=".6" fill="#222"/></g>`;
}

/* ---------- Yürüyen figürlerin doğru derinlikte çizilmesi ----------
 * Yürüyen bir figür zamanla farklı nesnelerin önüne/arkasına geçer. Rota boyunca "hangi nesnelerin önünde/arkasında" bilgisi
 * değiştiği anlarda rota dilimlere bölünür; her dilim için figürün bir kopyası derinlik sıralamasında o dilimin yerine konur
 * ve yalnızca kendi diliminin zamanında görünür (SMIL kesikli görünürlük). Böylece figür masanın arkasından geçerken arkada,
 * önünden geçerken önde çizilir. */
export interface Zp { t: number; x: number; y: number }
export interface Dilim { a: number; b: number; x: number; y: number }
const konumAt = (z: Zp[], t: number): [number, number] => {
  for (let i = 1; i < z.length; i++) { if (t <= z[i]!.t + 1e-9) { const p = z[i - 1]!, q = z[i]!, k = q.t === p.t ? 1 : Math.max(0, Math.min(1, (t - p.t) / (q.t - p.t))); return [p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k]; } }
  const s = z[z.length - 1]!; return [s.x, s.y];
};
const engeller = (sc: Sahne): Obj[] => sc.nesneler.filter((o) => !o.duvar && o.tur !== 'lamba' && !o.kisi?.rota);
/** Konumdaki figürle ekranda üst üste binen nesnelerin göreli sırası (nesne indeksi → b: figür arkada, f: önde, p/q: belirsiz, merkez toplamına göre). */
function bagil(eng: Obj[], px: number, py: number): Map<number, string> {
  const ax = px - 0.2, ay = py - 0.2, fx = (px - py) * TW, fy = (px + py) * TH, m = new Map<number, string>();
  eng.forEach((o, i) => {
    const l = (o.x - (o.y + o.d)) * TW, r = (o.x + o.w - o.y) * TW, ust = (o.x + o.y) * TH - o.h * ZU, alt = (o.x + o.w + o.y + o.d) * TH;
    if (fx + 12 < l || fx - 12 > r || fy - 44 > alt || fy + 4 < ust) return;
    const aArka = ax + 0.4 <= o.x + 1e-9 || ay + 0.4 <= o.y + 1e-9, oArka = o.x + o.w <= ax + 1e-9 || o.y + o.d <= ay + 1e-9;
    m.set(i, aArka && !oArka ? 'b' : oArka && !aArka ? 'f' : (px + py < o.x + o.w / 2 + o.y + o.d / 2 ? 'b' : 'f'));
  });
  return m;
}
/** Yalnızca bir nesneyle göreli sıra DEĞİŞTİĞİNDE yeni dilim açılır (nesnelerin ekrana girip çıkması dilim açmaz). */
export function derinlikDilimleri(sc: Sahne, z: Zp[], T: number): Dilim[] {
  const eng = engeller(sc), N = Math.max(4, Math.ceil(T / 0.25)), out: Dilim[] = [];
  let bas = 0, kayit = bagil(eng, ...konumAt(z, 0));
  const kapat = (bit: number): void => { const [mx, my] = konumAt(z, (bas + bit) / 2); out.push({ a: bas, b: bit, x: mx, y: my }); bas = bit; };
  for (let k = 1; k <= N; k++) {
    const t = (k * T) / N, m = bagil(eng, ...konumAt(z, t)); let celisir = false;
    for (const [i, r] of m) if (kayit.has(i) && kayit.get(i) !== r) { celisir = true; break; }
    if (celisir) { kapat(t); kayit = m; } else for (const [i, r] of m) kayit.set(i, r);
  }
  kapat(T); return out;
}
/** Staff yürüyüş zaman çizelgesi: ileri (0–%40), bekle (%40–50), geri (%50–90), bekle (%90–100). */
export function yurumeZaman(rota: Array<[number, number]>): { T: number; z: Zp[] } {
  const [a, b] = [rota[0]!, rota[1]!], T = Math.round((2 * Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8 + 6) * 10) / 10;
  return { T, z: [{ t: 0, x: a[0], y: a[1] }, { t: 0.4 * T, x: b[0], y: b[1] }, { t: 0.5 * T, x: b[0], y: b[1] }, { t: 0.9 * T, x: a[0], y: a[1] }, { t: T, x: a[0], y: a[1] }] };
}
/** Yerdeki nesneler + yürüyen personelin dilim kopyaları; derinliğe göre sıralı. Her öğeye sıra numarası `k` verilir. */
export type Sirali = Obj & { dil?: { j: number; n: number; T: number; sinirlar: number[] }; k?: number };
export function yerdeListesi(sc: Sahne, azHareket: boolean): Sirali[] {
  const liste: Sirali[] = [...sc.nesneler];
  for (const o of sc.nesneler.filter((q) => q.kisi?.rota)) {
    const r = o.kisi!.rota!;
    if (azHareket) { liste.push({ ...o, x: r[0]![0] - 0.2, y: r[0]![1] - 0.2, kisi: { ...o.kisi!, rota: undefined } }); continue; }
    const { T, z } = yurumeZaman(r), d = derinlikDilimleri(sc, z, T), sinirlar = d.map((q) => q.a);
    d.forEach((q, j) => liste.push({ ...o, kisi: { ...o.kisi!, rota: undefined }, x: q.x - 0.2, y: q.y - 0.2, w: 0.4, d: 0.4, h: 1.5, dil: { j, n: d.length, T, sinirlar } }));
  }
  const s = derinlikSirala(liste) as Sirali[]; s.forEach((o, i) => { o.k = i; }); return s;
}
/** Çalışma anında eklenen figürlerin (müşteri) dilimleri için: her dilimin DOM'da önüne konacağı öğenin sıra numarası (null = en sona). */
export function dilimYerleri(sc: Sahne, dilimler: Dilim[]): Array<number | null> {
  const taban = yerdeListesi(sc, false), probe = dilimler.map((q, i): Sirali => ({ id: `__p${i}`, tur: 'personel', x: q.x - 0.2, y: q.y - 0.2, w: 0.4, d: 0.4, h: 1.5, duzey: 0, ad: '', kaynak: '', satirlar: [], kisi: { tip: 'musteri', tohum: 0, faz: 0 } }));
  const s = derinlikSirala([...taban.map((o) => ({ ...o })), ...probe]) as Sirali[];
  return probe.map((p) => { const i = s.findIndex((o) => o.id === p.id); for (let j = i + 1; j < s.length; j++) if (s[j]!.k !== undefined && !s[j]!.id.startsWith('__p')) return s[j]!.k!; return null; });
}
/** Dilimlere ait kesikli görünürlük animasyonu (tüm dilimler aynı süre ve başlangıç çizelgesini paylaşır). */
const gorunurluk = (sinirlar: number[], j: number, T: number, begin: string, tekrar: string): string => {
  const kt = sinirlar.map((v) => (v / T).toFixed(4)).join(';'), val = sinirlar.map((_, i) => (i === j ? 'visible' : 'hidden')).join(';');
  return `<animate attributeName="visibility" calcMode="discrete" values="${val}" keyTimes="${kt}" begin="${begin}" dur="${T}s" repeatCount="${tekrar}"${tekrar === '1' ? ' fill="freeze"' : ''}/>`;
};

/** Gerçek bir müşteri için yürüyüş + oturma animasyonu (SMIL). t0: svg.getCurrentTime(). Parçalar derinlik dilimleridir; her biri
 *  `once` (null = sona) sıra numaralı öğenin önüne eklenmelidir. */
export function musteriSvg(sc: Sahne, c: { ox: number; oy: number }, yol: Nokta[], tohum: number, t0: number): { svg: string; sure: number; parcalar: Array<{ svg: string; once: number | null }> } {
  const P = (x: number, y: number): [number, number] => [(x - y) * TW + c.ox, (x + y) * TH + c.oy];
  const pt = yol.map((n) => P(n.x, n.y)), cum: number[] = [0];
  for (let i = 1; i < pt.length; i++) cum.push(cum[i - 1]! + Math.hypot(pt[i]![0] - pt[i - 1]![0], pt[i]![1] - pt[i - 1]![1]));
  const toplam = Math.max(1, cum[cum.length - 1]!); let zaman = 0; const kp: number[] = [0], kt: number[] = [0], olay: Array<[number, number, number]> = [];
  const zp: Zp[] = [{ t: 0, x: yol[0]!.x, y: yol[0]!.y }];
  for (let i = 1; i < yol.length; i++) { const dg = Math.hypot(yol[i]!.x - yol[i - 1]!.x, yol[i]!.y - yol[i - 1]!.y), mv = dg / 0.9; zaman += mv; kp.push(cum[i]! / toplam); kt.push(zaman); zp.push({ t: zaman, x: yol[i]!.x, y: yol[i]!.y }); if (yol[i]!.bekle > 0) { olay.push([i, zaman, yol[i]!.bekle]); zaman += yol[i]!.bekle; kp.push(cum[i]! / toplam); kt.push(zaman); zp.push({ t: zaman, x: yol[i]!.x, y: yol[i]!.y }); } }
  const sure = zaman, tt = kt.map((v) => (v / sure).toFixed(4)).join(';'), pp = kp.map((v) => v.toFixed(4)).join(';');
  const yol0 = `M${pt.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' L')}`;
  const oturma = olay.find((o) => yol[o[0]]!.bekle > 5);
  const b = (x: number): string => `${(t0 + x).toFixed(2)}s`;
  const yuru = `<g>${kisiFigur('musteri', tohum, sc.marka.renk, sc.marka.renk2, true)}${oturma ? `<set attributeName="visibility" to="hidden" begin="${b(oturma[1])}" dur="${oturma[2]}s" fill="remove"/>` : ''}</g>`;
  const otur = oturma ? `<g visibility="hidden">${kisiFigur('musteri', tohum, sc.marka.renk, sc.marka.renk2, false, true)}<set attributeName="visibility" to="visible" begin="${b(oturma[1])}" dur="${oturma[2]}s" fill="remove"/></g>` : '';
  const hareket = `<animateMotion begin="${b(0)}" dur="${sure.toFixed(2)}s" repeatCount="1" fill="freeze" calcMode="linear" keyPoints="${pp}" keyTimes="${tt}" path="${yol0}"/>`;
  const dil = derinlikDilimleri(sc, zp, sure), yer = dilimYerleri(sc, dil), sinirlar = dil.map((q) => q.a);
  const parcalar = dil.map((_, j) => ({ once: yer[j]!, svg: `<g class="ob t-musteri" data-musteri="1" pointer-events="none" visibility="hidden">${yuru}${otur}${hareket}${gorunurluk(sinirlar, j, sure, b(0), '1')}</g>` }));
  return { sure, parcalar, svg: parcalar.map((q) => q.svg).join('') };
}

export interface Cikti { svg: string; w: number; h: number; ox: number; oy: number }

export function cizSahne(sc: Sahne, uid: string): Cikti {
  const { W, D, tx, H } = sc, zemW = W + tx;
  const sol = -D * TW, sag = zemW * TW, ust = -H * ZU, alt = (zemW + D) * TH + 0.4 * ZU;
  const ox = -sol + PAD, oy = -ust + PAD, w = sag - sol + 2 * PAD, h = alt - ust + 2 * PAD;
  const P = (x: number, y: number, z = 0): [number, number] => [(x - y) * TW + ox, (x + y) * TH - z * ZU + oy];
  const pts = (l: V3[]): string => l.map(([x, y, z]) => P(x, y, z).map((v) => v.toFixed(1)).join(',')).join(' ');
  const poly = (l: V3[], fill: string, extra = ''): string => `<polygon points="${pts(l)}" fill="${fill}" ${extra}/>`;
  const gece = sc.faz === 'gece', aksam = sc.faz === 'aksam';
  const wp = (pl: 'R' | 'L', u0: number, u1: number, z0: number, z1: number): V3[] => (pl === 'R' ? [[u0, 0, z0], [u1, 0, z0], [u1, 0, z1], [u0, 0, z1]] : [[0, u0, z0], [0, u1, z0], [0, u1, z1], [0, u0, z1]]);
  const wpt = (pl: 'R' | 'L', u: number, z: number): V3 => (pl === 'R' ? [u, 0, z] : [0, u, z]);
  const STR = 'stroke="rgba(0,0,0,.28)" stroke-width=".7" stroke-linejoin="round"';
  /** Kutu: üst + sol(+y) + sağ(+x) yüz. */
  const box = (x: number, y: number, z: number, bw: number, bd: number, bh: number, c: string, o: { t?: string; l?: string; r?: string; st?: boolean } = {}): string => {
    const x1 = x + bw, y1 = y + bd, z1 = z + bh, s = o.st === false ? '' : STR;
    return poly([[x, y1, z], [x1, y1, z], [x1, y1, z1], [x, y1, z1]], o.l ?? sh(c, 0.8), s) + poly([[x1, y, z], [x1, y1, z], [x1, y1, z1], [x1, y, z1]], o.r ?? sh(c, 0.62), s) + poly([[x, y, z1], [x1, y, z1], [x1, y1, z1], [x, y1, z1]], o.t ?? c, s);
  };
  const disc = (cx: number, cy: number, z: number, r: number, fill: string, extra = ''): string => { const [sx, sy] = P(cx, cy, z); return `<ellipse cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" rx="${(r * 45.25).toFixed(1)}" ry="${(r * 22.6).toFixed(1)}" fill="${fill}" ${extra}/>`; };
  const line = (a: V3, b: V3, stroke: string, wd: number, extra = ''): string => { const [x1, y1] = P(...a), [x2, y2] = P(...b); return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${wd}" stroke-linecap="round" ${extra}/>`; };
  const dekor = sc.dekor, esik = dekor === 3 ? 1 : 0;

  /* ---------- Tanımlar ---------- */
  const g = (id: string): string => `${uid}-${id}`, u = (id: string): string => `url(#${g(id)})`;
  const defs = `<defs>
<linearGradient id="${g('bg')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1A1B1E"/><stop offset="1" stop-color="#2A2B30"/></linearGradient>
<linearGradient id="${g('cam-gunduz')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BBD7EA"/><stop offset="1" stop-color="#F1EADF"/></linearGradient>
<linearGradient id="${g('cam-aksam')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7A4E6B"/><stop offset="1" stop-color="#F2B27A"/></linearGradient>
<linearGradient id="${g('cam-gece')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#151A36"/><stop offset="1" stop-color="#2D3566"/></linearGradient>
<radialGradient id="${g('isik')}"><stop offset="0" stop-color="#FFE2A8" stop-opacity=".9"/><stop offset=".55" stop-color="#F2B968" stop-opacity=".28"/><stop offset="1" stop-color="#F2B968" stop-opacity="0"/></radialGradient>
<linearGradient id="${g('ip')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C6A477" stop-opacity="0"/><stop offset="1" stop-color="#C6A477" stop-opacity=".9"/></linearGradient>
<linearGradient id="${g('cam-yansima')}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs>`;

  /* ---------- Zemin ---------- */
  const zA: string[] = [], zB: string[] = [], tA: string[] = [], tB: string[] = [];
  const kare = (x: number, y: number): string => { const [a, b] = P(x, y), [c, d] = P(x + 1, y), [e, f] = P(x + 1, y + 1), [gx, hy] = P(x, y + 1); return `M${a.toFixed(1)} ${b.toFixed(1)}L${c.toFixed(1)} ${d.toFixed(1)}L${e.toFixed(1)} ${f.toFixed(1)}L${gx.toFixed(1)} ${hy.toFixed(1)}Z`; };
  for (let x = 0; x < W; x++) for (let y = 0; y < D; y++) ((x + y) % 2 ? zB : zA).push(kare(x, y));
  for (let x = W; x < zemW; x++) for (let y = 0; y < D; y++) ((x + y) % 2 ? tB : tA).push(kare(x, y));
  const zeminRenk = dekor === 3 ? ['#E6D6C5', '#D3C0A8'] : dekor === 2 ? ['#C6A477', '#B89667'] : ['#8C837B', '#7D746D'];
  const zemin = `<path d="${zA.join('')}" fill="${zeminRenk[0]}"/><path d="${zB.join('')}" fill="${zeminRenk[1]}"/>` + (tx ? `<path d="${tA.join('')}" fill="#7F8085"/><path d="${tB.join('')}" fill="#74757A"/>` : '');
  // Standart dekor: ahşap tahta çizgileri (tek path).
  let tahta = ''; if (dekor === 2) { const d: string[] = []; for (let y = 1; y < D; y++) { const [a, b] = P(0, y), [c, e] = P(W, y); d.push(`M${a.toFixed(1)} ${b.toFixed(1)}L${c.toFixed(1)} ${e.toFixed(1)}`); } tahta = `<path d="${d.join('')}" stroke="rgba(70,35,45,.22)" stroke-width=".8" fill="none"/>`; }
  // Premium: altın bordür
  const bordur = dekor === 3 ? `<polygon points="${pts([[0.35, 0.35, 0], [W - 0.35, 0.35, 0], [W - 0.35, D - 0.35, 0], [0.35, D - 0.35, 0]])}" fill="none" stroke="${C.altin}" stroke-width="1.6" opacity=".85"/>` : '';
  const kalinlik = 0.32, kenar = poly([[0, D, 0], [zemW, D, 0], [zemW, D, -kalinlik], [0, D, -kalinlik]], '#2A2B2F') + poly([[zemW, 0, 0], [zemW, D, 0], [zemW, D, -kalinlik], [zemW, 0, -kalinlik]], '#1E1F22');
  /* yol/kaldırım yok: sahne tek şubenin kesiti */

  /* ---------- Duvarlar ---------- */
  const duvarR = '#8A4857', duvarL = '#5C2E3A', lamb = sc.dekor >= 2;
  const dadoR = '#522735', dadoL = '#3A1C25';
  const duvar =
    poly(wp('R', 0, W, 0, H), duvarR) + poly(wp('R', 0, W, 0, 0.95), dadoR) + line([0, 0, 0.95], [W, 0, 0.95], dekor === 3 ? C.altin : sh(C.sam, 0.7), dekor === 3 ? 2.2 : 1.4) +
    poly(wp('L', 0, D, 0, H), duvarL) + poly(wp('L', 0, D, 0, 0.95), dadoL) + line([0, 0, 0.95], [0, D, 0.95], dekor === 3 ? sh(C.altin, 0.8) : sh(C.sam, 0.5), dekor === 3 ? 2.2 : 1.4) +
    // üst kenar kalınlığı ve uç yüzeyler
    poly([[0, -0.22, H], [W, -0.22, H], [W, 0, H], [0, 0, H]], C.sam) + poly([[W, -0.22, 0], [W, 0, 0], [W, 0, H], [W, -0.22, H]], sh(C.sam, 0.62)) +
    poly([[-0.22, 0, H], [0, 0, H], [0, D, H], [-0.22, D, H]], sh(C.sam, 0.85)) + poly([[-0.22, D, 0], [0, D, 0], [0, D, H], [-0.22, D, H]], sh(C.sam, 0.8)) +
    (dekor === 3 ? line([0, 0, H - 0.12], [W, 0, H - 0.12], C.altin, 1.6) + line([0, 0, H - 0.12], [0, D, H - 0.12], sh(C.altin, 0.8), 1.6) : '');
  void lamb;

  /* ---------- Duvara monte nesneler ---------- */
  const marka = sc.marka;
  const gold = C.altin;
  const camF = u(`cam-${sc.faz}`);
  const duvarNesne = (o: Obj): string => {
    const pl = o.duvar!, u0 = o.u0!, u1 = o.u1!, z0 = o.z0!, z1 = o.z1!, kutu = wp(pl, u0, u1, z0, z1), orta = (a: number, b: number, t = 0.5): number => a + (b - a) * t;
    const ic = (m: number): V3[] => wp(pl, u0 + m, u1 - m, z0 + m, z1 - m);
    switch (o.tur) {
      case 'pencere': {
        const cerceve = dekor === 3 ? gold : C.sam, mid = orta(u0, u1);
        return poly(kutu, sh(cerceve, 0.9), STR) + poly(ic(0.07), camF) + poly(ic(0.07), u('cam-yansima')) + line(wpt(pl, mid, z0 + 0.07), wpt(pl, mid, z1 - 0.07), sh(cerceve, 0.9), 2) + line(wpt(pl, u0 + 0.07, orta(z0, z1)), wpt(pl, u1 - 0.07, orta(z0, z1)), sh(cerceve, 0.9), 2) +
          poly(wp(pl, u0 - 0.06, u1 + 0.06, z0 - 0.07, z0), sh(cerceve, 0.75)) + (gece ? poly(ic(0.07), 'rgba(255,214,150,.10)') : '');
      }
      case 'kapi': {
        const d = o.duzey, cerceve = d >= 2 ? gold : sh(C.sam, 0.85), orta = (u0 + u1) / 2;
        let s = poly(kutu, sh(cerceve, 0.8), STR);
        if (d === 0) s += poly(ic(0.08), '#5B3A2B') + poly(wp(pl, u0 + 0.2, u1 - 0.2, 0.25, 1.5), '#6B4636') + poly(wp(pl, u0 + 0.2, u1 - 0.2, 1.7, 2.0), '#6B4636');
        else s += poly(ic(0.08), camF) + poly(ic(0.08), u('cam-yansima')) + line(wpt(pl, orta, 0.08), wpt(pl, orta, z1 - 0.08), sh(cerceve, 0.8), d >= 2 ? 2.2 : 1.6);
        s += `<circle cx="${P(...wpt(pl, d >= 1 ? orta - 0.12 : u1 - 0.22, 1.05)).map((v) => v.toFixed(1)).join('" cy="')}" r="2.2" fill="${gold}"/>`;
        if (d >= 2) s += box(orta - 0.1, -0.25, z1 + 0.1, 0.2, 0.2, 0.28, '#2A2B2F') + poly(wp(pl, orta - 0.07, orta + 0.07, z1 + 0.14, z1 + 0.32), '#FFD58A');
        return s;
      }
      case 'tabela': {
        const bg = sh(C.bg, 0.9), ad = (marka.ad.length > 20 ? marka.ad.slice(0, 19) + '…' : marka.ad).toUpperCase(), [ax, ay] = P(...wpt(pl, u0 + 0.08, z0 + 0.14));
        const fs = Math.min(12, ((u1 - u0 - 0.2) * TW) / Math.max(4, ad.length * 0.86));
        return poly(kutu, bg, `stroke="${o.duzey >= 2 ? gold : sh(gold, 0.7)}" stroke-width="${o.duzey >= 1 ? 1.8 : 1}"`) + (o.duzey >= 1 ? poly(wp(pl, u0 + 0.05, u1 - 0.05, z0 + 0.05, z1 - 0.05), 'none', `stroke="${marka.renk}" stroke-width="1"`) : '') +
          `<text transform="matrix(1 .5 0 1 ${ax.toFixed(1)} ${ay.toFixed(1)})" font-family="Georgia,serif" font-weight="700" font-size="${fs.toFixed(1)}" fill="${gece ? '#FFE2A8' : C.sam}" letter-spacing=".6">${ad.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
      }
      case 'led': return poly(kutu, gece ? '#FFD58A' : sh('#FFD58A', 0.65)) + (gece ? poly(wp(pl, u0, u1, 2.55, 3), 'rgba(255,200,120,.16)') : '');
      case 'tente': {
        let s = ''; const n = Math.round((u1 - u0) / 0.22); const bw = (u1 - u0) / n;
        for (let i = 0; i < n; i++) s += poly(wp(pl, u0 + i * bw, u0 + (i + 1) * bw, z0, z1), i % 2 ? '#F4EEE6' : marka.renk);
        return s + poly(wp(pl, u0, u1, z0 - 0.05, z0), sh(marka.renk, 0.7));
      }
      case 'raf': {
        let s = ''; const n = Math.max(0, o.satirlar[0]!.match(/\d+/) ? +o.satirlar[0]!.match(/\d+/)![0] : 0); const kv = ['#C6A477', '#E6D6C5', '#783D4A', '#A9875E'];
        const sira = [z0, z0 + 0.62]; let k = 0;
        for (const z of sira) {
          s += box(0, u0, z - 0.06, 0.34, u1 - u0, 0.06, '#5B3A2B');
          for (let j = 0; j < Math.floor((u1 - u0) / 0.34); j++) { if (k++ >= n) break; const y = u0 + 0.08 + j * 0.34, c = kv[(j + (z === z0 ? 0 : 2)) % kv.length]!; s += box(0.1, y, z, 0.14, 0.2, 0.26, c, { st: false }); }
        }
        return s;
      }
      case 'banner': { const [cx, cy] = P(...wpt(pl, (u0 + u1) / 2, z0 + (z1 - z0) * 0.62)); return poly(kutu, marka.renk, STR) + poly(wp(pl, u0, u1, z0, z0 + 0.12), sh(marka.renk, 0.7)) + `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${6 + o.duzey}" fill="${C.sam}" opacity=".95"/><text x="${cx.toFixed(1)}" y="${(cy + 3.5).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="${marka.renk2}">${'★'.repeat(Math.min(3, o.duzey))}</text>`; }
      case 'tarif': { let s = poly(kutu, '#4A3426', STR) + poly(ic(0.06), '#1F2A26'); for (let i = 0; i < 2 + o.duzey; i++) s += line(wpt(pl, u0 + 0.14, z1 - 0.22 - i * 0.2), wpt(pl, u1 - 0.14 - (i % 2) * 0.2, z1 - 0.22 - i * 0.2), 'rgba(240,230,215,.75)', 1.1); return s; }
      case 'enerji': { let s = poly(kutu, '#2A2B2F', STR); for (let i = 0; i < Math.min(5, o.duzey + 1); i++) s += poly(wp(pl, u0 + 0.08 + i * 0.1, u0 + 0.14 + i * 0.1, z0 + 0.12, z1 - 0.1), '#7FD6A5'); return s; }
      case 'tablo': return poly(kutu, gold, STR) + poly(ic(0.05), '#2A2B2F') + poly(wp(pl, u0 + 0.14, u0 + 0.48, z0 + 0.14, z1 - 0.14), sh(C.sam, 0.9)) + poly(wp(pl, u0 + 0.4, u1 - 0.12, z0 + 0.22, z1 - 0.3), '#783D4A');
      default: return '';
    }
  };

  /* ---------- Yerde duran nesneler ---------- */
  const karanlik = '#2A2B2F', celik = '#C9C2BA';
  const masaRenk = dekor === 3 ? '#E6D6C5' : dekor === 2 ? '#C6A477' : '#B9AFA4';
  const sandRenk = dekor === 3 ? '#783D4A' : dekor === 2 ? '#5B3A2B' : '#7B716A';
  const zemin0 = (o: Obj): string => {
    const { x, y, w: bw, d: bd } = o; const cx = x + bw / 2, cy = y + bd / 2;
    switch (o.tur) {
      case 'tezgah': {
        const g1 = box(x, y, 0, bw, bd, 1, '#5E2F3A', { st: true });
        const [a, b] = P(x + bw, y + 0.1, 0.12), [c, d] = P(x + bw, y + bd - 0.1, 0.12), [e, f] = P(x + bw, y + bd - 0.1, 0.9), [gg, hh] = P(x + bw, y + 0.1, 0.9);
        return g1 + `<polygon points="${a.toFixed(1)},${b.toFixed(1)} ${c.toFixed(1)},${d.toFixed(1)} ${e.toFixed(1)},${f.toFixed(1)} ${gg.toFixed(1)},${hh.toFixed(1)}" fill="${sh('#783D4A', 0.62)}" stroke="${gold}" stroke-width=".9" opacity=".95"/>` + box(x - 0.04, y - 0.04, 1, bw + 0.08, bd + 0.08, 0.07, C.sam);
      }
      case 'espresso': {
        const n = o.duzey, ct = 1.07, bc = n === 0 ? '#9C9A98' : n === 1 ? celik : n === 2 ? '#D6B98A' : '#C98B56', gh = 0.42 + 0.07 * n;
        let s = box(x, y, ct, bw, bd, gh, bc) + box(x + 0.08, y + 0.08, ct + gh, bw - 0.16, bd - 0.16, 0.1, karanlik);
        const gruplar = 1 + Math.min(2, n); for (let i = 0; i < gruplar; i++) s += box(x + bw - 0.04, y + 0.12 + i * (bd - 0.3) / Math.max(1, gruplar) , ct + 0.18, 0.1, 0.12, 0.1, karanlik, { st: false });
        s += box(x + bw - 0.05, y + 0.1, ct, 0.22, bd - 0.2, 0.05, karanlik, { st: false }); // damlama tepsisi
        s += box(x + bw + 0.02, y + 0.2, ct + 0.05, 0.1, 0.1, 0.1, C.sam, { st: false }) + box(x + bw + 0.02, y + bd - 0.35, ct + 0.05, 0.1, 0.1, 0.1, C.sam, { st: false });
        if (n >= 2) s += line([x + 0.1, y + 0.1, ct + gh + 0.1], [x + 0.1, y + 0.1, ct + gh + 0.45], gold, 1.6);
        return s + `<g id="${g('buhar-espresso')}" data-slot="buhar"></g>`;
      }
      case 'pos': {
        const n = o.duzey, ct = 1.07; let s = box(x, y, ct, bw, bd, 0.14, n ? '#3A3B40' : '#6B6F76');
        s += box(x + 0.05, y + 0.2, ct + 0.14, 0.1, bd - 0.4, n ? 0.42 : 0.3, '#1E1F22', { t: n ? '#7FD6C2' : '#9FB0A8', l: n ? '#4FA89A' : '#6C7B74', r: '#1E1F22' });
        if (n >= 2) s += box(x + 0.32, y + 0.05, ct + 0.14, 0.1, 0.28, 0.3, '#1E1F22', { t: '#7FD6C2' });
        return s;
      }
      case 'vitrin': {
        const ct = 1.07; let s = box(x, y, ct, bw, bd, 0.14, '#2A2B2F');
        s += poly([[x, y + bd, ct + 0.14], [x + bw, y + bd, ct + 0.14], [x + bw, y + bd, ct + 0.14 + 0.5], [x, y + bd, ct + 0.14 + 0.5]], 'rgba(230,214,197,.28)', STR) + poly([[x + bw, y, ct + 0.14], [x + bw, y + bd, ct + 0.14], [x + bw, y + bd, ct + 0.64], [x + bw, y, ct + 0.64]], 'rgba(230,214,197,.18)', STR);
        for (let i = 0; i < 4; i++) s += disc(x + 0.25 + (i % 2) * 0.4, y + 0.28 + Math.floor(i / 2) * 0.5, ct + 0.2, 0.11, i % 2 ? '#D6A25C' : '#B5764A');
        return s + poly([[x, y, ct + 0.64], [x + bw, y, ct + 0.64], [x + bw, y + bd, ct + 0.64], [x, y + bd, ct + 0.64]], 'rgba(230,214,197,.35)', STR);
      }
      case 'degirmen': return box(x, y, 0, bw, bd, 0.7, '#3A3B40') + box(x + 0.1, y + 0.1, 0.7, bw - 0.2, bd - 0.2, 0.4, karanlik) + box(x + 0.18, y + 0.18, 1.1, bw - 0.36, bd - 0.36, 0.5, '#E6D6C5', { t: '#F2E7D8', l: 'rgba(230,214,197,.55)', r: 'rgba(200,185,165,.5)' });
      case 'soguk': {
        let s = box(x, y, 0, bw, bd, bh(o), '#3A3B40'); const rb = o.duzey; const zt = bh(o);
        for (let i = 0; i < rb; i++) { const y0 = y + 0.06 + i * ((bd - 0.12) / rb), y1 = y + 0.06 + (i + 1) * ((bd - 0.12) / rb) - 0.05; s += poly([[x + bw, y0, 0.15], [x + bw, y1, 0.15], [x + bw, y1, zt - 0.12], [x + bw, y0, zt - 0.12]], 'rgba(170,205,225,.45)', 'stroke="#C9C2BA" stroke-width=".8"'); for (let k = 1; k < 4; k++) s += line([x + bw, y0, 0.15 + k * (zt - 0.27) / 4], [x + bw, y1, 0.15 + k * (zt - 0.27) / 4], 'rgba(255,255,255,.5)', 1); }
        return s;
      }
      case 'firin': {
        const zt = bh(o); let s = box(x, y, 0, bw, bd, zt, '#34353A', { t: celik });
        const k = o.duzey; for (let i = 0; i < k; i++) { const y0 = y + 0.08 + i * ((bd - 0.16) / k), y1 = y + 0.08 + (i + 1) * ((bd - 0.16) / k) - 0.06; s += poly([[x + bw, y0, 0.2], [x + bw, y1, 0.2], [x + bw, y1, 0.85], [x + bw, y0, 0.85]], '#E8A24C', 'stroke="#C9C2BA" stroke-width="1"') + poly([[x + bw, y0 + 0.05, 0.25], [x + bw, y1 - 0.05, 0.25], [x + bw, y1 - 0.05, 0.5], [x + bw, y0 + 0.05, 0.5]], 'rgba(255,230,160,.65)'); }
        if (k >= 2) s += box(x + 0.15, y + 0.1, zt, bw - 0.3, bd - 0.2, 0.28, celik);
        return s;
      }
      case 'masa': {
        const [px, py] = [cx, cy];
        return box(px - 0.07, py - 0.07, 0, 0.14, 0.14, 0.5, sh(masaRenk, 0.55), { st: false }) + box(px - 0.22, py - 0.22, 0, 0.44, 0.44, 0.04, sh(masaRenk, 0.5), { st: false }) + disc(px, py, 0.57, 0.46, sh(masaRenk, 0.7)) + disc(px, py, 0.62, 0.46, masaRenk, `stroke="rgba(0,0,0,.22)" stroke-width=".7"`) + disc(px, py, 0.63, 0.1, sh(C.sam, 0.98), 'opacity=".55"');
      }
      case 'dismasa': return box(cx - 0.06, cy - 0.06, 0, 0.12, 0.12, 0.5, '#4A4D54', { st: false }) + disc(cx, cy, 0.57, 0.46, '#5A5D64') + disc(cx, cy, 0.62, 0.46, '#8A8E96', `stroke="rgba(0,0,0,.25)" stroke-width=".7"`);
      case 'sandalye': {
        const ss = o.h > 0.5, sc0 = o.id.startsWith('dis') ? '#6B6F76' : sandRenk;
        const sx = x, sy = y; let s = '';
        const bx = o.w < o.d ? 'x' : 'y'; // arkalıklı sandalyede dar kenar boyunca yön
        const rnk = sc0;
        // bacaklar (3 görünür köşe)
        for (const [lx, ly] of [[sx + 0.04, sy + o.d - 0.05], [sx + o.w - 0.05, sy + o.d - 0.05], [sx + o.w - 0.05, sy + 0.04]] as Array<[number, number]>) s += line([lx, ly, 0], [lx, ly, 0.3], sh(rnk, 0.5), 2);
        s += box(sx, sy, 0.3, o.w, o.d, 0.09, rnk);
        if (ss) { if (bx === 'x') s += box(sx, sy, 0.39, 0.09, o.d, 0.42, rnk); else s += box(sx, sy, 0.39, o.w, 0.09, 0.42, rnk); }
        return s;
      }
      case 'personel': { const [fx, fy] = P(cx, cy, 0); return `<g transform="translate(${fx.toFixed(1)} ${fy.toFixed(1)})"><rect x="-12" y="-44" width="24" height="48" fill="transparent"/>${kisiFigur(o.kisi!.tip, o.kisi!.tohum, sc.marka.renk, sc.marka.renk2, false)}</g>`; }
      case 'bitki': {
        const [px, py] = P(cx, cy, 0), hh = o.h * ZU, r = Math.min(bw, bd) * 26;
        return box(cx - bw * 0.35, cy - bd * 0.35, 0, bw * 0.7, bd * 0.7, 0.38, '#783D4A') + `<circle cx="${(px - r * 0.5).toFixed(1)}" cy="${(py - hh * 0.62).toFixed(1)}" r="${(r * 0.8).toFixed(1)}" fill="#2F6249"/><circle cx="${(px + r * 0.55).toFixed(1)}" cy="${(py - hh * 0.7).toFixed(1)}" r="${(r * 0.75).toFixed(1)}" fill="#3F7D5B"/><circle cx="${px.toFixed(1)}" cy="${(py - hh * 0.95).toFixed(1)}" r="${(r * 0.85).toFixed(1)}" fill="#4E9A6E"/><circle cx="${(px - r * 0.2).toFixed(1)}" cy="${(py - hh * 1.02).toFixed(1)}" r="${(r * 0.3).toFixed(1)}" fill="#7FBF93" opacity=".7"/>`;
      }
      default: return '';
    }
  };
  function bh(o: Obj): number { return o.h; }
  /* gölge: tek path, sol-üst ışık → +x yönüne düşer */
  const golgeler = sc.nesneler.filter((o) => !o.duvar && o.tur !== 'lamba' && o.tur !== 'personel' && o.h > 0.2 && !o.ust).map((o) => { const k = Math.min(0.9, o.h * 0.45) * (o.tur === 'bitki' ? 0.7 : 1), x0 = o.x, x1 = o.x + o.w + k, y0 = o.y + 0.0, y1 = o.y + o.d + 0.0; const [a, b] = P(x0, y0), [c, d] = P(x1, y0), [e, f] = P(x1, y1), [gx, hy] = P(x0, y1); return `M${a.toFixed(1)} ${b.toFixed(1)}L${c.toFixed(1)} ${d.toFixed(1)}L${e.toFixed(1)} ${f.toFixed(1)}L${gx.toFixed(1)} ${hy.toFixed(1)}Z`; });
  const golgeSvg = `<path d="${golgeler.join('')}" fill="#000" opacity="${gece ? 0.22 : 0.26}"/>`;

  const azHareket = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sirali = yerdeListesi(sc, azHareket);
  const yurenKopya = (o: Sirali): string => { const r = sc.nesneler.find((q) => q.id === o.id)!.kisi!.rota!, a0 = P(r[0]![0], r[0]![1], 0), b2 = P(r[1]![0], r[1]![1], 0), d = o.dil!, begin = `-${(o.kisi!.faz * 3.1 % d.T).toFixed(1)}s`; const govde = `<rect x="-12" y="-44" width="24" height="48" fill="transparent"/>${kisiFigur(o.kisi!.tip, o.kisi!.tohum, sc.marka.renk, sc.marka.renk2, true)}`; return `<g class="ob t-personel" data-o="${o.id}" visibility="hidden">${govde}<animateMotion dur="${d.T}s" begin="${begin}" repeatCount="indefinite" calcMode="linear" keyPoints="0;1;1;0;0" keyTimes="0;0.4;0.5;0.9;1" path="M${a0[0].toFixed(1)},${a0[1].toFixed(1)} L${b2[0].toFixed(1)},${b2[1].toFixed(1)}"/>${gorunurluk(d.sinirlar, d.j, d.T, begin, 'indefinite')}</g>`; };
  const yerde = sirali.map((o) => (o.dil ? `<g data-k="${o.k}">${yurenKopya(o)}</g>` : `<g class="ob t-${o.tur}" data-o="${o.id}" data-k="${o.k}">${zemin0(o)}</g>`)).join('');
  const duvarSvg = sc.nesneler.filter((o) => o.duvar).map((o) => `<g class="ob t-${o.tur} w" data-o="${o.id}">${duvarNesne(o)}</g>`).join('');

  /* ---------- Işıklar ---------- */
  const lambalar = sc.nesneler.filter((o) => o.tur === 'lamba');
  const isikKat = !gece && !aksam ? '' : lambalar.map((o) => { const [lx, ly] = P(o.x + 0.2, o.y + 0.2, 0); return `<g class="isoGlow"><ellipse cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" rx="86" ry="46" fill="${u('isik')}" opacity="${gece ? 0.95 : 0.55}"/></g>`; }).join('');
  const lambaSvg = lambalar.map((o) => { const lx = o.x + 0.2, ly = o.y + 0.2, zt = 2.45, [sx, sy] = P(lx, ly, zt), [tx0, ty0] = P(lx, ly, 3.3); return `<g class="ob t-lamba" data-o="${o.id}"><line x1="${tx0.toFixed(1)}" y1="${ty0.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${(sy - 2).toFixed(1)}" stroke="${gold}" stroke-width="1.2" opacity=".75"/><path d="M${(sx - 11).toFixed(1)} ${(sy + 9).toFixed(1)}L${(sx - 4).toFixed(1)} ${(sy - 1).toFixed(1)}L${(sx + 4).toFixed(1)} ${(sy - 1).toFixed(1)}L${(sx + 11).toFixed(1)} ${(sy + 9).toFixed(1)}Z" fill="${dekor === 3 ? gold : sh(C.sam, 0.8)}" stroke="rgba(0,0,0,.3)" stroke-width=".7"/><ellipse cx="${sx.toFixed(1)}" cy="${(sy + 9).toFixed(1)}" rx="11" ry="3.2" fill="${gece || aksam ? '#FFE2A8' : '#E9DFCF'}"/></g>`; }).join('');

  /* ---------- Hareket ve ışık efektleri (yalnızca kozmetik; oyun verisini değiştirmez) ---------- */
  // Pencerelerden zemine düşen güneş/ay ışığı: gündüz sıcak, akşam turuncu, gece soluk mavi.
  const isikRenk = gece ? ['#9DB4FF', 0.07] : aksam ? ['#FFB066', 0.17] : ['#FFF3D6', 0.16];
  const huzmeler = sc.nesneler.filter((o) => o.tur === 'pencere' && o.duvar === 'R').map((o, i) => { const u0 = o.u0!, u1 = o.u1!, k = 2.4 + 0.3 * (i % 2); return `<g class="huzme" style="animation-delay:${i * 700}ms"><polygon points="${pts([[u0, 0, 0], [u1, 0, 0], [u1 + k, k * 1.15, 0], [u0 + k, k * 1.15, 0]])}" fill="${isikRenk[0]}" opacity="${isikRenk[1]}"/></g>`; }).join('');
  const ledKat = sc.nesneler.find((o) => o.tur === 'led') && (gece || aksam) ? `<g class="isoGlow"><polygon points="${pts(wp('R', 1.2, W - 0.3, 2.84, 3.04))}" fill="#FFD9A0" opacity=".55"/></g>` : '';
  const tabelaKat = sc.nesneler.find((o) => o.tur === 'tabela') && gece ? (() => { const o = sc.nesneler.find((q) => q.tur === 'tabela')!; const [tx1, ty1] = P((o.u0! + o.u1!) / 2, 0, (o.z0! + o.z1!) / 2); return `<g class="isoGlow"><ellipse cx="${tx1.toFixed(1)}" cy="${ty1.toFixed(1)}" rx="64" ry="32" fill="${u('isik')}" opacity=".55"/></g>`; })() : '';
  const buharNok = sc.capalar.find((c) => c.tur === 'buhar'), bariVar = sc.nesneler.some((o) => o.kisi?.tip === 'barista');
  const buhar = buharNok && bariVar && !azHareket ? (() => { const [bx, by] = P(buharNok.x, buharNok.y, buharNok.z); return [0, 1, 2].map((i) => `<path class="buhar" style="animation-delay:${i * 900}ms" d="M${(bx + (i - 1) * 4).toFixed(1)} ${by.toFixed(1)} q-4 -8 0 -15 t0 -15" fill="none" stroke="#F2ECE3" stroke-width="2" stroke-linecap="round"/>`).join(''); })() : '';
  const siluet = pts([[0, D, 0], [0, D, H], [0, 0, H], [W, 0, H], [W, 0, 0], [zemW, 0, 0], [zemW, D, 0]]);
  const ton = gece ? `<polygon points="${siluet}" fill="#0E1030" opacity=".30" pointer-events="none"/>` : aksam ? `<polygon points="${siluet}" fill="#7A3A2C" opacity=".10" pointer-events="none"/>` : '';
  void esik;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="isoSvg" viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${sc.sube} izometrik kafe sahnesi">${defs}<rect width="${w.toFixed(0)}" height="${h.toFixed(0)}" fill="${u('bg')}"/>
<g class="isoKat" data-kat="zemin">${kenar}${zemin}${tahta}${bordur}</g><g class="isoKat" data-kat="golge">${golgeSvg}</g>
<g class="isoKat" data-kat="duvar">${duvar}${duvarSvg}</g>
<g class="isoKat" data-kat="huzme" pointer-events="none">${huzmeler}</g><g class="isoKat" data-kat="yerde">${yerde}</g>
<g class="isoKat" data-kat="isik">${ton}${isikKat}${lambaSvg}${ledKat}${tabelaKat}</g>
<g class="isoKat" data-kat="anim" id="${g('anim')}" pointer-events="none">${buhar}</g></svg>`;
  return { svg, w, h, ox, oy };
}

/** Bir nesnenin (veya tüm şubenin) ekran sınır kutusu — kamera odağı için (svg koordinatı). */
export function nesneMerkez(sc: Sahne, o: Obj, ox: number, oy: number): [number, number] {
  const P = (x: number, y: number, z: number): [number, number] => [(x - y) * TW + ox, (x + y) * TH - z * ZU + oy];
  if (o.duvar) { const u = ((o.u0 ?? 0) + (o.u1 ?? 0)) / 2, z = ((o.z0 ?? 0) + (o.z1 ?? 0)) / 2; return o.duvar === 'R' ? P(u, 0, z) : P(0, u, z); }
  return P(o.x + o.w / 2, o.y + o.d / 2, o.h / 2);
}
