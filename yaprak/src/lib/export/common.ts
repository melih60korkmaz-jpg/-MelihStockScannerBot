// Dışa aktarma için ortak model ve yardımcılar (saf fonksiyonlar; EPUB/DOCX/PDF aynı kaynağı kullanır).
import { parseBlocks, parseInline, type Span } from '../markup.ts';

export type CoverImage = { bytes: Uint8Array; type: 'image/jpeg' | 'image/png'; width: number; height: number };
export type ExportChapter = { title: string; content: string };
export type ExportBook = { id: string; title: string; author: string; description: string; language: string; cover: CoverImage | null; chapters: ExportChapter[]; date: Date };

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** XML 1.0'da geçersiz kontrol karakterlerini atar */
export const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '').replace(/\r\n?/g, '\n');
export type Item = { type: 'p' | 'h' | 'q' | 'hr'; spans: Span[] };
/** Bölüm metnini sıralı öğelere çevirir (görseller kitap dosyasına alınmaz) */
export function items(content: string): Item[] {
  return parseBlocks(clean(content ?? '')).filter((b) => b.type !== 'img').map((b) => ({ type: b.type as Item['type'], spans: b.type === 'hr' ? [] : parseInline(b.text) }));
}
export const slug = (s: string) => (s.toLocaleLowerCase('tr-TR').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'kitap').slice(0, 60);
export const isoNoMs = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

/** PNG/JPEG baytlarından tür ve boyut çıkarır; tanınmazsa null */
export function sniffImage(b: Uint8Array): CoverImage | null {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); return { bytes: b, type: 'image/png', width: dv.getUint32(16), height: dv.getUint32(20) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { bytes: b, type: 'image/jpeg', height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8] };
      i += 2 + ((b[i + 2] << 8) | b[i + 3]);
    }
  }
  return null;
}
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function base64(b: Uint8Array): string {
  let o = ''; for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    o += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '=');
  }
  return o;
}
