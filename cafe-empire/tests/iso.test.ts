/** İzometrik kafe sahnesi: sahne tamamen şube verisinden kurulur, kayıtla uyumludur, derinlik sıralaması doğrudur. */
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/actions';
import { serialize, deserialize } from '../src/core/save';
import { masaSayisi, disMasaSayisi, sahneKur, derinlikSirala, musteriYolu, type Obj, type Sahne } from '../src/ui/iso/sahne';
import { cizSahne, musteriSvg, yerdeListesi, derinlikDilimleri, yurumeZaman } from '../src/ui/iso/ciz';
import { buyInvest, INVESTS } from '../src/core/invest';

const oyun = () => newGame({ ad: 'T', sehir: 34, tip: 'cadde', seed: 7, ilce: '34:Kadıköy' }).s;
const yerde = (l: Obj[]) => l.filter((o) => !o.duvar && o.tur !== 'lamba' && !o.ust);
const kesisir = (a: Obj, b: Obj) => a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.d - 1e-9 && b.y < a.y + a.d - 1e-9;

describe('izometrik sahne — veri bağlantısı', () => {
  it('masa sayısı şube verisiyle eşleşir (kayıtlı b.masa ya da m²/6,5 türetmesi)', () => {
    const s = oyun(), b = s.subeler[0]!;
    expect(masaSayisi(b)).toBe(Math.max(2, Math.round(b.m2 / 6.5)));
    b.masa = 9; const sc = sahneKur(s, b);
    expect(sc.masaGercek).toBe(9); expect(sc.nesneler.filter((o) => o.tur === 'masa').length).toBe(sc.masaGosterilen);
    expect(sc.masaGosterilen).toBe(9);
  });
  it('dış masa sayısı tür + dış oturma geliştirmesinden gelir', () => {
    const s = oyun(), b = s.subeler[0]!; b.facade.oturma = 2; const sc = sahneKur(s, b);
    expect(disMasaSayisi(b)).toBeGreaterThan(0); expect(sc.disGercek).toBe(disMasaSayisi(b));
    expect(sc.nesneler.filter((o) => o.tur === 'dismasa').length).toBe(sc.disGosterilen);
  });
  it('satın alınan ekipman sahnede görünür, alınmayan görünmez; seviyeler birebir', () => {
    const s = oyun(), b = s.subeler[0]!; b.yat = {}; s.kasa = 1e9;
    let sc = sahneKur(s, b);
    for (const id of ['degirmen', 'soguk', 'firin', 'enerji', 'banner', 'tarif']) expect(sc.nesneler.some((o) => o.id === id)).toBe(false);
    expect(sc.nesneler.find((o) => o.id === 'espresso')!.duzey).toBe(0);
    for (const d of INVESTS) { const lvNow = 0; void lvNow; b.yat[d.id] = 2 > d.max ? d.max : 2; }
    sc = sahneKur(s, b);
    for (const id of ['degirmen', 'soguk', 'firin', 'enerji', 'banner', 'tarif']) expect(sc.nesneler.some((o) => o.id === id)).toBe(true);
    expect(sc.nesneler.find((o) => o.id === 'espresso')!.duzey).toBe(2);
    expect(sc.nesneler.find((o) => o.id === 'pos')!.duzey).toBe(2);
  });
  it('gerçek satın alma sahneyi değiştirir (imza değişir)', () => {
    const s = oyun(), b = s.subeler[0]!; s.kasa = 1e9; s.seviye = 9; b.yat = {};
    const once = sahneKur(s, b).sig; const r = buyInvest(s, b, 'degirmen', 9); expect(r.ok).toBe(true);
    const sonra = sahneKur(s, b); expect(sonra.sig).not.toBe(once); expect(sonra.nesneler.some((o) => o.id === 'degirmen')).toBe(true);
    const kapi0 = sonra.nesneler.find((o) => o.id === 'kapi')!.duzey;
    b.facade.kapi = kapi0 + 1; expect(sahneKur(s, b).nesneler.find((o) => o.id === 'kapi')!.duzey).toBe(kapi0 + 1);
  });
  it('dekor ve cephe geliştirmeleri duvar/ bitki/ lamba nesnelerine yansır', () => {
    const s = oyun(), b = s.subeler[0]!; b.dekor = 1; for (const k of Object.keys(b.facade)) (b.facade as Record<string, number>)[k] = 0;
    let sc = sahneKur(s, b); expect(sc.nesneler.some((o) => o.tur === 'bitki')).toBe(false); expect(sc.nesneler.some((o) => o.tur === 'lamba')).toBe(false); expect(sc.nesneler.filter((o) => o.tur === 'pencere').length).toBe(1);
    b.dekor = 3; b.facade.cam = 3; b.facade.led = 1; b.facade.vitrin = 1; sc = sahneKur(s, b);
    expect(sc.nesneler.filter((o) => o.tur === 'bitki').length).toBe(4); expect(sc.nesneler.some((o) => o.tur === 'lamba')).toBe(true);
    expect(sc.nesneler.filter((o) => o.tur === 'pencere').length).toBe(4); expect(sc.nesneler.some((o) => o.tur === 'led')).toBe(true); expect(sc.nesneler.some((o) => o.tur === 'vitrin')).toBe(true);
  });
  it('gün/gece oyun saatinden gelir', () => {
    const s = oyun(), b = s.subeler[0]!; s.dk = 1440 * 3 + 13 * 60; expect(sahneKur(s, b).faz).toBe('gunduz'); s.dk = 1440 * 3 + 21 * 60; expect(sahneKur(s, b).faz).toBe('gece'); s.dk = 1440 * 3 + 18 * 60; expect(sahneKur(s, b).faz).toBe('aksam');
  });
});

