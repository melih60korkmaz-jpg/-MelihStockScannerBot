import type { Collection } from '../../types/models.ts';
import { createId } from '../../utils/format.ts';
import type { SqlDb } from '../types.ts';

export async function listFolders(db: SqlDb): Promise<Collection[]> {
  const rows = await db.getAllAsync<{ id: string; name: string; parent_id: string | null; created_at: number }>(
    'SELECT id, name, parent_id, created_at FROM collections',
    [],
  );
  return rows.map((row) => ({ id: row.id, name: row.name, parentId: row.parent_id, createdAt: row.created_at }));
}

export async function createFolder(db: SqlDb, name: string, parentId: string | null): Promise<string> {
  const id = createId();
  await db.runAsync('INSERT INTO collections (id, name, parent_id, created_at) VALUES (?,?,?,?)', [
    id,
    name,
    parentId,
    Date.now(),
  ]);
  return id;
}

export async function renameFolder(db: SqlDb, id: string, name: string): Promise<void> {
  await db.runAsync('UPDATE collections SET name = ? WHERE id = ?', [name, id]);
}

/**
 * Klasör silmek kitap silmez: içindeki kitaplar ve alt klasörler bir üst rafa çıkar.
 * Silme en sonda yapıldığı için yarıda kalırsa hiçbir şey kaybolmaz, tekrar denenebilir.
 */
export async function deleteFolder(db: SqlDb, folder: Collection): Promise<void> {
  await db.runAsync('UPDATE books SET collection_id = ? WHERE collection_id = ?', [folder.parentId, folder.id]);
  await db.runAsync('UPDATE collections SET parent_id = ? WHERE parent_id = ?', [folder.parentId, folder.id]);
  await db.runAsync('DELETE FROM collections WHERE id = ?', [folder.id]);
}

/** Klasör kendi içine veya alt klasörüne taşınamaz; böyle istekler atlanır. */
export async function moveFolders(db: SqlDb, folderIds: string[], parentId: string | null): Promise<void> {
  const folders = await listFolders(db);
  const ancestors = new Set<string>();
  for (let id = parentId; id && !ancestors.has(id); id = folders.find((f) => f.id === id)?.parentId ?? null) {
    ancestors.add(id);
  }
  for (const id of folderIds) {
    if (!ancestors.has(id)) await db.runAsync('UPDATE collections SET parent_id = ? WHERE id = ?', [parentId, id]);
  }
}

export async function moveBooks(db: SqlDb, bookIds: string[], folderId: string | null): Promise<void> {
  if (bookIds.length === 0) return;
  const marks = bookIds.map(() => '?').join(',');
  await db.runAsync(`UPDATE books SET collection_id = ? WHERE id IN (${marks})`, [folderId, ...bookIds]);
}
