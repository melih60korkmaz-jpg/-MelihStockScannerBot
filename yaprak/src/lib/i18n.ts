/** Metin katmanı temeli: yeni/dokunulan ekranlar t('anahtar') kullanır; yeni dil eklemek için LOCALES'e sözlük eklenir.
 *  Mevcut ekranların çoğu hâlâ doğrudan Türkçe metin içerir (kademeli taşınacak). */
export type Locale = 'tr';
const tr = {
  'profile.export': 'Verilerimi indir (JSON)',
  'profile.export.fail': 'Veriler alınamadı',
  'profile.export.title': 'Sayfiye verilerim',
  'tab.home': 'Ana Sayfa', 'tab.explore': 'Keşfet', 'tab.write': 'Yaz', 'tab.community': 'Topluluk', 'tab.library': 'Kitaplığım', 'tab.profile': 'Profil', 'app.name': 'Sayfiye',
} as const;
export type Key = keyof typeof tr;
const LOCALES: Record<Locale, Record<Key, string>> = { tr };
let current: Locale = 'tr';
export function setLocale(l: Locale) { current = l; }
export function t(key: Key, params?: Record<string, string | number>): string {
  let s: string = LOCALES[current][key] ?? tr[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
