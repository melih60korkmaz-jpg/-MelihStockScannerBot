/** Canlı şube sahnesi: salonun yandan kesiti (satır içi SVG). Tüm öğeler simülasyon verisinden gelir (doluluk, personel, bekleyen sipariş, saat, açık/kapalı);
 *  süs hareketleri (buhar, yürüyen müşteri, yıldız) yalnızca CSS transform/opacity ile yapılır ve Ayarlar'daki animasyon moduna uyar.
 *  Sayfa her yenilendiğinde animasyonlar baştan başlamasın diye gecikme, sayfa zaman çizelgesine göre negatif verilir. */
import { h32 } from '../core/derin';
import type { Branch } from '../core/types';

const TEN = ['#f1c9a5', '#e0a97d', '#c68a5c', '#8e5a3a'], SAC = ['#2b1d14', '#5a3a22', '#a8742f', '#1a1a1a', '#7a3a2a'], ONL = ['#e07a3a', '#3aa89a', '#7a5cd6', '#d9534f', '#3a7ac8', '#c8a23a'];

export interface Gokyuzu { renk: string; yildiz: boolean; isik: number }
/** Saate göre pencere dışı: gece, şafak, gün, alacakaranlık. isik: lamba parlaması (0–1). */
export function gokyuzu(saat: number): Gokyuzu {
  if (saat < 5.5 || saat >= 20.5) return { renk: '#141b36', yildiz: true, isik: 1 };
  if (saat < 8) return { renk: '#e8b184', yildiz: false, isik: 0.4 };
  if (saat < 17) return { renk: '#86c8ea', yildiz: false, isik: 0 };
  if (saat < 20.5) return { renk: '#d98a62', yildiz: false, isik: 0.6 };
  return { renk: '#141b36', yildiz: true, isik: 1 };
}
const gec = (sn: number, ek = 0): string => `animation-delay:-${(((typeof performance !== 'undefined' ? performance.now() : 0) / 1000 + ek) % sn).toFixed(2)}s`;
function kisi(x: number, y: number, tohum: number, olcek = 1, ek = ''): string {
  const t = TEN[h32(tohum, 1) % 4]!, g = ONL[h32(tohum, 2) % ONL.length]!, s = SAC[h32(tohum, 3) % 5]!;
  return `<g transform="translate(${x} ${y}) scale(${olcek})" ${ek}><rect x="-5" y="-14" width="10" height="14" rx="4" fill="${g}"/><circle cx="0" cy="-19" r="5" fill="${t}"/><path d="M-5 -20 q5 -8 10 0 z" fill="${s}"/></g>`;
}
export interface SahneGirdi { saat: number; masa: number; dolu: number; personel: number; bekleyen: number; acik: boolean; kayip: number; ikon: string; ad: string; tohum: number }
export function sahneSvg(g: SahneGirdi): string {
  const gk = gokyuzu(g.saat), G = 8, goster = Math.min(G, Math.max(1, g.masa)), doluG = g.dolu <= 0 ? 0 : Math.max(1, Math.min(goster, Math.round(g.dolu / Math.max(1, g.masa) * goster)));
  const bar = Math.min(3, Math.max(g.personel > 0 ? 1 : 0, g.personel)), kuyruk = Math.min(4, Math.ceil(Math.max(0, g.bekleyen) / 4)), yuru = g.acik && g.dolu > 0;
  const yildiz = gk.yildiz ? [[228, 24], [246, 36], [268, 22], [284, 40], [238, 52], [274, 56]].map(([x, y], i) => `<circle class="sh-yildiz" cx="${x}" cy="${y}" r="1.2" fill="#fff6d0" style="${gec(3, i * 0.7)}"/>`).join('') : '';
  const masalar = Array.from({ length: goster }, (_, i) => {
    const sat = i < 4 ? 0 : 1, sut = i % 4, x = 168 + sut * 46 + (sat ? 12 : 0), y = sat ? 130 : 106, o = sat ? 1.1 : 0.9, on = i < doluG;
    const kisiSvg = on ? kisi(x - 13 * o, y + 2, g.tohum + i * 7, o) + (h32(g.tohum, i) % 3 === 0 ? kisi(x + 13 * o, y + 2, g.tohum + i * 11, o) : '') : '';
    const fincan = on ? `<rect x="${x - 3}" y="${y - 9 * o}" width="6" height="5" rx="1.5" fill="#f4ece0"/><path class="sh-buhar" d="M${x} ${y - 11 * o} q-3 -4 0 -8" stroke="rgba(255,255,255,.55)" stroke-width="1.2" fill="none" stroke-linecap="round" style="${gec(2.4, i * 0.5)}"/>` : '';
    return `<g>${kisiSvg}<rect x="${x - 1.5}" y="${y - 6 * o}" width="3" height="${6 * o + 2}" fill="#5b3b22"/><ellipse cx="${x}" cy="${y - 6 * o}" rx="${13 * o}" ry="${4 * o}" fill="${on ? '#8a5a34' : '#6f4a2b'}" stroke="rgba(255,255,255,.14)"/>${fincan}</g>`;
  }).join('');
  const personel = Array.from({ length: bar }, (_, i) => kisi(82 + i * 22, 78, g.tohum * 3 + 100 + i * 37, 1.05)).join('');
  const sira = Array.from({ length: kuyruk }, (_, i) => kisi(34 + i * 15, 138, g.tohum + 200 + i, 1, `class="sh-sira" style="${gec(1.8, i * 0.4)}"`)).join('');
  const yuruyen = yuru ? `<g class="sh-yuru" style="${gec(11)}">${kisi(0, 140, g.tohum + 300, 1)}</g>` : '';
  const lamba = (x: number) => `<line x1="${x}" y1="0" x2="${x}" y2="18" stroke="#3a3a44"/><path d="M${x - 8} 24 q8 -10 16 0 z" fill="#2c2c36" stroke="#4a4a58"/>${gk.isik ? `<ellipse class="sh-isik" cx="${x}" cy="32" rx="26" ry="11" fill="url(#shi)" opacity="${gk.isik.toFixed(2)}"/><circle cx="${x}" cy="25" r="2.4" fill="#ffe7a8"/>` : ''}`;
  return `<svg class="sahne${g.acik ? '' : ' kapali'}" viewBox="0 0 320 156" role="img" aria-label="${g.ad}: ${doluG ? 'salon dolu' : 'salon boş'}, ${g.personel} personel">
<defs><radialGradient id="shi"><stop offset="0" stop-color="#ffd98a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient><linearGradient id="shd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b2a2f"/><stop offset="1" stop-color="#2a1f24"/></linearGradient></defs>
<rect width="320" height="112" fill="url(#shd)"/><rect y="112" width="320" height="44" fill="#4a3426"/><rect y="112" width="320" height="2" fill="rgba(255,255,255,.08)"/>
<rect x="212" y="14" width="92" height="58" rx="4" fill="${gk.renk}" stroke="#6d5a4a" stroke-width="3"/>${yildiz}<path d="M258 14 v58 M212 43 h92" stroke="#6d5a4a" stroke-width="2"/>
${lamba(168)}${lamba(250)}
<rect x="10" y="30" width="108" height="16" rx="4" fill="#25343a" stroke="#e0983c"/><text x="64" y="42" text-anchor="middle" font-size="9" font-weight="700" fill="#f6dfa8">${g.ikon} ${g.acik ? 'AÇIK' : 'KAPALI'}</text>
<rect x="14" y="52" width="40" height="22" rx="3" fill="#59616b" stroke="#8a929c"/><rect x="20" y="58" width="10" height="8" rx="2" fill="#2a2f35"/><circle cx="42" cy="62" r="4" fill="#d9534f" opacity=".85"/>
${g.acik ? [26, 36, 46].map((x, i) => `<path class="sh-buhar" d="M${x} 50 q-4 -6 0 -12 q4 -6 0 -12" stroke="rgba(255,255,255,.5)" stroke-width="1.6" fill="none" stroke-linecap="round" style="${gec(2.8, i * 0.9)}"/>`).join('') : ''}
${personel}
<rect x="8" y="78" width="124" height="34" rx="3" fill="#6a4630"/><rect x="8" y="78" width="124" height="5" fill="#8a5d3d"/>
${masalar}${sira}${yuruyen}
${g.acik ? '' : '<rect width="320" height="156" fill="#0b0d14" opacity=".45"/>'}
</svg>`;
}
/** Şube kartı için kısa özet. */
export function sahneAciklama(b: Branch): string { return `${b.staff.length} personel`; }

