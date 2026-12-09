/**
 * Sayfiye tasarım jetonları (tek kaynak): Kahve & Karamel sistemi.
 * Renkler yalnızca burada tanımlanır; ekranlar `colors` (theme.ts) üzerinden okur.
 * Anlamsal adlar (background, surface, primary, textPrimary …) esas alınır; eski kısa adlar (bg, card, ink, brand …)
 * aynı değerlere bağlı takma adlardır ve geçiş sürecinde ekranlarda kullanılmaya devam eder.
 */
export const BRAND = {
  espresso: '#211914', coffee: '#382820', mocha: '#79533D', caramel: '#C99A6B', cream: '#F5EBDD', white: '#FFFCF7',
} as const;

type Semantic = Record<'background'|'surface'|'surfaceSecondary'|'elevatedSurface'|'primary'|'primaryAccent'|'secondaryAccent'|'textPrimary'|'textSecondary'|'textMuted'|'border'|'divider'|'success'|'warning'|'error'|'onPrimary'|'overlay'|'primaryTint'|'successTint'|'successText'|'errorText'|'accentText', string>;
type Legacy = Record<'bg'|'bg2'|'card'|'ink'|'sub'|'line'|'brand'|'brandDark'|'forest'|'tint'|'accent'|'danger'|'onBrand'|'lavender'|'lavenderTint'|'blush'|'blushTint'|'blushText'|'sage'|'sageText'|'sageTint', string>;
export type Palette = Semantic & Legacy;

const build = (s: Semantic): Palette => ({
  ...s,
  bg: s.background, bg2: s.surfaceSecondary, card: s.surface, ink: s.textPrimary, sub: s.textSecondary, line: s.border,
  brand: s.primary, brandDark: s.primary, forest: s.primary, tint: s.primaryTint, accent: s.primaryAccent, danger: s.errorText,
  onBrand: s.onPrimary,
  lavender: s.secondaryAccent, lavenderTint: s.primaryTint,   // ikincil buton / seçili filtre
  blush: s.primaryAccent, blushTint: s.primaryTint, blushText: s.accentText, // beğeni, favori, rozet
  sage: s.success, sageText: s.successText, sageTint: s.successTint,
});

export const LIGHT: Palette = build({
  background: '#F5EBDD', surface: '#FFFCF7', surfaceSecondary: '#EDE0D0', elevatedSurface: '#FFFCF7',
  primary: '#382820', primaryAccent: '#C99A6B', secondaryAccent: '#79533D',
  textPrimary: '#30251F', textSecondary: '#70615A', textMuted: '#9A8A7C',
  border: '#E2D3C1', divider: '#E9DCCB',
  success: '#5C8A57', warning: '#C98A2B', error: '#B94A3A',
  onPrimary: '#FFFCF7', overlay: 'rgba(33,25,20,0.5)',
  primaryTint: '#EDE0D0', successTint: '#E4EBD8', successText: '#3E6F49', errorText: '#A93F30', accentText: '#79533D',
});
export const DARK: Palette = build({
  background: '#211914', surface: '#30241D', surfaceSecondary: '#3B2B21', elevatedSurface: '#3B2B21',
  primary: '#E5C6A5', primaryAccent: '#D9AD7C', secondaryAccent: '#C99A6B',
  textPrimary: '#F5EBDD', textSecondary: '#C8B6A5', textMuted: '#9C8A7A',
  border: '#514033', divider: '#43342A',
  success: '#8DB87A', warning: '#E0B060', error: '#E58B7A',
  onPrimary: '#211914', overlay: 'rgba(15,10,7,0.66)',
  primaryTint: '#3B2B21', successTint: '#2D3A27', successText: '#9CC88A', errorText: '#E58B7A', accentText: '#D9AD7C',
});
