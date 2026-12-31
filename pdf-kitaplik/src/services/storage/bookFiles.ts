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


export const availableDiskSpace = () => Paths.availableDiskSpace;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000) as unknown as number[]);
  }
  return btoa(binary);
}

/** PDF motorunun istediği bayt aralıklarını okur; istekler sırayla işlenir. */
export function openRange(path: string) {
  const handle = fileAt(path).open(FileMode.ReadOnly);
  let queue: Promise<unknown> = Promise.resolve();
  let closed = false;
  return {
    read(begin: number, end: number): Promise<string | null> {
      const result = queue.then(async () => {
        if (closed) return null;
        handle.offset = begin;
        return toBase64(await handle.readBytes(end - begin));
      });
      queue = result.catch(() => {});
      return result;
    },
    close() {
      queue = queue.then(() => {
        closed = true;
        handle.close();
      });
    },
  };
}

/** Seçilen fotoğrafı uygulama klasörüne alır; eskisini siler. */
export async function saveProfilePhoto(sourceUri: string, previous: string): Promise<string> {
  const path = `profile-${Date.now()}.jpg`;
  await new File(sourceUri).copy(fileAt(path));
  if (previous && fileAt(previous).exists) fileAt(previous).delete();
  return path;
}
