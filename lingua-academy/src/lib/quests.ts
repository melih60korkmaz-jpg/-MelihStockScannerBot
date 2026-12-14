import type { State } from '../types';
import { addDays, dayKey } from './util';
import { emptyDay } from './store';

export interface Quest { id: string; label: string; cur: number; goal: number; xp: number }
export function dailyQuests(s: State): Quest[] {
  const d = s.daily[dayKey()] ?? emptyDay(); const min = (d.sec.de + d.sec.en) / 60;
  return [
    { id: 'time', label: `${s.settings.goalMin} dakika çalış`, cur: Math.min(min, s.settings.goalMin), goal: s.settings.goalMin, xp: 20 },
    { id: 'review', label: '10 kelime tekrar et', cur: Math.min(d.reviews, 10), goal: 10, xp: 15 },
    { id: 'q', label: '20 soru cevapla', cur: Math.min(d.total, 20), goal: 20, xp: 15 },
    { id: 'listen', label: '5 kez dinle', cur: Math.min(d.listens, 5), goal: 5, xp: 10 },
  ];
}
export function weeklyQuests(s: State): Quest[] {
  const days = Array.from({ length: 7 }, (_, i) => s.daily[dayKey(addDays(new Date(), -i))]).filter(Boolean);
  const sum = (f: (x: ReturnType<typeof emptyDay>) => number) => days.reduce((a, x) => a + f(x), 0);
  return [
    { id: 'w-days', label: '5 gün çalış', cur: Math.min(5, days.filter((x) => x.xp > 0).length), goal: 5, xp: 60 },
    { id: 'w-lessons', label: '3 ders tamamla', cur: Math.min(3, sum((x) => x.lessons)), goal: 3, xp: 80 },
    { id: 'w-rev', label: '50 kelime tekrarı', cur: Math.min(50, sum((x) => x.reviews)), goal: 50, xp: 60 },
  ];
}
