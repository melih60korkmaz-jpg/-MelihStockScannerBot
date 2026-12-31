/**
 * Açık kitap düzeni: kapak tek durur, sonrası 2–3, 4–5… diye eşleşir.
 * Tek sayfa görünümünde her "açılım" bir sayfadır.
 */
export const spreadStart = (page: number, spread: boolean) =>
  !spread || page === 1 ? page : page - (page % 2);

export function spreadPages(start: number, spread: boolean, count: number): number[] {
  const pages = !spread || start === 1 ? [start] : [start, start + 1];
  return pages.filter((page) => page >= 1 && page <= count);
}

/** Sonraki (+1) veya önceki (-1) açılımın ilk sayfası; yoksa null. */
export function neighborSpread(page: number, delta: 1 | -1, spread: boolean, count: number): number | null {
  const start = spreadStart(page, spread);
  const target = !spread
    ? start + delta
    : delta === 1
      ? start === 1
        ? 2
        : start + 2
      : start === 2
        ? 1
        : start - 2;
  return target >= 1 && target <= count ? target : null;
}