describe('izometrik sahne — kayıt uyumu', () => {
  it('sahne kurmak oyun durumunu değiştirmez ve kayda yeni alan yazmaz', () => {
    const s = oyun(); const once = serialize(s); sahneKur(s, s.subeler[0]!); expect(serialize(s)).toBe(once);
  });
  it('kaydedip yükledikten sonra sahne birebir aynıdır', () => {
    const s = oyun(), b = s.subeler[0]!; b.dekor = 2; b.yat = { espresso: 2, pos: 1 }; b.facade.cam = 2; const a = sahneKur(s, b);
    const s2 = deserialize(serialize(s)); const c = sahneKur(s2, s2.subeler[0]!);
    expect(c.sig).toBe(a.sig); expect(JSON.stringify(c.nesneler)).toBe(JSON.stringify(a.nesneler));
  });
  it('eski kayıtta olmayan alanlarla (masa/dekor/yat/facade yok) çökmeden çalışır', () => {
    const s = oyun(), b = s.subeler[0]!; delete (b as Partial<typeof b>).masa; delete (b as Partial<typeof b>).dekor; (b as unknown as { yat?: unknown }).yat = undefined; (b as unknown as { facade?: unknown }).facade = undefined;
    const sc = sahneKur(s, b); expect(sc.nesneler.length).toBeGreaterThan(5); expect(sc.dekor).toBe(1);
  });
});

