/**
 * Çeviri motoru (saf, DOM'a dokunmaz; test edilebilir).
 *  - exact: tam metin eşleşmesi (şablonlar dahil: "{kisi} zam istiyor").
 *  - frag : metin içinde geçen parça eşleşmesi (dinamik cümleler: "Kalan ~148 gün" → "~148 days left").
 *  Eşleşme yoksa metin DEĞİŞMEZ (Türkçe kalır): çeviri eksikliği oyunu asla bozmaz.
 */
export type Frag = [tr: string, en: string];
const MONTHS_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DATE_RE = new RegExp(`(?<![\\p{L}\\d])(\\d{1,2}) (${MONTHS_TR.join('|')}) (\\d{4})(?![\\p{L}\\d])`, 'gu');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Türkçe sayı biçimini İngilizceye çevirir: 1.234.567 → 1,234,567 ; 3,5 → 3.5 (yalnızca kesin Türkçe kalıplar). */
export const numFix = (s: string): string =>
  s.replace(/(?<![\d%])%(\d+(?:,\d+)?)–(\d+(?:,\d+)?)/g, '$1–$2%').replace(/(?<![\d%])%(\d+(?:,\d+)?)/g, '$1%').replace(/(?<![\d.,])\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?(?![\d.])|(?<![\d.,])\d+,\d{1,2}(?![\d,.])/g, (m) => {
    const [i, d] = m.split(',');
    return i!.replace(/\./g, ',') + (d !== undefined ? '.' + d : '');
  });

/** "1 days" → "1 day" gibi çoğul kalıntılarını düzeltir. */
export const pluralFix = (s: string): string =>
  s.replace(/(?<![\d.,])1 (days|months|years|projects|cities|points|apartments|employees|machines|cards|stars|units|loans|orders|offers|tenants|floors|rooms|sets|branches|plots|buildings|workers|weeks)\b/g, (_, w: string) => '1 ' + (w === 'cities' ? 'city' : w === 'branches' ? 'branch' : w.slice(0, -1)));

export interface Translator { tr(text: string): string; size: number }

export type Pattern = [re: RegExp, to: string];
export function createTranslator(exact: Record<string, string>, frags: Frag[], patterns: Pattern[] = []): Translator {
  const map = new Map(Object.entries(exact));
  const fm = new Map<string, string>();
  for (const [a, b] of frags) if (a.length >= 2 && a !== b) fm.set(a, b);
  // Büyük/küçük harf türevleri: "Sonraki" → "sonraki", "Next" → "next" (cümle içi kullanım).
  for (const [a, b] of [...fm]) {
    const c = a[0]!, up = c !== c.toLocaleLowerCase('tr'), lo = c !== c.toLocaleUpperCase('tr');
    const altA = up ? c.toLocaleLowerCase('tr') + a.slice(1) : lo ? c.toLocaleUpperCase('tr') + a.slice(1) : null;
    if (!altA || fm.has(altA) || map.has(altA)) continue;
    const d = b[0]!; const altB = up ? d.toLowerCase() + b.slice(1) : d.toUpperCase() + b.slice(1);
    fm.set(altA, altB);
  }
  const keys = [...fm.keys()].sort((a, b) => b.length - a.length);
  const re = keys.length ? new RegExp(keys.map((k) => (k.length < 7 ? `(?<![\\p{L}])${esc(k)}(?![\\p{L}])` : esc(k))).join('|'), 'gu') : null;
  // Türkçe artık sezgisi: sözlük anahtarlarındaki sözcükler (İngilizce karşılıklarında geçenler hariç).
  // Parça çevirisi sonrası metinde bunlardan biri kalırsa metin YARIM çevrilmiş sayılır ve orijinali (Türkçe) korunur:
  // karışık "Türkçe + English" metin göstermektense tutarlı Türkçe göstermek daha iyidir.
  const words = (t: string) => t.toLocaleLowerCase('tr').match(/[\p{L}]{2,}/gu) ?? [];
  const en = new Set<string>();
  for (const v of [...map.values(), ...fm.values()]) for (const w of words(v)) en.add(w);
  const trWords = new Set<string>();
  for (const k of [...map.keys(), ...fm.keys()]) for (const w of words(k)) if (!en.has(w)) trWords.add(w);
  const hasResidue = (t: string) => { for (const w of words(t)) if (trWords.has(w)) return true; return false; };
  const cache = new Map<string, string>();
  const hasLetter = /\p{L}/u;
  const convert = (s: string): string => {
    const hit = map.get(s); if (hit !== undefined) return hit;
    const t = s.trim();
    if (t !== s && t) { const h2 = map.get(t); if (h2 !== undefined) return s.slice(0, s.indexOf(t)) + h2 + s.slice(s.indexOf(t) + t.length); }
    let out = s.replace(DATE_RE, (_, d: string, m: string, y: string) => `${MONTHS_EN[MONTHS_TR.indexOf(m)]} ${d}, ${y}`);
    for (const [pr, to] of patterns) out = out.replace(pr, to);
    if (re) { const o2 = out.replace(re, (m) => fm.get(m) ?? m); if (o2 !== out) out = hasResidue(o2) ? out : o2; }
    return out;
  };
  return {
    size: map.size + fm.size,
    tr(text: string): string {
      if (!text) return text;
      if (!hasLetter.test(text)) return numFix(text);
      const c = cache.get(text); if (c !== undefined) return c;
      const r = pluralFix(numFix(convert(text)));
      if (cache.size > 6000) cache.clear();
      cache.set(text, r); return r;
    },
  };
}
