import { trLower } from '../../utils/turkish.ts';

/** PDF metni sözcükleri parçalara böler; boşluk ve satır sonu tireleri yok sayılarak eşleştirilir. */
export function compact(text: string): { value: string; map: number[] } {
  let value = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (/[\s\u00ad-]/.test(char)) continue;
    // Tek tek küçültmek uzunluğu korur, böylece konum eşlemesi bozulmaz.
    value += trLower(char)[0] ?? char;
    map.push(i);
  }
  return { value, map };
}

/** `text` içindeki eşleşmelerin [başlangıç, bitiş) aralıkları. */
export function findAll(text: string, query: string, limit = Infinity): [number, number][] {
  const needle = compact(query.normalize('NFC')).value;
  if (!needle) return [];
  const { value, map } = compact(text);
  const found: [number, number][] = [];
  for (let at = value.indexOf(needle); at !== -1 && found.length < limit; at = value.indexOf(needle, at + needle.length)) {
    found.push([map[at], map[at + needle.length - 1] + 1]);
  }
  return found;
}