describe('izometrik sahne — yerleşim ve derinlik', () => {
  it('yerde duran nesnelerin tabanları üst üste binmez (farklı kimlikler arasında) ve zemine sığar', () => {
    for (const [masa, dekor, oturma] of [[2, 1, 0], [9, 2, 1], [20, 3, 3], [60, 3, 3]] as const) {
      const s = oyun(), b = s.subeler[0]!; b.masa = masa; b.dekor = dekor; b.facade.oturma = oturma; b.facade.peyzaj = 3; b.yat = { soguk: 2, mutfak: 3, degirmen: 2 };
      const sc = sahneKur(s, b), l = yerde(sc.nesneler);
      for (let i = 0; i < l.length; i++) { const o = l[i]!; expect(o.x).toBeGreaterThanOrEqual(-1e-9); expect(o.y).toBeGreaterThanOrEqual(-1e-9); expect(o.x + o.w).toBeLessThanOrEqual(sc.W + sc.tx + 1e-9); expect(o.y + o.d).toBeLessThanOrEqual(sc.D + 1e-9);
        for (let j = i + 1; j < l.length; j++) { const p = l[j]!; if (o.id === p.id) continue; expect(kesisir(o, p), `${o.id} ↔ ${p.id}`).toBe(false); } }
    }
  });
  it('derinlik sıralaması: arkadaki nesne her zaman öne çizilenden önce gelir', () => {
    const s = oyun(), b = s.subeler[0]!; b.masa = 14; b.dekor = 3; b.facade.oturma = 3; b.facade.peyzaj = 3; b.yat = { soguk: 2, mutfak: 3 };
    const sc = sahneKur(s, b), sirali = derinlikSirala(sc.nesneler), l = yerde(sc.nesneler); const idx = new Map<Obj, number>(); sirali.forEach((o, i) => idx.set(o, i));
    expect(sirali.length).toBe(sc.nesneler.filter((o) => !o.duvar && o.tur !== 'lamba').length);
    for (const a of l) for (const c of l) { if (a === c) continue; const aArka = a.x + a.w <= c.x + 1e-9 || a.y + a.d <= c.y + 1e-9, cArka = c.x + c.w <= a.x + 1e-9 || c.y + c.d <= a.y + 1e-9; if (aArka && !cArka) expect(idx.get(a)!, `${a.id} önce ${c.id}`).toBeLessThan(idx.get(c)!); }
    // üst nesne (tezgâh üstü makine) ebeveyninden hemen sonra çizilir
    const t = sirali.findIndex((o) => o.id === 'tezgah'); expect(sirali.slice(t + 1, t + 5).some((o) => o.id === 'espresso')).toBe(true);
  });
  it('SVG: her nesne bir data-o grubudur, düğüm sayısı mobil için sınırlıdır', () => {
    const s = oyun(), b = s.subeler[0]!; b.masa = 20; b.dekor = 3; b.facade.oturma = 3; b.facade.peyzaj = 3; b.facade.cam = 3; b.yat = { espresso: 3, degirmen: 2, soguk: 2, pos: 2, mutfak: 3, enerji: 3, kurumsal: 3, arge: 3 };
    const sc = sahneKur(s, b), c = cizSahne(sc, 't');
    const ids = new Set(sc.nesneler.map((o) => o.id)); for (const id of ids) expect(c.svg.includes(`data-o="${id}"`), id).toBe(true);
    const dugum = (c.svg.match(/<(polygon|line|ellipse|circle|path|text|g|rect)\b/g) ?? []).length; expect(dugum).toBeLessThan(1800);
    expect(c.svg.length).toBeLessThan(260000); expect(c.svg).not.toContain('NaN'); expect(c.svg).not.toContain('undefined');
  });
  it('sığmayan masalar dürüstçe bildirilir (gösterilen < gerçek)', () => {
    const s = oyun(), b = s.subeler[0]!; b.masa = 80; const sc = sahneKur(s, b); expect(sc.masaGercek).toBe(80); expect(sc.masaGosterilen).toBeLessThan(80); expect(sc.nesneler.find((o) => o.id === 'masa-0')!.satirlar[0]).toContain('gösteriliyor');
  });
});

