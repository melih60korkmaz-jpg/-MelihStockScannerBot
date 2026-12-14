import type { Lang, SrsItem } from '../types';

/** Aralıklı tekrar: 0=yeni, 1=10 dk, 2=1 gün, 3=3 gün, 4=7 gün, 5=14 gün, 6=30 gün */
export const STEPS_MIN = [0, 10, 1440, 4320, 10080, 20160, 43200];
export type Grade = 'again' | 'hard' | 'good' | 'easy';
export const GRADES: { id: Grade; label: string; hint: string; color: string }[] = [
  { id: 'again', label: 'Bilmiyorum', hint: 'Tekrar göster', color: 'bg-rose-500 hover:bg-rose-600' },
  { id: 'hard', label: 'Zorlandım', hint: 'Yakında tekrar', color: 'bg-amber-500 hover:bg-amber-600' },
  { id: 'good', label: 'Hatırladım', hint: 'Normal aralık', color: 'bg-teal-500 hover:bg-teal-600' },
  { id: 'easy', label: 'Çok kolay', hint: 'Aralığı atla', color: 'bg-sky-500 hover:bg-sky-600' },
];
const MIN = 60_000;
/** Çok hata yapılan kelimenin aralığı kısalır (en çok %50) */
const lapseFactor = (lapses: number) => Math.max(0.5, 1 - 0.1 * lapses);

export function nextStage(stage: number, g: Grade): number {
  if (g === 'again') return 1;
  if (g === 'hard') return Math.max(1, stage);
  if (g === 'good') return Math.min(6, stage + 1);
  return Math.min(6, stage + 2);
}
export function intervalMs(stage: number, g: Grade, lapses: number): number {
  const base = STEPS_MIN[Math.max(1, stage)] * MIN;
  const f = g === 'hard' ? 0.7 : 1;
  return Math.max(5 * MIN, base * f * lapseFactor(lapses));
}
export function applyGrade(item: SrsItem | undefined, lang: Lang, g: Grade, now = Date.now()): SrsItem {
  const it: SrsItem = item ?? { lang, stage: 0, due: now, lapses: 0, reps: 0, first: now, last: now };
  const lapses = it.lapses + (g === 'again' ? 1 : 0);
  const stage = nextStage(it.stage, g);
  return { ...it, lang, stage, lapses, reps: it.reps + 1, last: now, due: now + intervalMs(stage, g, lapses) };
}
export function previewLabel(item: SrsItem | undefined, g: Grade): string {
  const lapses = (item?.lapses ?? 0) + (g === 'again' ? 1 : 0);
  const st = nextStage(item?.stage ?? 0, g);
  const m = Math.round(intervalMs(st, g, lapses) / MIN);
  if (m < 60) return `${m} dk`;
  if (m < 1440) return `${Math.round(m / 60)} sa`;
  return `${Math.round(m / 1440)} gün`;
}
export const isDue = (it: SrsItem, now = Date.now()) => it.stage >= 1 && it.due <= now;
export const stageName = (s: number) => ['Yeni', 'Öğreniliyor', 'Tanıdık', 'Pekişiyor', 'İyi', 'Sağlam', 'Ustalaşıldı'][s] ?? 'Yeni';
