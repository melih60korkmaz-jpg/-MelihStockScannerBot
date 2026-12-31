export interface Palette {
  background: string;
  card: string;
  text: string;
  textSecondary: string;
  accent: string;
  /** Vurgu rengi üzerindeki metin; açık sarı tonda beyaz okunmadığı için koyu. */
  onAccent: string;
  divider: string;
  danger: string;
  success: string;
  /** Grafik çubukları: kart zemininde en az 3:1 karşıtlık. */
  chart: string;
}

export const lightPalette: Palette = {
  background: '#F7F6F2',
  card: '#FFFFFF',
  text: '#20221F',
  textSecondary: '#85857F',
  accent: '#B99A65',
  onAccent: '#20221F',
  divider: '#E9E7E0',
  danger: '#B4493B',
  success: '#5C7F56',
  chart: '#8F6F3A',
};

export const darkPalette: Palette = {
  background: '#151614',
  card: '#20221E',
  text: '#F1EFE8',
  textSecondary: '#999A90',
  accent: '#C5A46B',
  onAccent: '#151614',
  divider: '#31332E',
  danger: '#E07A6B',
  success: '#8DB585',
  chart: '#C5A46B',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 18, pill: 999 } as const;

/** Kapak görseli olmayan kitaplar için sade bez cilt renkleri. */
export const coverColors = ['#2F4F4A', '#6B3E3A', '#33415C', '#7A6230', '#4B3F5C', '#3E5236', '#5A4A42', '#1F4A63'];
