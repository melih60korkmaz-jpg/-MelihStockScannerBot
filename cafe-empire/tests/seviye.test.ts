/** Seviye göstergesi: ilerleme oyun verisinden hesaplanır, aralık dışına taşmaz, seviye atlayınca sıfırlanır. */
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/actions';
import { levelOf } from '../src/core/sim';
import { LEVELS } from '../src/data/catalog';
import { rozetHtml, seviyeIlerleme } from '../src/ui/seviye';

const oyun = () => newGame({ ad: 'T', sehir: 34, tip: 'cadde', seed: 7, ilce: '34:Kadıköy' }).s;

describe('seviye göstergesi', () => {
  it('ilerleme 0..1 aralığında ve marka puanıyla artar', () => {
    const s = oyun(); s.marka_puani = 0; const a = seviyeIlerleme(s); s.marka_puani = 10; const b = seviyeIlerleme(s);
    expect(a).toBeGreaterThanOrEqual(0); expect(b).toBeLessThanOrEqual(1); expect(b).toBeGreaterThan(a);
  });
  it('sonraki seviye şartı sağlanınca seviye artar ve halka yeniden başlar', () => {
    const s = oyun(); s.marka_puani = 13; const lv = levelOf(s), p1 = seviyeIlerleme(s); s.marka_puani = 40; const lv2 = levelOf(s);
    expect(lv2).toBeGreaterThan(lv); expect(p1).toBeGreaterThan(0.8); expect(seviyeIlerleme(s)).toBeLessThan(1);
  });
  it('rozet doğru seviye ve yüzdeyi gösterir; son seviyede halka dolu', () => {
    const s = oyun(); s.marka_puani = 0; expect(rozetHtml(s)).toContain(`Sv ${levelOf(s)}`);
    for (let i = s.subeler.length; i < 30; i++) s.subeler.push(s.subeler[0]!); s.marka_puani = 95;
    expect(levelOf(s)).toBe(LEVELS.length); expect(seviyeIlerleme(s)).toBe(1); expect(rozetHtml(s)).toContain('--p:100%');
  });
});
