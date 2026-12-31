import type { Book } from '../../types/models.ts';

export function summarize(books: Book[]) {
  const count = (predicate: (book: Book) => boolean) => books.filter(predicate).length;
  return {
    total: books.length,
    unread: count((b) => b.readingStatus === 'unread'),
    reading: count((b) => b.readingStatus === 'reading'),
    completed: count((b) => b.readingStatus === 'completed'),
    later: count((b) => b.readingStatus === 'later'),
    favorites: count((b) => b.isFavorite),
    totalBytes: books.reduce((sum, b) => sum + b.fileSize, 0),
  };
}

export interface Activity {
  key: string;
  type: 'added' | 'opened' | 'completed';
  at: number;
  book: Book;
}

export function recentActivities(books: Book[], limit = 5): Activity[] {
  const events: Activity[] = [];
  for (const book of books) {
    events.push({ key: `a-${book.id}`, type: 'added', at: book.addedAt, book });
    if (book.lastOpenedAt) events.push({ key: `o-${book.id}`, type: 'opened', at: book.lastOpenedAt, book });
    if (book.completedAt) events.push({ key: `c-${book.id}`, type: 'completed', at: book.completedAt, book });
  }
  return events.sort((a, b) => b.at - a.at).slice(0, limit);
}

/** Ana sayfada "devam et" için: en son açılan, yoksa "Okunuyor" işaretli en yeni kitap. */
export function continueBook(books: Book[]): Book | null {
  const candidates = books.filter((b) => b.readingStatus !== 'completed');
  const opened = candidates.filter((b) => b.lastOpenedAt).sort((a, b) => b.lastOpenedAt! - a.lastOpenedAt!);
  return opened[0] ?? candidates.find((b) => b.readingStatus === 'reading') ?? null;
}
