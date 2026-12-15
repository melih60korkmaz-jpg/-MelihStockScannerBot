import { describe, it, expect } from 'vitest';
import { sahneSvg, gokyuzu } from '../src/ui/sahne';

const g = { saat: 12, masa: 10, dolu: 5, personel: 2, bekleyen: 0, acik: true, kayip: 0, ikon: '☕', ad: 'Kafe', tohum: 1 };
const say = (s: string, re: RegExp): number => (s.match(re) ?? []).length;

describe('canlı şube sahnesi', () => {
  it('gökyüzü saate göre değişir; gece yıldız ve lamba ışığı var', () => {
    expect(gokyuzu(12).yildiz).toBe(false); expect(gokyuzu(23).yildiz).toBe(true); expect(gokyuzu(2).isik).toBe(1); expect(gokyuzu(12).isik).toBe(0);
    expect(gokyuzu(12).renk).not.toBe(gokyuzu(23).renk);
  });
  it('dolu masa sayısı doluluğa uyar, boş salonda müşteri oturmaz', () => {
    const dolu = sahneSvg(g), bos = sahneSvg({ ...g, dolu: 0 });
    expect(say(dolu, /class="sh-buhar" d="M[\d.]+ [\d.]+ q-3/g)).toBeGreaterThan(0);   // masa üstü fincan buharı
    expect(say(bos, /class="sh-buhar" d="M[\d.]+ [\d.]+ q-3/g)).toBe(0);
  });
  it('bekleyen sipariş kuyruğu en çok 4 kişi', () => {
    expect(say(sahneSvg({ ...g, bekleyen: 0 }), /sh-sira/g)).toBe(0); expect(say(sahneSvg({ ...g, bekleyen: 5 }), /sh-sira/g)).toBe(2); expect(say(sahneSvg({ ...g, bekleyen: 500 }), /sh-sira/g)).toBe(4);
  });
  it('kapalı dükkânda buhar ve yürüyen müşteri yok, KAPALI yazar', () => {
    const k = sahneSvg({ ...g, acik: false }); expect(k).toContain('KAPALI'); expect(k).not.toContain('sh-yuru'); expect(k).toContain('class="sahne kapali"');
  });
  it('NaN/undefined sızmaz', () => { const s = sahneSvg({ ...g, masa: 0, dolu: 99, personel: 0, bekleyen: -3 }); expect(s).not.toMatch(/NaN|undefined/); });
});
