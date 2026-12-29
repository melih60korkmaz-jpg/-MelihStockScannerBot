import type { Book, ReadingSession } from '../../types/models.ts';

export const dayKey = (time: number) => {
  const d = new Date(time);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

/** Yaz saati geçişlerinden etkilenmemek için gün gün takvimde geri gidilir. */
function daysAgo(now: number, count: number): number {
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - count);
  return d.getTime();
}

export function secondsByDay(sessions: ReadingSession[]): Map<string, number> {
  const days = new Map<string, number>();
  for (const s of sessions) days.set(dayKey(s.startedAt), (days.get(dayKey(s.startedAt)) ?? 0) + s.duration);
  return days;
}

export function lastDays(sessions: ReadingSession[], count: number, now: number) {
  const days = secondsByDay(sessions);
  return Array.from({ length: count }, (_, i) => {
    const time = daysAgo(now, count - 1 - i);
    return { time, seconds: days.get(dayKey(time)) ?? 0 };
  });
}

/** Art arda okunan gün sayısı; bugün henüz okunmadıysa dünkü seri sürer. */
export function streak(sessions: ReadingSession[], now: number): number {
  const days = secondsByDay(sessions);
  const read = (i: number) => (days.get(dayKey(daysAgo(now, i))) ?? 0) > 0;
  let start = read(0) ? 0 : 1;
  let length = 0;
  while (read(start + length)) length++;
  return length;
}

export function readingSummary(sessions: ReadingSession[], books: Book[], goalMinutes: number, now: number) {
  const perBook = new Map<string, number>();
  for (const s of sessions) perBook.set(s.bookId, (perBook.get(s.bookId) ?? 0) + s.duration);
  const top = [...perBook].sort((a, b) => b[1] - a[1])[0];
  const days = secondsByDay(sessions);
  return {
    totalSeconds: sessions.reduce((sum, s) => sum + s.duration, 0),
    todaySeconds: days.get(dayKey(now)) ?? 0,
    pagesRead: sessions.reduce((sum, s) => sum + s.pagesRead, 0),
    mostRead: top ? { book: books.find((b) => b.id === top[0]) ?? null, seconds: top[1] } : null,
    streak: streak(sessions, now),
    goalDaysThisWeek: lastDays(sessions, 7, now).filter((d) => d.seconds >= goalMinutes * 60).length,
  };
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} sn`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} dk`;
  return `${Math.floor(minutes / 60)} sa ${minutes % 60} dk`;
}