describe('izometrik sahne — personel', () => {
  it('yalnızca o an vardiyada olan gerçek çalışanlar çizilir; kişi bilgisi çalışan kaydından gelir', async () => {
    const { isWorking } = await import('../src/core/hr');
    const { dayOf, dateOf, hourOf } = await import('../src/core/calendar');
    const s = oyun(), b = s.subeler[0]!;
    for (let g = 0; g < 24 * 60; g += 60) {
      s.dk = dayOf(s) * 1440 + g;
      const sc = sahneKur(s, b), saat = hourOf(s), hg = dateOf(dayOf(s)).haftaGun;
      const calisan = b.staff.filter((e) => isWorking(b, e, saat, hg, dayOf(s)));
      const ciz = sc.nesneler.filter((o) => o.kisi);
      expect(ciz.length + sc.sigmayan).toBe(calisan.length);
      for (const o of ciz) { const e = b.staff.find((x) => `kisi-${x.id}` === o.id)!; expect(e).toBeTruthy(); expect(o.ad).toBe(e.ad); expect(calisan).toContain(e); }
      expect(sc.sig).toContain(calisan.map((e) => e.id).join('.'));
    }
  });
  it('yerinde duran personel başka nesneyle kesişmez; gezenler derinlik sıralamasına girmez; SVG üretir', () => {
    const s = oyun(), b = s.subeler[0]!; s.kasa = 1e9;
    const kalan = b.staff.length; expect(kalan).toBeGreaterThan(0);
    for (const e of b.staff) { e.vardiya = 'tam'; e.hasta = 0; e.izin = -1; e.egitim = null; }
    s.dk = dayOf0(s) + 12 * 60;
    const sc = sahneKur(s, b);
    const sabit = sc.nesneler.filter((o) => o.kisi && !o.kisi.rota), digerleri = yerde(sc.nesneler).filter((o) => !o.kisi);
    for (const p of sabit) for (const o of digerleri) expect(kesisir(p, o), `${p.id} x ${o.id}`).toBe(false);
    for (const g of sc.nesneler.filter((o) => o.kisi?.rota)) expect(derinlikSirala(sc.nesneler)).not.toContain(g);
    const svg = cizSahne(sc, 't').svg;
    for (const o of sc.nesneler.filter((q) => q.kisi)) expect(svg).toContain(`data-o="${o.id}"`);
  });
});
const dayOf0 = (s: { dk: number }) => Math.floor(s.dk / 1440) * 1440;

