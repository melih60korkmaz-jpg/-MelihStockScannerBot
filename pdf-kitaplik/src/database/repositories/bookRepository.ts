import { UNKNOWN_AUTHOR } from '../../constants/labels.ts';
import type { Book, ReadingStatus } from '../../types/models.ts';
import type { SqlDb, SqlValue } from '../types.ts';

interface BookRow {
  id: string;
  title: string;
  author: string;
  file_path: string;
  file_size: number;
  content_hash: string;
  page_count: number | null;
  cover_uri: string | null;
  added_at: number;
  last_opened_at: number | null;
  last_read_page: number;
  progress: number;
  reading_status: ReadingStatus;
  completed_at: number | null;
  collection_id: string | null;
  is_favorite: number;
  zoom: number;
}

function toBook(row: BookRow): Book {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    filePath: row.file_path,
    fileSize: row.file_size,
    contentHash: row.content_hash,
    pageCount: row.page_count,
    coverUri: row.cover_uri,
    addedAt: row.added_at,
    lastOpenedAt: row.last_opened_at,
    lastReadPage: row.last_read_page,
    progress: row.progress,
    readingStatus: row.reading_status,
    completedAt: row.completed_at,
    collectionId: row.collection_id,
    isFavorite: row.is_favorite === 1,
    zoom: row.zoom,
  };
}

export async function listBooks(db: SqlDb): Promise<Book[]> {
  const rows = await db.getAllAsync<BookRow>('SELECT * FROM books ORDER BY added_at DESC', []);
  return rows.map(toBook);
}

export async function findByHash(db: SqlDb, hash: string): Promise<Book | null> {
  const row = await db.getFirstAsync<BookRow>('SELECT * FROM books WHERE content_hash = ?', [hash]);
  return row ? toBook(row) : null;
}

export async function insertBook(db: SqlDb, book: Book): Promise<void> {
  await db.runAsync(
    `INSERT INTO books (id, title, author, file_path, file_size, content_hash, page_count, cover_uri, added_at,
       last_opened_at, last_read_page, progress, reading_status, completed_at, collection_id, is_favorite, zoom)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      book.id, book.title, book.author, book.filePath, book.fileSize, book.contentHash, book.pageCount,
      book.coverUri, book.addedAt, book.lastOpenedAt, book.lastReadPage, book.progress, book.readingStatus,
      book.completedAt, book.collectionId, book.isFavorite ? 1 : 0, book.zoom,
    ],
  );
}

export interface BookChanges {
  title?: string;
  author?: string;
  readingStatus?: ReadingStatus;
  isFavorite?: boolean;
}

export async function updateBook(db: SqlDb, id: string, changes: BookChanges, now = Date.now()): Promise<void> {
  const sets: string[] = [];
  const params: SqlValue[] = [];
  const set = (column: string, value: SqlValue) => {
    sets.push(`${column} = ?`);
    params.push(value);
  };
  if (changes.title !== undefined) set('title', changes.title);
  if (changes.author !== undefined) set('author', changes.author);
  if (changes.isFavorite !== undefined) set('is_favorite', changes.isFavorite ? 1 : 0);
  if (changes.readingStatus !== undefined) {
    set('reading_status', changes.readingStatus);
    set('completed_at', changes.readingStatus === 'completed' ? now : null);
  }
  if (sets.length === 0) return;
  await db.runAsync(`UPDATE books SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
}

/** PDF motorunun okuduğu sayfa sayısı ve kapak; `coverPath` belge klasörüne görelidir. */
/** PDF'teki yazar adı yalnızca yazar henüz bilinmiyorsa kullanılır; elle girilen ad korunur. */
export async function setCover(db: SqlDb, id: string, pageCount: number, coverPath: string, author = ''): Promise<void> {
  await db.runAsync(
    `UPDATE books SET page_count = ?, cover_uri = ?,
       author = CASE WHEN author = ? AND ? <> '' THEN ? ELSE author END
     WHERE id = ?`,
    [pageCount, coverPath, UNKNOWN_AUTHOR, author, author, id],
  );
}

/**
 * Okuma konumunu yazar. Okunmamış veya sonraya bırakılmış kitap "Okunuyor" olur;
 * tamamlanmış kitabın durumu değişmez.
 */
export async function savePosition(
  db: SqlDb,
  id: string,
  page: number,
  progress: number,
  zoom: number,
  now = Date.now(),
): Promise<void> {
  await db.runAsync(
    `UPDATE books SET last_read_page = ?, progress = ?, zoom = ?, last_opened_at = ?,
       reading_status = CASE WHEN reading_status = 'completed' THEN 'completed' ELSE 'reading' END
     WHERE id = ?`,
    [page, progress, zoom, now, id],
  );
}

/** Yer imi, not, vurgu ve okuma oturumları yabancı anahtarla birlikte silinir. */
export async function deleteBook(db: SqlDb, id: string): Promise<void> {
  await db.runAsync('DELETE FROM books WHERE id = ?', [id]);
}
