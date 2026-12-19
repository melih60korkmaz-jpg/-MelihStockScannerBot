/** İzometrik kafe sahnesi: sahne tamamen şube verisinden kurulur, kayıtla uyumludur, derinlik sıralaması doğrudur. */
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/actions';
import { serialize, deserialize } from '../src/core/save';
import { masaSayisi, disMasaSayisi, sahneKur, derinlikSirala, type Obj } from '../src/ui/iso/sahne';
import { cizSahne } from '../src/ui/iso/ciz';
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