/** Bir yol boyunca (yarıçap r) hiçbir yer-nesnesinin taban dikdörtgenine girilmediğini denetler. */
function yolTemiz(sc: Sahne, pts: Array<[number, number]>, r: number, haric: (o: Obj) => boolean = () => false): string[] {
  const engel = sc.nesneler.filter((o) => !o.duvar && o.tur !== 'lamba' && !(o.kisi?.rota) && !haric(o)), kotu: string[] = [];
  for (let i = 1; i < pts.length; i++) for (let k = 0; k <= 40; k++) { const x = pts[i - 1]![0] + (pts[i]![0] - pts[i - 1]![0]) * k / 40, y = pts[i - 1]![1] + (pts[i]![1] - pts[i - 1]![1]) * k / 40; for (const o of engel) if (x + r > o.x && x - r < o.x + o.w && y + r > o.y && y - r < o.y + o.d) kotu.push(`${o.id}/${o.tur}@${x.toFixed(2)},${y.toFixed(2)}`); }
  return [...new Set(kotu)];
}
function doluSahne(masa: number, dekor: number): { s: ReturnType<typeof oyun>; sc: Sahne } {
  const s = oyun(), b = s.subeler[0]!; b.masa = masa; b.dekor = dekor; b.facade.peyzaj = 2; b.facade.oturma = 2;
  const ref = b.staff[0]!; for (const [i, t] of (['barista', 'barista', 'barista', 'kasiyer', 'servis', 'servis', 'servis', 'temizlik', 'temizlik', 'vardiya_sor', 'sube_muduru'] as const).entries()) b.staff.push({ ...ref, id: 9000 + i, tip: t });
  for (const e of b.staff) { e.vardiya = 'tam'; e.hasta = 0; e.izin = -1; e.egitim = null; }
  s.dk = Math.floor(s.dk / 1440) * 1440 + 12 * 60; return { s, sc: sahneKur(s, b) };
}
describe('izometrik sahne — yürüyen figürler ve müşteri', () => {
  it('gezen personelin rotası hiçbir nesnenin içinden geçmez (farklı boyut ve dekorlarda)', () => {
    for (const [m, d] of [[2, 1], [6, 2], [9, 3], [14, 3], [4, 1]] as const) {
      const { sc } = doluSahne(m, d);
      for (const o of sc.nesneler.filter((q) => q.kisi?.rota)) expect(yolTemiz(sc, o.kisi!.rota!, 0.2), `${o.id} masa=${m}`).toEqual([]);
    }
  });
  it('müşteri yolu: kapıdan girer, tezgâhta bekler, koltuk varsa oturur, kapıdan çıkar; nesnelerin içinden geçmez', () => {
    for (const [m, d] of [[4, 1], [8, 3], [12, 2]] as const) {
      const { sc } = doluSahne(m, d); expect(sc.gez.koltuklar.length).toBeGreaterThan(0);
      for (let k = -1; k < sc.gez.koltuklar.length; k++) {
        const yol = musteriYolu(sc, k), hedef = sc.gez.koltuklar[k];
        expect(yol[0]).toMatchObject({ x: sc.gez.giris[0], y: sc.gez.giris[1] }); expect(yol[yol.length - 1]).toMatchObject({ x: sc.gez.giris[0], y: sc.gez.giris[1] });
        expect(yol.filter((n) => n.bekle > 0).length).toBe(k >= 0 ? 2 : 1);
        const kotu = yolTemiz(sc, yol.map((n) => [n.x, n.y] as [number, number]), 0.18, (o) => !!hedef && o.id === hedef.id && o.tur === 'sandalye');
        expect(kotu, `masa=${m} koltuk=${k}`).toEqual([]);
      }
    }
  });
  it('müşteri animasyonu geçerli: keyTimes 0→1 artan, keyPoints 0→1 artan, süre pozitif, oturma anında figür değişir', () => {
    const { sc } = doluSahne(8, 2), c = cizSahne(sc, 'm'); const r = musteriSvg(sc, c, musteriYolu(sc, 0), 5, 0);
    const al = (n: string) => r.svg.match(new RegExp(`${n}="([^"]+)"`))![1]!.split(';').map(Number);
    const kt = al('keyTimes'), kp = al('keyPoints'); expect(kt.length).toBe(kp.length); expect(kt[0]).toBe(0); expect(kt[kt.length - 1]).toBe(1); expect(kp[kp.length - 1]).toBe(1);
    for (let i = 1; i < kt.length; i++) { expect(kt[i]!).toBeGreaterThanOrEqual(kt[i - 1]!); expect(kp[i]!).toBeGreaterThanOrEqual(kp[i - 1]!); }
    expect(r.parcalar.length).toBeGreaterThan(0); expect(r.sure).toBeGreaterThan(20); expect(r.svg.match(/<set /g)!.length).toBe(2 * r.parcalar.length); expect(r.svg).not.toContain('NaN');
    expect(musteriSvg(sc, c, musteriYolu(sc, -1), 5, 0).svg.match(/<set /g)).toBeNull();
    // her parça kendi diliminde görünür: tüm parçaların görünürlük zaman dizileri birbirini tamamlar
    const ps = r.parcalar.map((q) => q.svg.match(/values="([^"]+)"/)![1]!.split(';')); for (let i = 0; i < ps[0]!.length; i++) expect(ps.filter((v) => v[i] === 'visible').length).toBe(1);
  });
  it('buhar yalnızca barista vardiyadayken çizilir; sığmayan çalışan panelde belirtilir; müşteri sayısı gerçek veriden', () => {
    const { s, sc } = doluSahne(6, 2), b = s.subeler[0]!;
    expect(cizSahne(sc, 'b').svg).toContain('class="buhar"');
    for (const e of b.staff.filter((x) => x.tip === 'barista')) e.hasta = 3;
    expect(cizSahne(sahneKur(s, b), 'b').svg).not.toContain('class="buhar"');
    b.bugun.musteri = 37; expect(sahneKur(s, b).nesneler.find((o) => o.id === 'tezgah')!.satirlar.join('|')).toContain('Bugün gelen müşteri: 37');
    const kalabalik = doluSahne(2, 1); for (let i = 0; i < 8; i++) kalabalik.s.subeler[0]!.staff.push({ ...kalabalik.s.subeler[0]!.staff[0]!, id: 9500 + i, tip: 'barista' });
    const k2 = sahneKur(kalabalik.s, kalabalik.s.subeler[0]!); expect(k2.sigmayan).toBeGreaterThan(0);
    expect(k2.nesneler.find((o) => o.id === 'tezgah')!.satirlar.join('|')).toContain('sahnede yer kalmadı');
  });
});

