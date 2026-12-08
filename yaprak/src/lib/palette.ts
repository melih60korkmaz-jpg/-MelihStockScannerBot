/**
 * Yaprak tasarım jetonları (tek kaynak). Renk, tipografi ve hareket değerleri yalnızca burada tanımlanır.
 * Marka: gece mürdümü, fildişi, lavanta, pudra pembesi, mürekkep siyahı, adaçayı.
 */
export const BRAND = {
  plum: '#35243F', ivory: '#F7F2EA', lavender: '#B8A9C9', blush: '#C98286', ink: '#292530', sage: '#8C9B83', mist: '#E9E5E8', white: '#FFFFFF',
} as const;

export type Palette = Record<'bg'|'bg2'|'card'|'ink'|'sub'|'line'|'brand'|'brandDark'|'forest'|'tint'|'accent'|'danger'|'onBrand'|'lavender'|'lavenderTint'|'blush'|'blushTint'|'blushText'|'sage'|'sageText'|'sageTint'|'overlay', string>;
export const LIGHT: Palette = {
  bg: BRAND.ivory, bg2: '#EFE8DD', card: BRAND.white, ink: BRAND.ink, sub: '#625A6B', line: BRAND.mist,
  brand: BRAND.plum, brandDark: BRAND.plum, forest: BRAND.plum, tint: '#EEE8F4', accent: BRAND.blush, danger: '#A8403A',
  onBrand: '#FFFFFF',        // gece mürdümü / ana vurgu üzerindeki metin
  lavender: BRAND.lavender,  // ikincil buton, filtre
  lavenderTint: '#E6DFEE',   // lavanta yüzey (seçili filtre arka planı)
  blush: BRAND.blush,        // beğeni, favori, rozet
  blushTint: '#F4E3E4',
  blushText: '#8F3F46',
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
  blush: '#D99BA4', blushTint: '#4A3340', blushText: '#EDB8BF',
  sage: '#A5B39C', sageText: '#B7C5AE', sageTint: '#2F3A2E',
  overlay: 'rgba(0,0,0,0.6)',
};
