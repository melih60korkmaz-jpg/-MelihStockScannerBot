export const LIGHT = {
  bg: '#FAF7F1', bg2: '#F5F3EC', card: '#FFFFFF', ink: '#202923', sub: '#778078', line: '#E7E9E3',
  brand: '#2F7055', brandDark: '#20543F', forest: '#173D30', tint: '#E5EFE8', accent: '#C9803A', danger: '#B3402F',
};
export const DARK: typeof LIGHT = {
  bg: '#101713', bg2: '#151D18', card: '#1A241E', ink: '#E6ECE7', sub: '#98A89D', line: '#27342C',
  brand: '#4C9A78', brandDark: '#7CC4A1', forest: '#A8D8C0', tint: '#1E3429', accent: '#D9954F', danger: '#E0705D',
};
/** Çalışma anında değiştirilebilir palet: ekranlar render sırasında okur; kök bileşen tema değişince yeniden kurulur. */
export const colors: typeof LIGHT = { ...LIGHT };
export type ThemeMode = 'system' | 'light' | 'dark';
export function applyTheme(dark: boolean) { Object.assign(colors, dark ? DARK : LIGHT); }
export const radius = 14;

/** Boşluk, köşe ve hareket süreleri: tüm bileşenler bu değerleri kullanır. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const rounds = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const dur = { tap: 150, card: 220, screen: 300, modal: 250, celebrate: 700 } as const;
