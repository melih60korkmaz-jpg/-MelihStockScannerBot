/**
 * Yaprak tasarım jetonları (tek kaynak). Renk, tipografi ve hareket değerleri yalnızca burada tanımlanır.
 * Marka: gece mürdümü, fildişi, lavanta, pudra pembesi, mürekkep siyahı, adaçayı.
 */
export const BRAND = {
  plum: '#35243F', ivory: '#F7F2EA', lavender: '#B8A9C9', blush: '#C98286', ink: '#292530', sage: '#8C9B83', mist: '#E9E5E8', white: '#FFFFFF',
} as const;

export type Palette = Record<'bg'|'bg2'|'card'|'ink'|'sub'|'line'|'brand'|'brandDark'|'forest'|'tint'|'accent'|'danger'|'onBrand'|'lavender'|'lavenderTint'|'blush'|'blushTint'|'sage'|'sageText'|'sageTint'|'overlay', string>;
export const LIGHT: Palette = {
  bg: BRAND.ivory, bg2: '#EFE8DD', card: BRAND.white, ink: BRAND.ink, sub: '#625A6B', line: BRAND.mist,
  brand: BRAND.plum, brandDark: BRAND.plum, forest: BRAND.plum, tint: '#EEE8F4', accent: BRAND.blush, danger: '#A8403A',
  onBrand: '#FFFFFF',        // gece mürdümü / ana vurgu üzerindeki metin
  lavender: BRAND.lavender,  // ikincil buton, filtre
  lavenderTint: '#E6DFEE',   // lavanta yüzey (seçili filtre arka planı)
  blush: BRAND.blush,        // beğeni, favori, rozet
  blushTint: '#F4E3E4',
  sage: BRAND.sage,          // başarı vurgusu (dolgu/ikon)
  sageText: '#52614B',       // başarı metni (AA kontrast)
  sageTint: '#E5EAE1',
  overlay: 'rgba(41,37,48,0.45)',
};
export const DARK: Palette = {
  bg: '#211B27', bg2: '#292231', card: '#302838', ink: '#F5F0F6', sub: '#BDB4C4', line: '#443B4D',
  brand: '#C4AED8', brandDark: '#C4AED8', forest: '#E4D8EE', tint: '#3B3145', accent: '#D99BA4', danger: '#E58A82',
  onBrand: '#211B27',
  lavender: '#8E7BA6', lavenderTint: '#3B3145',
  blush: '#D99BA4', blushTint: '#4A3340',
  sage: '#A5B39C', sageText: '#B7C5AE', sageTint: '#2F3A2E',
  overlay: 'rgba(0,0,0,0.6)',
};
/** Çalışma anında değiştirilebilir palet: ekranlar render sırasında okur; kök bileşen tema değişince yeniden kurulur. */
export const colors: Palette = { ...LIGHT };
export type ThemeMode = 'system' | 'light' | 'dark';
export function applyTheme(dark: boolean) { Object.assign(colors, dark ? DARK : LIGHT); }
export const radius = 14;

/** Boşluk, köşe ve hareket süreleri: tüm bileşenler bu değerleri kullanır. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const rounds = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;
/** Süreler (ms): dokunuş 100–160, ikon 150–220, kart 220–320, ekran 200–350, büyük görsel 300–450. */
export const dur = { tap: 140, icon: 190, card: 260, screen: 300, modal: 250, hero: 400, celebrate: 700 } as const;
export const shadow = (dark: boolean) => ({ shadowColor: dark ? '#000' : BRAND.plum, shadowOpacity: dark ? 0.4 : 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 3 });

/** Tipografi ölçeği: başlık (serif), gövde (sistem sans), etiket. Okuyucu yazı tipi bundan bağımsızdır (fonts.ts: READER_*). */
import { DISPLAY, DISPLAY_ITALIC } from './fonts';
export const type = {
  display: { fontFamily: DISPLAY, fontSize: 30, lineHeight: 36, letterSpacing: -0.3 },
  title: { fontFamily: DISPLAY, fontSize: 22, lineHeight: 28 },
  subtitle: { fontFamily: DISPLAY, fontSize: 17, lineHeight: 23 },
  bookTitle: { fontFamily: DISPLAY, fontSize: 15, lineHeight: 20 },
  bookTitleItalic: { fontFamily: DISPLAY_ITALIC, fontSize: 15, lineHeight: 20 },
  body: { fontSize: 15, lineHeight: 22 },
  caption: { fontSize: 13, lineHeight: 18 },
  button: { fontSize: 15, fontWeight: '600' as const, letterSpacing: 0.1 },
  label: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.4 },
} as const;
