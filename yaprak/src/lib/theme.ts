import { BRAND, LIGHT, DARK, type Palette } from './palette.ts';
export * from './palette.ts';

/** Çalışma anında değiştirilebilir palet: ekranlar render sırasında okur; kök bileşen tema değişince yeniden kurulur. */
export const colors: Palette = { ...LIGHT };
export type ThemeMode = 'system' | 'light' | 'dark';
export function applyTheme(dark: boolean) { Object.assign(colors, dark ? DARK : LIGHT); }
export const radius = 14;

/** Boşluk, köşe ve hareket süreleri: tüm bileşenler bu değerleri kullanır. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const rounds = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;
/** Süreler (ms): dokunuş 100–160, ikon 150–220, kart 220–320, ekran 200–350, büyük görsel 300–450. */
export const dur = { tap: 140, icon: 190, card: 260, screen: 300, modal: 250, hero: 400, celebrate: 700, pulse: 800 } as const;
export const shadow = (dark: boolean) => ({ shadowColor: dark ? '#000' : BRAND.coffee, shadowOpacity: dark ? 0.4 : 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 3 });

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
