import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/actions';
import { dayOf } from '../src/core/sim';
import { bitenler, uyarilar } from '../src/ui/uyari';
const kur = () => { const s = newGame({ ad: 'T', sehir: 34, tip: 'cadde', seed: 3, ilce: '34:Kadıköy' }).s; return { s, b: s.subeler[0]! }; };
const stokU = (x: ReturnType<typeof kur>) => uyarilar(x.s, x.b).filter((u) => u.ik === '📦').map((u) => u.m);
describe('stok bitti uyarısı', () => {
  it('stok doluyken biten yok', () => { const x = kur(); expect(bitenler(x.b)).toEqual([]); });
  it('sipariş yolda olsa bile biten malzeme bildirilir (teslim günüyle)', () => {
    const x = kur(); x.b.stok.cup = -2; expect(stokU(x)).toEqual(['Stok bitti: Bardak']);
    x.b.siparisler.push({ id: 1, ing: 'cup', paket: 5, teslim: dayOf(x.s) + 2, odenen: 1, kim: 'yerel', gecikti: false, eksik: false });
    expect(stokU(x)).toEqual(['Stok bitti: Bardak (sipariş 2 güne gelir)']);
  });
  it('menüde kullanılmayan malzeme bitince uyarı çıkmaz; kapalı şubede de çıkmaz', () => {
    const x = kur(); for (const p of Object.values(x.b.menu)) p.aktif = false; x.b.menu.espresso.aktif = true; x.b.stok.choc = 0; expect(bitenler(x.b)).toEqual([]);
    x.b.stok.bean = 0; expect(bitenler(x.b).map((i) => i.id)).toEqual(['bean']); x.b.acik = false; expect(stokU(x).join()).not.toContain('Stok bitti');
  });
});
