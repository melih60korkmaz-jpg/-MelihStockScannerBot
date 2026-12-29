import { Directory, File, FileMode, Paths } from 'expo-file-system';

import type { BookFiles } from '../file-import/importPdf';

const fileAt = (path: string) => new File(Paths.document, path);
const booksDirectory = () => new Directory(Paths.document, 'books');

export const bookFiles: BookFiles = {
  async copyIn(sourceUri, path) {
    booksDirectory().create({ intermediates: true, idempotent: true });
    await new File(sourceUri).copy(fileAt(path));
  },
  async readHead(path) {
    const handle = fileAt(path).open(FileMode.ReadOnly);
    try {
      return await handle.readBytes(1024);
    } finally {
      handle.close();
    }
  },
  size: (path) => fileAt(path).size,
  // Yerel tarafta akışla hesaplanır; büyük PDF JS belleğine alınmaz.
  hash: (path) => fileAt(path).digest('MD5'),
  move: (from, to) => fileAt(from).move(fileAt(to)),
  remove(path) {
    const file = fileAt(path);
    if (file.exists) file.delete();
  },
};

export const bookFileExists = (path: string) => fileAt(path).exists;

/** Uygulama kopyalama sırasında kapandıysa kalan geçici dosyaları siler. Kitap dosyalarına dokunmaz. */
export function cleanUpTempFiles(): void {
  const directory = booksDirectory();
  if (!directory.exists) return;
  for (const entry of directory.list()) {
    if (entry instanceof File && entry.name.startsWith('.tmp-')) entry.delete();
  }
}

export const fileUri = (path: string) => fileAt(path).uri;

/** Kapağı diske yazar ve göreli yolunu döndürür. */
export async function saveCover(bookId: string, base64: string): Promise<string> {
  new Directory(Paths.document, 'covers').create({ intermediates: true, idempotent: true });
  const path = `covers/${bookId}.jpg`;
  await fileAt(path).write(base64, { encoding: 'base64' });
  return path;
}

export const readBase64 = (path: string) => fileAt(path).base64();

export const availableDiskSpace = () => Paths.availableDiskSpace;
