/** Geri dönüş: oyuncu yokken biriken kazanç, günlük hediye ve kafede toplanan bahşişler.
 *  Kurallar burada (arayüzsüz, testlenebilir); gerçek saat dışarıdan verilir. Kaçırılan gün cezalandırılmaz: hediye sırası sıfırlanmaz. */
import { D } from './derin';
import { dayOf } from './sim';
import type { GameState } from './types';

export interface Donus { son: number; hediyeGun: string; hediyeSira: number; bahGun: number; bahAdet: number }
export const YOKLUK_EN_AZ = 30, YOKLUK_TAVAN = 480;   // dakika
/** Birikimin üst süresi (dakika): 8 saat + patron yeteneği. */
export const yoklukTavan = (s: GameState): number => YOKLUK_TAVAN + 120 * (s.derin?.pat?.al.guven ?? 0);
export const BAHSIS_GUNLUK = 25;
const DK = 60000;
export const donusOf = (s: GameState): Donus => (D(s).donus ??= { son: 0, hediyeGun: '', hediyeSira: 0, bahGun: -1, bahAdet: 0 });
const yuvarla = (x: number, k = 100): number => Math.round(x / k) * k;

/** Oyuncunun ayrı kaldığı süre (dakika). İlk açılışta ya da saat geri alındıysa 0. */
export function yoklukDk(s: GameState, simdi: number): number { const v = donusOf(s); return v.son > 0 && simdi > v.son ? Math.floor((simdi - v.son) / DK) : 0; }
/** Son 7 günün ortalama net kârına göre: 8 saatte bir buçuk günlük kâr. Zarar eden zincir birikim yapmaz. */
export function yoklukKazanci(s: GameState, dk: number): number {
  if (dk < YOKLUK_EN_AZ || !s.subeler.length || !s.rapor.length) return 0; const r = s.rapor.slice(-7), ort = r.reduce((a, x) => a + x.kar, 0) / r.length;
  return Math.max(0, yuvarla(ort * 1.5 * Math.min(dk, yoklukTavan(s)) / YOKLUK_TAVAN));
}
export function gorulduYaz(s: GameState, simdi: number): void { donusOf(s).son = simdi; }

export interface Hediye { ik: string; ad: string }
const olcek = (s: GameState): number => s.market.fiyat * (1 + 0.35 * Math.max(0, s.subeler.length - 1));
const HED: Array<{ ik: string; ad: string; para?: number; takipci?: number; moral?: number; marka?: number }> = [
  { ik: '💰', ad: 'Nakit', para: 8000 }, { ik: '📱', ad: 'Takipçi', takipci: 60 }, { ik: '😊', ad: 'Ekip morali', moral: 8 }, { ik: '💰', ad: 'Nakit', para: 15000 },
  { ik: '⭐', ad: 'Marka', marka: 1.5 }, { ik: '📱', ad: 'Takipçi', takipci: 120 }, { ik: '🎁', ad: 'Büyük paket', para: 40000, takipci: 100, moral: 6 },
];
export const HEDIYELER: Hediye[] = HED.map(({ ik, ad }) => ({ ik, ad }));
/** Cihazın yerel takvim günü (YYYY-AA-GG). */
export function gunAnahtari(simdi: number): string { const d = new Date(simdi), i = (n: number): string => String(n).padStart(2, '0'); return `${d.getFullYear()}-${i(d.getMonth() + 1)}-${i(d.getDate())}`; }
export const hediyeHazirMi = (s: GameState, simdi: number): boolean => s.subeler.length > 0 && gunAnahtari(simdi) > donusOf(s).hediyeGun;
export function hediyeAl(s: GameState, simdi: number): { metin: string; buyuk: boolean } | null {
  if (!hediyeHazirMi(s, simdi)) return null; const v = donusOf(s), h = HED[v.hediyeSira % HED.length]!, p: string[] = [];
  if (h.para) { const x = yuvarla(h.para * olcek(s), 500); s.kasa += x; p.push(`+${x.toLocaleString('tr-TR')} ₺`); }
  if (h.takipci) { s.sosyal.takipci += h.takipci; p.push(`+${h.takipci} takipçi`); }
  if (h.moral) { for (const b of s.subeler) for (const e of b.staff) e.motivasyon = Math.min(100, e.motivasyon + h.moral); p.push(`ekip morali +${h.moral}`); }
  if (h.marka) { for (const b of s.subeler) b.marka = Math.min(100, b.marka + h.marka); p.push('şubelerin marka gücü arttı'); }
  v.hediyeGun = gunAnahtari(simdi); v.hediyeSira = (v.hediyeSira + 1) % HED.length; return { metin: p.join(' · '), buyuk: h.ik === '🎁' };
}

/** Son günün gerçek ortalama fişi (ciro / müşteri); veri yoksa 120 ₺. */
const ortFis = (s: GameState): number => { const r = s.rapor[s.rapor.length - 1]; return r && r.musteri > 0 ? r.toplamGelir / r.musteri : 120; };
/** Bahşiş: ortalama fiş tutarından; art arda toplama en çok 5 kat. Oyun günü başına sınırlı. */
export const bahsisVarMi = (s: GameState): boolean => { const v = donusOf(s); return v.bahGun !== dayOf(s) || v.bahAdet < BAHSIS_GUNLUK; };
export function bahsisAl(s: GameState, subeId: number, seri: number): number {
  const b = s.subeler.find((x) => x.id === subeId); if (!b || !bahsisVarMi(s)) return 0; const v = donusOf(s), g = dayOf(s); if (v.bahGun !== g) { v.bahGun = g; v.bahAdet = 0; } v.bahAdet++;
  const x = Math.max(50, yuvarla(ortFis(s) * 0.5 * (1 + 0.25 * (s.subeler.length - 1)), 10)) * Math.max(1, Math.min(5, seri)); s.kasa += x; return x;
}
