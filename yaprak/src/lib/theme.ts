export const LIGHT = {
  bg: '#FAF7F1', card: '#FFFFFF', ink: '#202923', sub: '#737D76', line: '#E8E1D6',
  brand: '#2F7055', brandDark: '#20543F', tint: '#E5EFE8', accent: '#C9803A', danger: '#B3402F',
};
export const DARK: typeof LIGHT = {
  bg: '#121613', card: '#1B221D', ink: '#E7ECE8', sub: '#98A39B', line: '#2B342E',
  brand: '#4C9A78', brandDark: '#7CC4A1', tint: '#1F3329', accent: '#D9954F', danger: '#E0705D',
};
/** Çalışma anında değiştirilebilir palet: ekranlar render sırasında okur; kök bileşen tema değişince yeniden kurulur. */
export const colors: typeof LIGHT = { ...LIGHT };
export type ThemeMode = 'system' | 'light' | 'dark';
export function applyTheme(dark: boolean) { Object.assign(colors, dark ? DARK : LIGHT); }
export const radius = 14;
