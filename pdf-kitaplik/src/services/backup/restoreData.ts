import { findByHash, insertBook, listBooks } from '../../database/repositories/bookRepository.ts';
import { listFolders } from '../../database/repositories/folderRepository.ts';
import { listBookmarks, listHighlights, listNotes } from '../../database/repositories/marksRepository.ts';
import { listSessions } from '../../database/repositories/sessionRepository.ts';
import type { SqlDb } from '../../database/types.ts';
import type { Manifest } from './backupFormat.ts';

export async function collectManifest(db: SqlDb, sizeOf: (path: string) => number | null): Promise<Manifest> {
  const folders = await listFolders(db);
  const books = await listBooks(db);
  const sessions = await listSessions(db);
  const manifest: Manifest = {
    version: 1, createdAt: Date.now(), folders, books: [], bookmarks: [], notes: [], highlights: [], sessions, files: [],
  };
  for (const book of books) {
    const size = sizeOf(book.filePath);
    if (size === null) continue; // Dosyası kayıp kitap yedeklenmez.
    manifest.books.push(book);
    manifest.files.push({ path: book.filePath, size });
    const cover = book.coverUri ? sizeOf(book.coverUri) : null;
    if (cover !== null) manifest.files.push({ path: book.coverUri!, size: cover });
    manifest.bookmarks.push(...(await listBookmarks(db, book.id)));
    manifest.notes.push(...(await listNotes(db, book.id)));
    manifest.highlights.push(...(await listHighlights(db, book.id)));
  }
  return manifest;
}

/**
 * Yedekteki kayıtları mevcut kitaplığa ekler; hiçbir şeyi silmez veya üzerine yazmaz.
 * Aynı içerikli kitap zaten varsa atlanır. Dosyalar çağrıdan önce yerine konmuş olmalıdır.
 */
export async function restoreRecords(db: SqlDb, manifest: Manifest): Promise<{ added: number; skipped: number }> {
  const run = (sql: string, params: (string | number | null)[]) => db.runAsync(sql, params);
  const existingFolders = new Set((await listFolders(db)).map((f) => f.id));
  for (const f of manifest.folders) {
    if (!existingFolders.has(f.id)) {
      await run('INSERT INTO collections (id, name, created_at) VALUES (?,?,?)', [f.id, f.name, f.createdAt]);
    }
  }
  // Üst klasör bağlantıları, tüm klasörler var olduktan sonra kurulur.
  for (const f of manifest.folders) {
    if (!existingFolders.has(f.id) && f.parentId) {
      await run('UPDATE collections SET parent_id = ? WHERE id = ?', [f.parentId, f.id]);
    }
  }
  const restored = new Set<string>();
  let skipped = 0;
  const ids = new Set((await listBooks(db)).map((b) => b.id));
  for (const book of manifest.books) {
    if (ids.has(book.id) || (await findByHash(db, book.contentHash))) {
      skipped++;
      continue;
    }
    await insertBook(db, book);
    restored.add(book.id);
  }
  for (const m of manifest.bookmarks.filter((x) => restored.has(x.bookId))) {
    await run('INSERT OR IGNORE INTO bookmarks (id, book_id, page_number, title, created_at) VALUES (?,?,?,?,?)', [
      m.id, m.bookId, m.pageNumber, m.title, m.createdAt,
    ]);
  }
  for (const n of manifest.notes.filter((x) => restored.has(x.bookId))) {
    await run('INSERT OR IGNORE INTO notes VALUES (?,?,?,?,?,?,?)', [
      n.id, n.bookId, n.pageNumber, n.content, n.selectedText, n.createdAt, n.updatedAt,
    ]);
  }
  for (const h of manifest.highlights.filter((x) => restored.has(x.bookId))) {
    await run('INSERT OR IGNORE INTO highlights VALUES (?,?,?,?,?,?,?)', [
      h.id, h.bookId, h.pageNumber, h.selectedText, h.color, h.position, h.createdAt,
    ]);
  }
  for (const s of manifest.sessions.filter((x) => restored.has(x.bookId))) {
    await run('INSERT OR IGNORE INTO reading_sessions VALUES (?,?,?,?,?,?)', [
      s.id, s.bookId, s.startedAt, s.endedAt, s.duration, s.pagesRead,
    ]);
  }
  return { added: restored.size, skipped };
}
