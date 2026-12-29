import { findByHash, insertBook } from '../../database/repositories/bookRepository.ts';
import type { SqlDb } from '../../database/types.ts';
import type { Book } from '../../types/models.ts';
import { createId } from '../../utils/format.ts';
import { hasPdfHeader, titleFromFileName } from './pdf.ts';

export interface PickedFile {
  uri: string;
  name: string;
}

/** Dosya sistemi işlemleri; yollar belge klasörüne görelidir. */
export interface BookFiles {
  copyIn(sourceUri: string, path: string): Promise<void>;
  readHead(path: string): Promise<Uint8Array>;
  size(path: string): number;
  hash(path: string): Promise<string>;
  move(from: string, to: string): Promise<void>;
  remove(path: string): void;
}

export type ImportResult =
  | { status: 'added'; name: string; book: Book }
  | { status: 'duplicate'; name: string; existingTitle: string }
  | { status: 'invalid'; name: string }
  | { status: 'cancelled'; name: string }
  | { status: 'failed'; name: string; message: string };

/**
 * Önce geçici dosyaya kopyalar, doğrular, sonra kalıcı ada taşıyıp kaydeder.
 * Her başarısız veya iptal edilen yolda kopya silinir; yarım kayıt kalmaz.
 */
export async function importPdf(
  db: SqlDb,
  files: BookFiles,
  picked: PickedFile,
  isCancelled: () => boolean = () => false,
  folderId: string | null = null,
): Promise<ImportResult> {
  const name = picked.name;
  if (isCancelled()) return { status: 'cancelled', name };

  const id = createId();
  const tempPath = `books/.tmp-${id}.pdf`;
  const finalPath = `books/${id}.pdf`;
  let current = tempPath;
  let keep = false;

  try {
    await files.copyIn(picked.uri, tempPath);
    if (isCancelled()) return { status: 'cancelled', name };

    const size = files.size(tempPath);
    if (size === 0 || !hasPdfHeader(await files.readHead(tempPath))) return { status: 'invalid', name };

    const contentHash = await files.hash(tempPath);
    const existing = await findByHash(db, contentHash);
    if (existing) return { status: 'duplicate', name, existingTitle: existing.title };
    if (isCancelled()) return { status: 'cancelled', name };

    await files.move(tempPath, finalPath);
    current = finalPath;

    const book: Book = {
      id,
      ...titleFromFileName(name),
      filePath: finalPath,
      fileSize: size,
      contentHash,
      pageCount: null,
      coverUri: null,
      addedAt: Date.now(),
      lastOpenedAt: null,
      lastReadPage: 1,
      progress: 0,
      readingStatus: 'unread',
      completedAt: null,
      collectionId: folderId,
      isFavorite: false,
      zoom: 1,
    };
    await insertBook(db, book);
    keep = true;
    return { status: 'added', name, book };
  } catch (error) {
    return { status: 'failed', name, message: error instanceof Error ? error.message : String(error) };
  } finally {
    if (!keep) {
      try {
        files.remove(current);
      } catch {
        // Kalan .tmp dosyası bir sonraki açılışta temizlenir.
      }
    }
  }
}