/** Şubesiz boş durum çizimi: kapalı, "KİRALIK" tabelalı dükkân; tabela hafifçe sallanır, gece/gündüz saate uyar. */
export function bosDukkan(saat: number): string {
  const gk = gokyuzu(saat);
  return `<svg class="bosd" viewBox="0 0 200 120" role="img" aria-label="Boş dükkân: kiralık"><rect width="200" height="120" rx="12" fill="${gk.renk}"/>
<rect x="0" y="96" width="200" height="24" fill="#3a3d46"/><rect x="40" y="34" width="120" height="62" fill="#3b2f33"/>
<path d="M34 34 h132 l-8 -14 h-116 z" fill="#783d4a"/><path d="M34 34 h132 v6 h-132z" fill="#955b66"/>
<rect x="52" y="48" width="34" height="34" rx="2" fill="#25272d" stroke="#6d5a4a" stroke-width="2"/><rect x="114" y="48" width="34" height="34" rx="2" fill="#25272d" stroke="#6d5a4a" stroke-width="2"/>
<rect x="92" y="52" width="16" height="44" rx="2" fill="#2a1f24" stroke="#6d5a4a" stroke-width="2"/><circle cx="104" cy="76" r="1.6" fill="#c6a477"/>
<g class="sh-tabela" style="${gec(4)}"><line x1="100" y1="34" x2="100" y2="42" stroke="#8a929c" stroke-width="1.5"/><rect x="82" y="42" width="36" height="12" rx="2" fill="#c6a477"/><text x="100" y="51" text-anchor="middle" font-size="7" font-weight="800" fill="#2a1f24">KİRALIK</text></g>
${gk.yildiz ? '<circle cx="24" cy="18" r="1.3" fill="#fff6d0"/><circle cx="170" cy="14" r="1.3" fill="#fff6d0"/><circle cx="184" cy="30" r="1.1" fill="#fff6d0"/>' : '<circle cx="176" cy="20" r="8" fill="#fff0b0" opacity=".9"/>'}
</svg>`;
}
