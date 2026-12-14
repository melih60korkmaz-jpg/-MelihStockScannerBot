import type { State } from '../types';
import { DATA } from '../data';

const done = (s: State, l: 'de' | 'en') => Object.values(s.langs[l].lessons).filter((x) => x.done).length;
const learned = (s: State, l: 'de' | 'en') => Object.values(s.srs).filter((x) => x.lang === l && x.stage >= 1).length;
const daysActive = (s: State) => Object.values(s.daily).filter((d) => d.xp > 0).length;
const lvlDone = (s: State, l: 'de' | 'en', lvl: string) => { const ls = DATA[l].lessons.filter((x) => x.level === lvl); return ls.length > 0 && ls.every((x) => s.langs[l].lessons[x.id]?.done); };
const streakMax = (s: State) => { const ks = Object.keys(s.daily).filter((k) => s.daily[k].xp > 0).sort(); let best = 0, cur = 0, prev = 0; ks.forEach((k) => { const t = new Date(k).getTime(); cur = prev && t - prev === 86400000 ? cur + 1 : 1; prev = t; best = Math.max(best, cur); }); return best; };

export interface Badge { id: string; name: string; desc: string; emoji: string; test: (s: State) => boolean }
export const BADGES: Badge[] = [
  { id: 'first', name: 'İlk Adım', desc: 'İlk dersini tamamla', emoji: '🌱', test: (s) => done(s, 'de') + done(s, 'en') >= 1 },
  { id: 'words25', name: 'Kelime Avcısı', desc: '25 kelime öğren', emoji: '🔤', test: (s) => learned(s, 'de') + learned(s, 'en') >= 25 },
  { id: 'words100', name: 'Kelime Koleksiyoncusu', desc: '100 kelime öğren', emoji: '📚', test: (s) => learned(s, 'de') + learned(s, 'en') >= 100 },
  { id: 'words300', name: 'Kelime Ustası', desc: '300 kelime öğren', emoji: '🏛️', test: (s) => learned(s, 'de') + learned(s, 'en') >= 300 },
  { id: 'streak3', name: '3 Günlük Seri', desc: 'Üst üste 3 gün çalış', emoji: '🔥', test: (s) => streakMax(s) >= 3 },
  { id: 'streak7', name: 'Haftalık Seri', desc: 'Üst üste 7 gün çalış', emoji: '⚡', test: (s) => streakMax(s) >= 7 },
  { id: 'a0de', name: 'A0 Almanca', desc: 'Almanca A0 derslerini bitir', emoji: '🇩🇪', test: (s) => lvlDone(s, 'de', 'A0') },
  { id: 'a0en', name: 'A0 İngilizce', desc: 'İngilizce A0 derslerini bitir', emoji: '🇬🇧', test: (s) => lvlDone(s, 'en', 'A0') },
  { id: 'a1de', name: 'A1 Almanca', desc: 'Almanca A1 derslerini bitir', emoji: '🥇', test: (s) => lvlDone(s, 'de', 'A1') },
  { id: 'a1en', name: 'A1 İngilizce', desc: 'İngilizce A1 derslerini bitir', emoji: '🏅', test: (s) => lvlDone(s, 'en', 'A1') },
  { id: 'bi', name: 'İki Dilli Yolcu', desc: 'İki dilde de ders tamamla', emoji: '🌍', test: (s) => done(s, 'de') >= 1 && done(s, 'en') >= 1 },
  { id: 'perfect', name: 'Kusursuz', desc: 'Bir ders sınavını %100 bitir', emoji: '💯', test: (s) => (['de', 'en'] as const).some((l) => Object.values(s.langs[l].lessons).some((x) => x.best >= 100)) },
  { id: 'xp500', name: '500 XP', desc: '500 XP topla', emoji: '⭐', test: (s) => s.xp >= 500 },
  { id: 'xp2000', name: '2000 XP', desc: '2000 XP topla', emoji: '🌟', test: (s) => s.xp >= 2000 },
  { id: 'ears', name: 'Kulak Verdi', desc: '50 dinleme etkinliği yap', emoji: '🎧', test: (s) => Object.values(s.daily).reduce((a, d) => a + d.listens, 0) >= 50 },
  { id: 'rev', name: 'Tekrar Şampiyonu', desc: '100 kelime tekrarı yap', emoji: '🔁', test: (s) => Object.values(s.daily).reduce((a, d) => a + d.reviews, 0) >= 100 },
  { id: 'days7', name: 'Düzenli Öğrenci', desc: '7 farklı gün çalış', emoji: '📅', test: (s) => daysActive(s) >= 7 },
  { id: 'exam', name: 'Sınav Başarısı', desc: 'Bir ünite veya seviye sınavını geç', emoji: '🎓', test: (s) => (['de', 'en'] as const).some((l) => s.langs[l].exams.some((e) => e.passed)) },
];
