import type { Book, Collection } from '../../types/models.ts';
import { trCompare, trLower } from '../../utils/turkish.ts';

export const childFolders = (folders: Collection[], parentId: string | null) =>
  folders.filter((f) => f.parentId === parentId).sort((a, b) => trCompare(a.name, b.name));

/** Kökten verilen klasöre kadar olan yol. */
export function folderPath(folders: Collection[], id: string | null): Collection[] {
  const path: Collection[] = [];
  let current = folders.find((f) => f.id === id);
  while (current && !path.includes(current)) {
    path.unshift(current);
    const parentId: string | null = current.parentId;
    current = folders.find((f) => f.id === parentId);
  }
  return path;
}

/** Klasör ağacını seçicide göstermek için girinti düzeyiyle düzleştirir. */
export function folderTree(folders: Collection[], parentId: string | null = null, depth = 0): { folder: Collection; depth: number }[] {
  return childFolders(folders, parentId).flatMap((folder) => [
    { folder, depth },
    ...folderTree(folders, folder.id, depth + 1),
  ]);
}

/** Klasörün kendisi ve alt klasörlerindeki kitaplar. */
export function booksUnder(folders: Collection[], books: Book[], id: string): Book[] {
  const ids = new Set([id, ...folderTree(folders, id).map((item) => item.folder.id)]);
  return books.filter((b) => b.collectionId !== null && ids.has(b.collectionId));
}

/** Aynı rafta aynı adlı iki klasör olmasın. Uygunsa null, değilse kullanıcıya gösterilecek neden. */
export function folderNameError(folders: Collection[], name: string, parentId: string | null, selfId?: string): string | null {
  const wanted = trLower(name.trim());
  if (!wanted) return 'Klasör adı boş olamaz';
  const taken = folders.some((f) => f.id !== selfId && f.parentId === parentId && trLower(f.name) === wanted);
  return taken ? 'Bu rafta aynı adlı bir klasör var' : null;
}
