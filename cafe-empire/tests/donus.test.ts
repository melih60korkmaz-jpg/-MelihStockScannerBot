import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/actions';
import { step } from '../src/core/sim';
import { deserialize, serialize } from '../src/core/save';
import { BAHSIS_GUNLUK, bahsisAl, bahsisVarMi, donusOf, gorulduYaz, gunAnahtari, hediyeAl, hediyeHazirMi, HEDIYELER, yoklukDk, yoklukKazanci } from '../src/core/donus';
import type { DayReport } from '../src/core/types';
const kur = () => { const s = newGame({ ad: 'T', sehir: 34, tip: 'cadde', seed: 4, ilce: '34:Kadıköy' }).s; return s; };
const kar = (s: ReturnType<typeof kur>, ...k: number[]): void => { s.rapor = k.map((x) => ({ kar: x }) as DayReport); };
const T0 = new Date(2026, 11, 22, 10).getTime(), SA = 3600000;
describe('sen yokken kazancı', () => {
  it('ilk açılışta ve saat geri alınınca süre 0', () => { const s = kur(); expect(yoklukDk(s, T0)).toBe(0); gorulduYaz(s, T0); expect(yoklukDk(s, T0 - SA)).toBe(0); expect(yoklukDk(s, T0 + SA)).toBe(60); });
  it('30 dakikadan önce yok, 8 saatte tavan, zarar eden zincirde yok', () => {
    const s = kur(); kar(s, 10000, 10000); expect(yoklukKazanci(s, 29)).toBe(0); expect(yoklukKazanci(s, 480)).toBe(15000); expect(yoklukKazanci(s, 240)).toBe(7500); expect(yoklukKazanci(s, 99999)).toBe(15000);
    kar(s, -5000, 1000); expect(yoklukKazanci(s, 480)).toBe(0); s.rapor = []; expect(yoklukKazanci(s, 480)).toBe(0);
  });
});
describe('günlük hediye', () => {
  it('günde bir kez alınır, gün kaçırınca sıra sıfırlanmaz, 7 günde başa döner', () => {
    const s = kur(), k0 = s.kasa; expect(hediyeAl(s, T0)).toBeTruthy(); expect(s.kasa).toBeGreaterThan(k0); expect(hediyeHazirMi(s, T0 + SA)).toBe(false); expect(hediyeAl(s, T0 + SA)).toBeNull();
    expect(hediyeAl(s, T0 + 24 * SA * 10)).toBeTruthy(); expect(donusOf(s).hediyeSira).toBe(2);
    for (let i = 11; i < 16; i++) expect(hediyeAl(s, T0 + 24 * SA * i)).toBeTruthy(); expect(donusOf(s).hediyeSira).toBe(0); expect(HEDIYELER.length).toBe(7);
  });
  it('saat geri alınarak ikinci kez alınamaz; şubesiz oyuncuda yok', () => { const s = kur(); hediyeAl(s, T0); expect(hediyeHazirMi(s, T0 - 48 * SA)).toBe(false); s.subeler = []; expect(hediyeHazirMi(s, T0 + 48 * SA)).toBe(false); });
  it('tarih anahtarı yerel gün', () => expect(gunAnahtari(T0)).toBe('2026-12-22'));
});
describe('bahşiş', () => {
  it('seri çarpanı en çok 5, günlük sınır var, ertesi gün yenilenir', () => {
    const s = kur(), id = s.subeler[0]!.id, bir = bahsisAl(s, id, 1); expect(bir).toBeGreaterThan(0); expect(bahsisAl(s, id, 99)).toBe(bir * 5);
    for (let i = 2; i < BAHSIS_GUNLUK; i++) bahsisAl(s, id, 1); expect(bahsisVarMi(s)).toBe(false); expect(bahsisAl(s, id, 1)).toBe(0); step(s, 1440); expect(bahsisVarMi(s)).toBe(true);
  });
  it('kayda yazılır ve eski kayıt sorunsuz açılır', () => { const s = kur(); hediyeAl(s, T0); const y = deserialize(serialize(s)); expect(donusOf(y).hediyeSira).toBe(1); delete y.derin!.donus; expect(donusOf(deserialize(serialize(y))).son).toBe(0); });
});
