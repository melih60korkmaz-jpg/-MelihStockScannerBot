/** Seri dünyası: aynı serideki kitaplarda geçen karakter/mekânları ada göre birleştirir (saf fonksiyon, test edilebilir). */
export type Named = { id: string; book_id: string; name: string };
export type Merged<T extends Named> = { key: string; name: string; items: T[]; bookIds: string[] };

const norm = (s: string) => s.trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');

export function mergeByName<T extends Named>(items: T[]): Merged<T>[] {
  const m = new Map<string, Merged<T>>();
  for (const it of items) {
    const key = norm(it.name); if (!key) continue;
    const g = m.get(key) ?? { key, name: it.name.trim(), items: [], bookIds: [] };
    g.items.push(it); if (!g.bookIds.includes(it.book_id)) g.bookIds.push(it.book_id);
    m.set(key, g);
  }
  return [...m.values()].sort((a, b) => b.bookIds.length - a.bookIds.length || a.name.localeCompare(b.name, 'tr'));
}
/** Birden fazla kitapta geçenler "ortak", yalnızca birinde geçenler "tek kitap". */
export const shared = <T extends Named>(g: Merged<T>[]) => g.filter((x) => x.bookIds.length > 1);
