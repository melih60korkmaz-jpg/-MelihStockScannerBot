import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/actions';
import { step } from '../src/core/sim';
import { autoOrder } from '../src/core/supply';
import '../src/core/pricing';
const kur = (seed = 4) => { const s = newGame({ ad: 'T', sehir: 34, tip: 'cadde', seed, ilce: '34:Kadıköy' }).s; s.kasa = 5e6; return { s, b: s.subeler[0]! }; };
describe('otomatik sipariş', () => {
  it('stoksuz geçen günler tüketim tahminini düşürmez', () => {
    const { s, b } = kur(); b.otoSiparis = false; b.kullanim.cup = 400; b.stok.cup = 0; for (let i = 0; i < 3; i++) step(s, 1440);
    expect(b.kullanim.cup).toBe(400);
  });
  it('stok varken tahmin gerçek tüketime yaklaşır', () => { const { s, b } = kur(); b.kullanim.cup = 5000; b.stok.cup = 1e5; for (let i = 0; i < 5; i++) step(s, 1440); expect(b.kullanim.cup!).toBeLessThan(2000); });
  it('teslim süresi + 2 günlük tüketim altına inince sipariş verir, üstündeyse vermez', () => {
    const { s, b } = kur(); b.siparisler = []; b.kullanim.cup = 400; b.stok.cup = 1500; autoOrder(s, b); expect(b.siparisler.some((o) => o.ing === 'cup')).toBe(true);
    b.siparisler = []; b.stok.cup = 1700; autoOrder(s, b); expect(b.siparisler.some((o) => o.ing === 'cup')).toBe(false);
  });
});
