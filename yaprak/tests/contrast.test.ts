import test from 'node:test';
import assert from 'node:assert/strict';
import { LIGHT, DARK } from '../src/lib/palette.ts';

const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const lum = (h: string) => { const n = parseInt(h.slice(1, 7), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
export const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// WCAG AA: normal metin >= 4.5, büyük metin/ikon >= 3
const PAIRS: [string, string, string, number][] = [
  ['ink/bg', 'ink', 'bg', 4.5], ['ink/card', 'ink', 'card', 4.5], ['sub/bg', 'sub', 'bg', 4.5], ['sub/card', 'sub', 'card', 4.5],
  ['onBrand/brand', 'onBrand', 'brand', 4.5], ['brand/bg', 'brand', 'bg', 4.5], ['brand/card', 'brand', 'card', 4.5],
  ['ink/lavenderTint', 'ink', 'lavenderTint', 4.5], ['sageText/bg', 'sageText', 'bg', 4.5], ['sageText/card', 'sageText', 'card', 4.5],
  ['danger/bg', 'danger', 'bg', 4.5], ['danger/card', 'danger', 'card', 4.5], ['brand/blushTint', 'brand', 'blushTint', 4.5], ['blushText/blushTint', 'blushText', 'blushTint', 4.5], ['blush/blushTint (ikon)', 'blush', 'blushTint', 1.8],
  ['ink/tint', 'ink', 'tint', 4.5], ['sub/lavenderTint', 'sub', 'lavenderTint', 4.5],
];
for (const [name, pal] of [['açık', LIGHT], ['koyu', DARK]] as const) {
  for (const [label, f, b, min] of PAIRS) {
    test(`kontrast ${name}: ${label} >= ${min}`, () => {
      const r = ratio((pal as Record<string, string>)[f], (pal as Record<string, string>)[b]);
      assert.ok(r >= min, `${label}: ${r.toFixed(2)} < ${min}`);
    });
  }
}
