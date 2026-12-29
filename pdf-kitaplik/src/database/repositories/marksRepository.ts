import type { Bookmark, Highlight, HighlightColor, Note } from '../../types/models.ts';
import { createId } from '../../utils/format.ts';
import type { SqlDb } from '../types.ts';

export async function listBookmarks(db: SqlDb, bookId: string): Promise<Bookmark[]> {
  return db.getAllAsync<Bookmark>(
    `SELECT id, book_id AS bookId, page_number AS pageNumber, title, created_at AS createdAt
     FROM bookmarks WHERE book_id = ? ORDER BY page_number`,
    [bookId],
  );
}

export async function addBookmark(db: SqlDb, bookId: string, page: number, title: string): Promise<void> {
  await db.runAsync('INSERT INTO bookmarks (id, book_id, page_number, title, created_at) VALUES (?,?,?,?,?)', [
    createId(), bookId, page, title, Date.now(),
  ]);
}

export async function renameBookmark(db: SqlDb, id: string, title: string): Promise<void> {
  await db.runAsync('UPDATE bookmarks SET title = ? WHERE id = ?', [title, id]);
}

export async function listNotes(db: SqlDb, bookId: string): Promise<Note[]> {
  return db.getAllAsync<Note>(
    `SELECT id, book_id AS bookId, page_number AS pageNumber, content, selected_text AS selectedText,
       created_at AS createdAt, updated_at AS updatedAt
     FROM notes WHERE book_id = ? ORDER BY page_number, created_at`,
    [bookId],
  );
}

export async function addNote(
  db: SqlDb,
  bookId: string,
  page: number,
  content: string,
  selectedText: string | null,
): Promise<void> {
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO notes (id, book_id, page_number, content, selected_text, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?)`,
    [createId(), bookId, page, content, selectedText, now, now],
  );
}

export async function updateNote(db: SqlDb, id: string, content: string): Promise<void> {
  await db.runAsync('UPDATE notes SET content = ?, updated_at = ? WHERE id = ?', [content, Date.now(), id]);
}

export async function listHighlights(db: SqlDb, bookId: string): Promise<Highlight[]> {
  return db.getAllAsync<Highlight>(
    `SELECT id, book_id AS bookId, page_number AS pageNumber, selected_text AS selectedText, color, position,
       created_at AS createdAt
     FROM highlights WHERE book_id = ? ORDER BY page_number, created_at`,
    [bookId],
  );
}

export async function addHighlight(
  db: SqlDb,
  bookId: string,
  page: number,
  text: string,
  color: HighlightColor,
  position: string,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO highlights (id, book_id, page_number, selected_text, color, position, created_at)
     VALUES (?,?,?,?,?,?,?)`,
    [createId(), bookId, page, text, color, position, Date.now()],
  );
}

const TABLES = { bookmark: 'bookmarks', note: 'notes', highlight: 'highlights' } as const;
export type MarkKind = keyof typeof TABLES;

export async function deleteMark(db: SqlDb, kind: MarkKind, id: string): Promise<void> {
  await db.runAsync(`DELETE FROM ${TABLES[kind]} WHERE id = ?`, [id]);
}
