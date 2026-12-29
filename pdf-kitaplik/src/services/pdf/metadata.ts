/** PDF'lerdeki yazar alanı çoğunlukla bilgisayar veya program adıdır; yalnızca kişi adına benzeyenler alınır. */
const NOT_A_NAME = /admin|user|kullan|unknown|bilinmeyen|microsoft|windows|adobe|office|scan|tarayıcı|pdf|www\.|http|@|\\|\/|\d{2,}|\b(pc|hp|dell|asus|lenovo|acer|toshiba)\b/i;

export function plausibleAuthor(value: unknown): string {
  if (typeof value !== 'string') return '';
  const name = value.normalize('NFC').replace(/\s+/g, ' ').trim();
  const looksLikeName = name.length >= 5 && name.length <= 60 && /^\p{L}[\p{L}.'-]*( [\p{L}.'&,-]+)+$/u.test(name);
  return looksLikeName && !NOT_A_NAME.test(name) ? name : '';
}
