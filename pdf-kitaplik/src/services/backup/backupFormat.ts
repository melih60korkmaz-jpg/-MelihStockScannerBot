/**
 * Tek dosyalık yedek: "RAFB1\n" + 12 haneli bildirim uzunluğu + JSON bildirim + dosyalar art arda.
 * Zip kitaplığı gerekmez; büyük PDF'ler parça parça kopyalanır.
 */
import type { Book, Bookmark, Collection, Highlight, Note, ReadingSession } from '../../types/models.ts';

export interface Manifest {
  version: 1;
  createdAt: number;
  folders: Collection[];
  books: Book[];
  bookmarks: Bookmark[];
  notes: Note[];
  highlights: Highlight[];
  sessions: ReadingSession[];
  files: { path: string; size: number }[];
}

export const MAGIC = 'RAFB1\n';
const LENGTH_DIGITS = 12;
export const HEADER_SIZE = MAGIC.length + LENGTH_DIGITS;
const CHUNK = 1024 * 1024;

export interface Reader {
  read(length: number): Promise<Uint8Array>;
}
export interface Writer {
  write(bytes: Uint8Array): Promise<void>;
}

export async function copyBytes(from: Reader, to: Writer, size: number): Promise<void> {
  for (let left = size; left > 0; ) {
    const chunk = await from.read(Math.min(CHUNK, left));
    if (chunk.length === 0) throw new Error('Dosya beklenenden kısa');
    await to.write(chunk);
    left -= chunk.length;
  }
}

export async function writeHeader(to: Writer, manifest: Manifest): Promise<void> {
  const json = new TextEncoder().encode(JSON.stringify(manifest));
  await to.write(new TextEncoder().encode(MAGIC + String(json.length).padStart(LENGTH_DIGITS, '0')));
  await to.write(json);
}

async function exactly(from: Reader, size: number): Promise<Uint8Array> {
  const result = new Uint8Array(size);
  let offset = 0;
  await copyBytes(from, { write: async (b) => void (result.set(b, offset), (offset += b.length)) }, size);
  return result;
}

/** Dosya yolları yedekten geldiği için yalnızca beklenen klasörlere yazılmasına izin verilir. */
const SAFE_PATH = /^(books|covers)\/[A-Za-z0-9_-]+\.(pdf|jpg)$/;

export async function readHeader(from: Reader): Promise<Manifest> {
  const header = new TextDecoder().decode(await exactly(from, HEADER_SIZE));
  const length = Number(header.slice(MAGIC.length));
  if (!header.startsWith(MAGIC) || !Number.isInteger(length) || length <= 0 || length > 50 * 1024 * 1024) {
    throw new Error('Bu dosya bir Raf yedeği değil');
  }
  const manifest = JSON.parse(new TextDecoder().decode(await exactly(from, length))) as Manifest;
  if (manifest.version !== 1) throw new Error('Yedek daha yeni bir sürümle oluşturulmuş');
  if (manifest.files.some((f) => !SAFE_PATH.test(f.path) || !(f.size >= 0))) throw new Error('Yedek dosyası bozuk');
  return manifest;
}
