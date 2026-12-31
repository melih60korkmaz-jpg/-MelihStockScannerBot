import type { Book, ReadingStatus } from '../../types/models.ts';
import { searchKey, trCompare } from '../../utils/turkish.ts';

export type SortKey = 'addedAt' | 'lastOpenedAt' | 'title' | 'author';
export type StatusFilter = ReadingStatus | 'all' | 'favorite';

export const SORT_LABELS: Record<SortKey, string> = {
  addedAt: 'Eklenme tarihi',
  lastOpenedAt: 'Son okunma',
  title: 'Kitap adı',
  author: 'Yazar',
};

export function queryBooks(books: Book[], search: string, filter: StatusFilter, sort: SortKey): Book[] {
  const needle = searchKey(search.trim());
  return books
    .filter((book) => {
      if (filter === 'favorite' ? !book.isFavorite : filter !== 'all' && book.readingStatus !== filter) return false;
      return !needle || searchKey(book.title).includes(needle) || searchKey(book.author).includes(needle);
    })
    .sort((a, b) => {
      if (sort === 'title') return trCompare(a.title, b.title);
      if (sort === 'author') return trCompare(a.author, b.author) || trCompare(a.title, b.title);
      // Hiç açılmamış kitaplar sona gider.
      return (b[sort] ?? 0) - (a[sort] ?? 0) || b.addedAt - a.addedAt;
    });
}
