import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, FileMode, Paths, type FileHandle } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { SqlDb } from '../../database/types';
import { copyBytes, readHeader, writeHeader, type Reader, type Writer } from './backupFormat';
import { collectManifest, restoreRecords } from './restoreData';

const reader = (handle: FileHandle): Reader => ({ read: (length) => handle.readBytes(length) });
const writer = (handle: FileHandle): Writer => ({ write: (bytes) => handle.writeBytes(bytes) });
const documentFile = (path: string) => new File(Paths.document, path);

/** Yedeği geçici klasöre yazar ve paylaşım sayfasını açar (Dosyalar, iCloud Drive vb.). */
export async function createBackup(db: SqlDb): Promise<number> {
  const manifest = await collectManifest(db, (path) => {
    const file = documentFile(path);
    return file.exists ? file.size : null;
  });
  const date = new Date().toISOString().slice(0, 10);
  const target = new File(Paths.cache, `raf-yedek-${date}.rafyedek`);
  target.create({ overwrite: true });
  const out = target.open(FileMode.WriteOnly);
  try {
    await writeHeader(writer(out), manifest);
    for (const { path, size } of manifest.files) {
      const source = documentFile(path).open(FileMode.ReadOnly);
      try {
        await copyBytes(reader(source), writer(out), size);
      } finally {
        source.close();
      }
    }
  } finally {
    out.close();
  }
  await Sharing.shareAsync(target.uri, { mimeType: 'application/octet-stream', dialogTitle: 'Raf yedeğini kaydet' });
  return manifest.books.length;
}

/** Kullanıcının seçtiği yedeği mevcut kitaplığa ekler. Vazgeçilirse null. */
export async function restoreBackup(db: SqlDb): Promise<{ added: number; skipped: number } | null> {
  const selection = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (selection.canceled) return null;
  const source = new File(selection.assets[0].uri);
  const input = source.open(FileMode.ReadOnly);
  const created: File[] = [];
  try {
    const manifest = await readHeader(reader(input));
    for (const name of ['books', 'covers']) new Directory(Paths.document, name).create({ intermediates: true, idempotent: true });
    for (const { path, size } of manifest.files) {
      const target = documentFile(path);
      if (target.exists) {
        input.offset = input.offset! + size;
        continue;
      }
      target.create();
      created.push(target);
      const out = target.open(FileMode.WriteOnly);
      try {
        await copyBytes(reader(input), writer(out), size);
      } finally {
        out.close();
      }
    }
    return await restoreRecords(db, manifest);
  } catch (error) {
    // Yarım kalan geri yüklemede kayda bağlanmamış dosya bırakılmaz.
    const used = new Set((await db.getAllAsync<{ file_path: string }>('SELECT file_path FROM books', [])).map((r) => r.file_path));
    for (const file of created) {
      if (file.exists && !used.has(`books/${file.name}`)) file.delete();
    }
    throw error;
  } finally {
    input.close();
    try {
      source.delete();
    } catch {
      // Önbelleği sistem de temizler.
    }
  }
}
