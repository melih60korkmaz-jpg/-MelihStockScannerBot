/**
 * İzometrik kafe sahnesi — ÇİZİM KATMANI (SVG). Veri katmanından (sahne.ts) gelen nesneleri çizer.
 * Neden SVG: oyunun haritası ve dükkân resimleri zaten SVG; dokunma testi ücretsiz (her nesne bir <g data-o>),
 * yakınlaştırma viewBox ile yapıldığı için her ölçekte keskin; ~300 düğümlük statik sahne mobilde hafiftir.
 * Işık kaynağı sol üst: üst yüz %100, sol (+y) yüz %80, sağ (+x) yüz %62.
 */
import { derinlikSirala, type Obj, type Sahne } from './sahne';

export const TW = 32, TH = 16, ZU = 28, PAD = 26;
type V3 = [number, number, number];
const hex = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const sh = (h: string, k: number): string => { const [r, g, b] = hex(h), f = (v: number): string => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0'); return `#${f(r)}${f(g)}${f(b)}`; };
const C = { bg: '#202124', bo: '#46232D', bo2: '#783D4A', sam: '#E6D6C5', altin: '#C6A477' };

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
      case 'bitki': {
        const [px, py] = P(cx, cy, 0), hh = o.h * ZU, r = Math.min(bw, bd) * 26;
        return box(cx - bw * 0.35, cy - bd * 0.35, 0, bw * 0.7, bd * 0.7, 0.38, '#783D4A') + `<circle cx="${(px - r * 0.5).toFixed(1)}" cy="${(py - hh * 0.62).toFixed(1)}" r="${(r * 0.8).toFixed(1)}" fill="#2F6249"/><circle cx="${(px + r * 0.55).toFixed(1)}" cy="${(py - hh * 0.7).toFixed(1)}" r="${(r * 0.75).toFixed(1)}" fill="#3F7D5B"/><circle cx="${px.toFixed(1)}" cy="${(py - hh * 0.95).toFixed(1)}" r="${(r * 0.85).toFixed(1)}" fill="#4E9A6E"/><circle cx="${(px - r * 0.2).toFixed(1)}" cy="${(py - hh * 1.02).toFixed(1)}" r="${(r * 0.3).toFixed(1)}" fill="#7FBF93" opacity=".7"/>`;
      }
      default: return '';
    }
  };
  function bh(o: Obj): number { return o.h; }
  /* gölge: tek path, sol-üst ışık → +x yönüne düşer */
  const golgeler = sc.nesneler.filter((o) => !o.duvar && o.tur !== 'lamba' && o.h > 0.2 && !o.ust).map((o) => { const k = Math.min(0.9, o.h * 0.45) * (o.tur === 'bitki' ? 0.7 : 1), x0 = o.x, x1 = o.x + o.w + k, y0 = o.y + 0.0, y1 = o.y + o.d + 0.0; const [a, b] = P(x0, y0), [c, d] = P(x1, y0), [e, f] = P(x1, y1), [gx, hy] = P(x0, y1); return `M${a.toFixed(1)} ${b.toFixed(1)}L${c.toFixed(1)} ${d.toFixed(1)}L${e.toFixed(1)} ${f.toFixed(1)}L${gx.toFixed(1)} ${hy.toFixed(1)}Z`; });
  const golgeSvg = `<path d="${golgeler.join('')}" fill="#000" opacity="${gece ? 0.22 : 0.26}"/>`;

  const sirali = derinlikSirala(sc.nesneler);
  const yerde = sirali.map((o) => `<g class="ob t-${o.tur}" data-o="${o.id}">${zemin0(o)}</g>`).join('');
  const duvarSvg = sc.nesneler.filter((o) => o.duvar).map((o) => `<g class="ob t-${o.tur} w" data-o="${o.id}">${duvarNesne(o)}</g>`).join('');

  /* ---------- Işıklar ---------- */
  const lambalar = sc.nesneler.filter((o) => o.tur === 'lamba');
  const isikKat = !gece && !aksam ? '' : lambalar.map((o) => { const [lx, ly] = P(o.x + 0.2, o.y + 0.2, 0); return `<ellipse cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" rx="86" ry="46" fill="${u('isik')}" opacity="${gece ? 0.95 : 0.55}"/>`; }).join('');
  const lambaSvg = lambalar.map((o) => { const lx = o.x + 0.2, ly = o.y + 0.2, zt = 2.45, [sx, sy] = P(lx, ly, zt), [tx0, ty0] = P(lx, ly, 3.3); return `<g class="ob t-lamba" data-o="${o.id}"><line x1="${tx0.toFixed(1)}" y1="${ty0.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${(sy - 2).toFixed(1)}" stroke="${gold}" stroke-width="1.2" opacity=".75"/><path d="M${(sx - 11).toFixed(1)} ${(sy + 9).toFixed(1)}L${(sx - 4).toFixed(1)} ${(sy - 1).toFixed(1)}L${(sx + 4).toFixed(1)} ${(sy - 1).toFixed(1)}L${(sx + 11).toFixed(1)} ${(sy + 9).toFixed(1)}Z" fill="${dekor === 3 ? gold : sh(C.sam, 0.8)}" stroke="rgba(0,0,0,.3)" stroke-width=".7"/><ellipse cx="${sx.toFixed(1)}" cy="${(sy + 9).toFixed(1)}" rx="11" ry="3.2" fill="${gece || aksam ? '#FFE2A8' : '#E9DFCF'}"/></g>`; }).join('');
  const ton = gece ? `<rect x="0" y="0" width="${w.toFixed(0)}" height="${h.toFixed(0)}" fill="#0E1030" opacity=".30" pointer-events="none"/>` : aksam ? `<rect x="0" y="0" width="${w.toFixed(0)}" height="${h.toFixed(0)}" fill="#7A3A2C" opacity=".10" pointer-events="none"/>` : '';
  void esik;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="isoSvg" viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${sc.sube} izometrik kafe sahnesi">${defs}<rect width="${w.toFixed(0)}" height="${h.toFixed(0)}" fill="${u('bg')}"/>
<g class="isoKat" data-kat="zemin">${kenar}${zemin}${tahta}${bordur}</g><g class="isoKat" data-kat="golge">${golgeSvg}</g>
<g class="isoKat" data-kat="duvar">${duvar}${duvarSvg}</g>
<g class="isoKat" data-kat="yerde">${yerde}</g>
<g class="isoKat" data-kat="isik">${ton}${isikKat}${lambaSvg}</g>
<g class="isoKat" data-kat="anim" id="${g('anim')}"></g></svg>`;
  return { svg, w, h, ox, oy };
}

/** Bir nesnenin (veya tüm şubenin) ekran sınır kutusu — kamera odağı için (svg koordinatı). */
export function nesneMerkez(sc: Sahne, o: Obj, ox: number, oy: number): [number, number] {
  const P = (x: number, y: number, z: number): [number, number] => [(x - y) * TW + ox, (x + y) * TH - z * ZU + oy];
  if (o.duvar) { const u = ((o.u0 ?? 0) + (o.u1 ?? 0)) / 2, z = ((o.z0 ?? 0) + (o.z1 ?? 0)) / 2; return o.duvar === 'R' ? P(u, 0, z) : P(0, u, z); }
  return P(o.x + o.w / 2, o.y + o.d / 2, o.h / 2);
}
