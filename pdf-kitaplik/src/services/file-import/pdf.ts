import { UNKNOWN_AUTHOR } from '../../constants/labels.ts';

/** PDF başlığı dosyanın ilk 1024 baytı içinde bulunmalıdır. */
export function hasPdfHeader(head: Uint8Array): boolean {
  const limit = Math.min(head.length, 1024) - 4;
  for (let i = 0; i < limit; i++) {
    // "%PDF-"
    if (head[i] === 0x25 && head[i + 1] === 0x50 && head[i + 2] === 0x44 && head[i + 3] === 0x46 && head[i + 4] === 0x2d) {
      return true;
    }
  }
  return false;
}

/** Yazar dosya adından tahmin edilmez; yanlış bilgi üretmektense kullanıcı düzenler. */
export function titleFromFileName(name: string): { title: string; author: string } {
  const title = name
    .normalize('NFC')
    .replace(/\.pdf$/i, '')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { title: title || 'Adsız kitap', author: UNKNOWN_AUTHOR };
}
