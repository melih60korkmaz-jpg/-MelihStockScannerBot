/**
 * Yaprak tasarım jetonları (tek kaynak): lacivert–mavi sistem.
 * Renkler yalnızca burada tanımlanır; ekranlar `colors` (theme.ts) üzerinden okur.
 * Anlamsal adlar (background, surface, primary, textPrimary …) esas alınır; eski kısa adlar (bg, card, ink, brand …)
 * aynı değerlere bağlı takma adlardır ve geçiş sürecinde ekranlarda kullanılmaya devam eder.
 */
export const BRAND = {
  deepNavy: '#101B2D', navy: '#1D3557', blue: '#457B9D', lightBlue: '#72B7D5', mist: '#F1F5F9', white: '#FFFFFF',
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
  background: '#F1F5F9', surface: '#FFFFFF', surfaceSecondary: '#E8EEF5', elevatedSurface: '#FFFFFF',
  primary: '#1D3557', primaryAccent: '#457B9D', secondaryAccent: '#72B7D5',
  textPrimary: '#101B2D', textSecondary: '#5B6B80', textMuted: '#94A3B8',
  border: '#DCE4ED', divider: '#E2E8F0',
  success: '#16A36A', warning: '#D99528', error: '#DC5454',
  onPrimary: '#FFFFFF', overlay: 'rgba(16,27,45,0.5)',
  primaryTint: '#E1ECF5', successTint: '#DDF3EA', successText: '#0E7A4F', errorText: '#C23B3B', accentText: '#2F5F7F',
});
export const DARK: Palette = build({
  background: '#101B2D', surface: '#17263B', surfaceSecondary: '#1D3557', elevatedSurface: '#243E5E',
  primary: '#72B7D5', primaryAccent: '#457B9D', secondaryAccent: '#8BC8E0',
  textPrimary: '#F1F5F9', textSecondary: '#CBD5E1', textMuted: '#94A3B8',
  border: '#30445C', divider: '#2B3D53',
  success: '#38B981', warning: '#F0B44D', error: '#F07878',
  onPrimary: '#101B2D', overlay: 'rgba(5,10,20,0.62)',
  primaryTint: '#1D3557', successTint: '#12352E', successText: '#38B981', errorText: '#F07878', accentText: '#8BC8E0',
});
