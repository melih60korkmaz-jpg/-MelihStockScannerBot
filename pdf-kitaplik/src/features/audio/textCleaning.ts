import { trUpper } from '../../utils/turkish.ts';

const PAGE_NUMBER = /^[\W_]*(sayfa\s*)?(\d{1,4}|[ivxlc]{1,7})([\W_]*(\/|of)?[\W_]*\d{1,4})?[\W_]*$/i;
const ABBREVIATIONS = new Set(['dr', 'prof', 'doç', 'yrd', 'av', 'sn', 'vb', 'vs', 'bkz', 'örn', 'yy', 'no', 'st', 'mr', 'mrs', 'hz', 'alb', 'gen']);

/** Sayfa numarası farklı olsa da aynı üstbilgi eşleşsin diye rakamlar atılır. */
const edgeKey = (line: string) => line.replace(/\d+/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase();

/** Sayfa numaralarını ve komşu sayfalarda yinelenen üst/alt bilgileri ayıklar. */
export function removeFurniture(lines: string[], neighbors: string[][]): string[] {
  const repeated = new Set(neighbors.flat().map(edgeKey).filter(Boolean));
  return lines.filter((line, i) => {
    const edge = i < 2 || i >= lines.length - 2;
    if (!edge) return true;
    return !PAGE_NUMBER.test(line.trim()) && !repeated.has(edgeKey(line));
  });
}

/** Satırları birleştirir; satır sonunda tireyle bölünen sözcükler tekrar tek parça olur. */
export function joinLines(lines: string[]): string {
  let text = '';
  for (const raw of lines) {
    const line = raw.replace(/\u00ad/g, '-').trim();
    if (!line) continue;
    if (/\p{L}-$/u.test(text) && /^\p{Ll}/u.test(line)) text = text.slice(0, -1) + line;
    else text += (text ? ' ' : '') + line;
  }
  return text.replace(/\s+/g, ' ');
}

export function splitSentences(text: string, maxLength = 300): string[] {
  const sentences: string[] = [];
  let start = 0;
  for (const match of text.matchAll(/[.!?…]+["”’)\]]*\s+/g)) {
    const end = match.index + match[0].length;
    const next = text[end] ?? '';
    const word = /(\p{L}+)$/u.exec(text.slice(start, match.index))?.[1] ?? '';
    // "Dr. Ayşe", "A. Hamdi" veya "3. bölüm" cümle sonu değildir.
    if (match[0].startsWith('.') && (ABBREVIATIONS.has(word.toLowerCase()) || word.length === 1)) continue;
    if (next && next !== trUpper(next) && /\p{L}/u.test(next)) continue;
    sentences.push(text.slice(start, end).trim());
    start = end;
  }
  sentences.push(text.slice(start).trim());

  return sentences.filter(Boolean).flatMap((sentence) => {
    const parts: string[] = [];
    let rest = sentence;
    while (rest.length > maxLength) {
      const comma = rest.lastIndexOf(', ', maxLength);
      const space = rest.lastIndexOf(' ', maxLength);
      const cut = comma > maxLength / 2 ? comma + 1 : space > 0 ? space : maxLength;
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    return [...parts, rest];
  });
}

/**
 * Bir sayfanın okunacak cümleleri. OCR ileride eklenirse satırları aynı biçimde buraya verir.
 */
export const pageSentences = (lines: string[], neighbors: string[][]) =>
  splitSentences(joinLines(removeFurniture(lines, neighbors)));
