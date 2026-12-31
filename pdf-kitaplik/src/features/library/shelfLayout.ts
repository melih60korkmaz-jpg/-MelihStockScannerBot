/** Sayfa sayısı arttıkça sırt kalınlaşır. */
export function spineWidth(pageCount: number | null): number {
  return pageCount === null ? 32 : Math.round(Math.min(44, Math.max(28, 26 + pageCount / 25)));
}

/** Öğeleri sırayla raflara dizer; sığmayan bir alt rafa geçer. */
export function packShelves<T>(items: T[], widthOf: (item: T) => number, rowWidth: number, gap: number): T[][] {
  const rows: T[][] = [];
  let used = 0;
  for (const item of items) {
    const width = widthOf(item);
    const row = rows[rows.length - 1];
    if (row && used + gap + width <= rowWidth) {
      row.push(item);
      used += gap + width;
    } else {
      rows.push([item]);
      used = width;
    }
  }
  return rows;
}