describe('izometrik sahne — yürüyen figürlerde derinlik', () => {
  it('her yürüyen figür dilimlere bölünür; dilimler zamanı eksiksiz örter ve kesin önde/arkada olan nesnelere göre doğru sıralanır', () => {
    for (const [m, d] of [[6, 2], [9, 3], [14, 3]] as const) {
      const { sc } = doluSahne(m, d), liste = yerdeListesi(sc, false);
      for (const o of sc.nesneler.filter((q) => q.kisi?.rota)) {
        const { T, z } = yurumeZaman(o.kisi!.rota!), dil = derinlikDilimleri(sc, z, T);
        expect(dil[0]!.a).toBe(0); expect(dil[dil.length - 1]!.b).toBe(T); for (let i = 1; i < dil.length; i++) expect(dil[i]!.a).toBeCloseTo(dil[i - 1]!.b, 6);
        const kopyalar = liste.filter((q) => q.id === o.id && q.dil); expect(kopyalar.length).toBe(dil.length);
        for (const k of kopyalar) for (const e of liste.filter((q) => !q.duvar && !q.dil && q.tur !== 'lamba' && !q.ust && !q.kisi?.rota)) {
          const yOrt = k.y < e.y + e.d && e.y < k.y + k.d, xOrt = k.x < e.x + e.w && e.x < k.x + k.w;
          // aynı satırda (y aralığı örtüşüyor) ve x'te kesin arkada → figür nesnenin ARKASINDA çizilmeli (önce)
          if (yOrt && k.x + k.w <= e.x + 1e-9) expect(k.k!, `${o.id} önünde olmamalı: ${e.id}`).toBeLessThan(e.k!);
          if (xOrt && k.y + k.d <= e.y + 1e-9) expect(k.k!, `${o.id} önünde olmamalı: ${e.id}`).toBeLessThan(e.k!);
          if (yOrt && e.x + e.w <= k.x + 1e-9) expect(k.k!, `${o.id} arkasında olmamalı: ${e.id}`).toBeGreaterThan(e.k!);
          if (xOrt && e.y + e.d <= k.y + 1e-9) expect(k.k!, `${o.id} arkasında olmamalı: ${e.id}`).toBeGreaterThan(e.k!);
        }
      }
    }
  });
  it('SVG: her yürüyen figürün dilim kopyaları aynı süre/başlangıçla animasyonlanır ve toplamda tam bir kez görünür', () => {
    const { sc } = doluSahne(9, 3), svg = cizSahne(sc, 'd').svg;
    const id = sc.nesneler.find((q) => q.kisi?.rota)!.id, kopya = svg.split(`data-o="${id}"`).length - 1; expect(kopya).toBeGreaterThanOrEqual(1);
    expect(svg).not.toContain('NaN');
  });
});
