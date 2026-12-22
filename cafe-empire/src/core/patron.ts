/** Patron yetenekleri: bölüm bitirdikçe kazanılan puanla açılan kalıcı üstünlükler. Yeni kuşağa taşınır. */
import { carpan, hooks } from './sim';
import { D } from './derin';
import type { GameState } from './types';

export type PatId = 'orgut' | 'pazarlik' | 'vizyon' | 'lider' | 'usta' | 'guven';
export interface PatTanim { id: PatId; ad: string; ik: string; max: number; ac: string }
export const PATRON: PatTanim[] = [
  { id: 'orgut', ad: 'Örgütçü', ik: '🗂️', max: 2, ac: 'Her yönetici 1 iş daha üstlenebilir.' },
  { id: 'pazarlik', ad: 'Pazarlıkçı', ik: '🤝', max: 3, ac: 'Malzeme gideri %1,5 düşer.' },
  { id: 'vizyon', ad: 'Vizyoner', ik: '🔭', max: 3, ac: 'Tüm şubelerde talep %1,5 artar.' },
  { id: 'lider', ad: 'Ekip lideri', ik: '💛', max: 3, ac: 'Çalışanların motivasyonu her gün biraz toparlanır.' },
  { id: 'usta', ad: 'Kahve ustası', ik: '☕', max: 3, ac: 'Ürün kalitesi %1 artar.' },
  { id: 'guven', ad: 'Gözü arkada kalmaz', ik: '🌙', max: 3, ac: 'Sen yokken kazanç 2 saat daha birikir.' },
];
export interface Pat { puan: number; al: Partial<Record<PatId, number>>; kusak: number }
export const P = (s: GameState): Pat => (D(s).pat ??= { puan: 0, al: {}, kusak: 1 });
/** Yetenek düzeyi; kayda yazmadan okur. */
export const patLv = (s: GameState, id: PatId): number => s.derin?.pat?.al[id] ?? 0;
export function patronAl(s: GameState, id: PatId): { ok: boolean; m: string } {
  const p = P(s), t = PATRON.find((x) => x.id === id); if (!t) return { ok: false, m: 'Yetenek yok.' }; const l = p.al[id] ?? 0;
  if (l >= t.max) return { ok: false, m: 'Bu yetenek en üst düzeyde.' }; if (p.puan < 1) return { ok: false, m: 'Patron puanın yok. Bölüm bitirince kazanırsın.' };
  p.puan--; p.al[id] = l + 1; return { ok: true, m: `${t.ad} düzey ${l + 1} oldu.` };
}
carpan.talep.push((s) => 1 + 0.015 * patLv(s, 'vizyon'));
carpan.kalite.push((s) => 1 + 0.01 * patLv(s, 'usta'));
hooks.gunOnce.push((s, toplam) => {
  const l = patLv(s, 'pazarlik'); if (l) { const x = toplam.gider.malzeme * 0.015 * l; toplam.gider.malzeme -= x; s.kasa += x; }
  const m = patLv(s, 'lider'); if (m) for (const b of s.subeler) for (const e of b.staff) e.motivasyon = Math.min(100, e.motivasyon + 0.25 * m);
});
