import type { Frag, Pattern } from '../engine';
import { EVENTS_EN } from './events';
import { UI_FRAGS } from './ui';
import { DATA_FRAGS } from './data';
import { EXTRA_EXACT, EXTRA_FRAGS } from './extra';
export const EXACT: Record<string, string> = {
  ...EVENTS_EN,
  ...EXTRA_EXACT,
  'Bir çalışanınız': 'One of your employees',
  'şantiyeniz': 'your site',
  'bir ilde': 'a province',
  'Bir rakip firma': 'A rival firm',
};
export const FRAGS: Frag[] = [...UI_FRAGS, ...DATA_FRAGS, ...EXTRA_FRAGS];
/** Düzenli ifade kalıpları (parça çevirisinden önce uygulanır). */
export const PATTERNS: Pattern[] = [
  [/bütçenin %(\d+)'i/g, '$1% of budget'],
  [/^([\d.,]+) (\S+) (.+?) için ([\d.,]+ ?\S*) yatırım yapılsın mı\?/, 'Invest $4 in $1 $2 $3?'],
];
