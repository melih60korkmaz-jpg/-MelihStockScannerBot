/** 1.1 ilerleyiş: yetki devri, bölümler, patron yetenekleri, yeni kuşak, yatırımcı dengesi, açılma sırası, eski kayıt. */
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/actions';
import { makeEmployee, staffOf } from '../src/core/hr';
import { step, dayOf } from '../src/core/sim';
import { deserialize, serialize } from '../src/core/save';
import { D } from '../src/core/derin';
import { BL, amacAd, amacHedef, bolumKontrol, BOLUMLER, kusakAcik, yeniKusak } from '../src/core/bolum';
import { P, patronAl } from '../src/core/patron';
import { bolgeMuduru, hepsiniDevret, kapasite, sorumlu, subeYetki, yetkiDegistir, yetkiGunluk, YETKILER, yetkiVar, yuk } from '../src/core/yetki';
import { sirketDegeri, teklifDegeri } from '../src/core/yatirim';
import { tabAcik } from '../src/core/kademe';
import { yoklukTavan } from '../src/core/donus';
import { NAV, GRUPLAR } from '../src/ui/panels';
import { oyna } from './bot';
import type { StaffTypeId } from '../src/data/catalog';
import type { GameState } from '../src/core/types';

const yeni = (seed = 3): GameState => newGame({ ad: 'Test', sehir: 34, tip: 'cadde', seed, ilce: '34:Kadıköy' }).s;
const ekle = (s: GameState, tip: StaffTypeId, beceri = 50, i = 0) => { const b = s.subeler[i]!, e = makeEmployee(s, tip as never); e.beceri = beceri; e.hasta = 0; b.staff.push(e); return e; };

describe('yetki devri', () => {
  it('yönetici yoksa devredilemez; vardiya sorumlusu yalnızca vardiyaya bakar', () => {
    const s = yeni(), b = s.subeler[0]!; b.staff = b.staff.filter((e) => !['sube_muduru', 'vardiya_sor', 'pazarlama', 'bolge_muduru'].includes(e.tip)); expect(yetkiDegistir(s, b, 'maas').ok).toBe(false);
    ekle(s, 'vardiya_sor'); expect(yetkiDegistir(s, b, 'vardiya').ok).toBe(true); expect(yetkiDegistir(s, b, 'maas').ok).toBe(false);
  });
  it('kapasite aşılmaz; Örgütçü kapasiteyi artırır; geri alınabilir', () => {
    const s = yeni(), b = s.subeler[0]!; b.staff = b.staff.filter((e) => e.tip === 'barista'); const m = ekle(s, 'sube_muduru', 45); expect(kapasite(s, m)).toBe(3); hepsiniDevret(s, b); expect(yuk(s, b, m)).toBe(3);
    P(s).puan = 1; patronAl(s, 'orgut'); hepsiniDevret(s, b); expect(yuk(s, b, m)).toBe(4);
    const id = YETKILER.find((y) => yetkiVar(s, b, y.id))!.id; yetkiDegistir(s, b, id); expect(yetkiVar(s, b, id)).toBe(false);
  });
  it('işler gerçekten yapılır: maaş, yorum, şikâyet ve işe alım', () => {
    const s = yeni(), b = s.subeler[0]!; const m = ekle(s, 'sube_muduru', 100); oyna(s, 10); m.hasta = 0; hepsiniDevret(s, b);
    for (const id of ['maas', 'yorum', 'sikayet', 'isealim'] as const) if (!yetkiVar(s, b, id)) { P(s).puan = 2; patronAl(s, 'orgut'); patronAl(s, 'orgut'); yetkiDegistir(s, b, id); }
    const w = b.staff.find((e) => e.tip === 'barista')!; w.maas = 1000; b.sikayetler = [{ id: 9001, emp: w.id, tip: 'yorgun', gun: dayOf(s) - 2 } as never]; s.dk = (Math.floor(dayOf(s) / 7) * 7 + 10) * 1440 + 500;
    b.yorumlar.unshift({ kim: 'A', yildiz: 1, metin: 'x', gun: dayOf(s) } as never); yetkiGunluk(s);
    expect(w.maas).toBeGreaterThan(10000); expect(b.sikayetler.length).toBe(0); expect(b.yorumlar[0]!.yanit).toBe(true);
    const n = staffOf(b, 'barista').length; b.staff.splice(b.staff.indexOf(w), 1); s.kasa = 5e6; for (let i = 0; i < 25 && staffOf(b, 'barista').length < n; i++) { s.bekleyen.length = 0; step(s, 1440); m.hasta = 0; if (!b.staff.includes(m)) b.staff.push(m); }
    expect(staffOf(b, 'barista').length).toBeGreaterThanOrEqual(n);
  });
  it('müdürü olmayan şubelere bölge müdürü bakar; kişi başı 4 şube', () => {
    const s = yeni(), b = s.subeler[0]!; b.staff = b.staff.filter((e) => e.tip === 'barista'); for (let i = 0; i < 5; i++) s.subeler.push({ ...JSON.parse(JSON.stringify(b)), id: 100 + i }); const bm = ekle(s, 'bolge_muduru', 60);
    expect(s.subeler.filter((x) => bolgeMuduru(s, x) === bm).length).toBe(4); expect(sorumlu(s, s.subeler[1]!, 'maas')).toBe(bm);
  });
  it('kapanan şubenin yetki kaydı temizlenir', () => { const s = yeni(); subeYetki(s, s.subeler[0]!); D(s).yet!.sube[999] = { is: {}, kadro: {}, hafta: {}, gecen: {} }; yetkiGunluk(s); expect(D(s).yet!.sube[999]).toBeUndefined(); });
});
describe('bölümler ve patron', () => {
  it('12 bölüm, her birinde 4 hedef; bütün "Git" sayfaları var', () => { expect(BOLUMLER.length).toBe(12); const sayfa = new Set(NAV.map((n) => n[0])); for (const b of BOLUMLER) { expect(b.amac.length).toBe(4); for (const a of b.amac) { expect(sayfa.has(a.git), a.git).toBe(true); expect(GRUPLAR.some((g) => g.tabs.includes(a.git)), a.git).toBe(true); } } });
  it('bölüm bitince bir kez ödül ve 1 puan verilir', () => { const s = yeni(); s.stat.musteri = 100; s.stat.karGun = 2; while (s.subeler[0]!.staff.length < 4) ekle(s, 'barista'); const k = s.kasa; expect(bolumKontrol(s).length).toBe(1); expect(s.kasa).toBeGreaterThan(k); expect(P(s).puan).toBe(1); const k2 = s.kasa; expect(bolumKontrol(s).length).toBe(0); expect(s.kasa).toBe(k2); });
  it('puansız yetenek alınmaz; üst düzey aşılmaz; çevrimdışı süre uzar', () => { const s = yeni(); expect(patronAl(s, 'guven').ok).toBe(false); P(s).puan = 9; const t = yoklukTavan(s); for (let i = 0; i < 5; i++) patronAl(s, 'guven'); expect(P(s).al.guven).toBe(3); expect(P(s).puan).toBe(6); expect(yoklukTavan(s)).toBe(t + 360); });
  it('yeni kuşak yalnızca zaferden sonra; yetenek ve puan taşınır, hedefler büyür', () => {
    const s = yeni(); P(s).puan = 2; P(s).al.usta = 2; expect(yeniKusak(s, 5)).toBeNull(); D(s).zafer = 900; expect(kusakAcik(s)).toBe(true); const y = yeniKusak(s, 5)!;
    expect(y.subeler.length).toBe(0); expect(P(y)).toEqual({ puan: 5, al: { usta: 2 }, kusak: 2 }); expect(BL(y).n).toBe(0); const a = BOLUMLER[5]!.amac[0]!; expect(amacHedef(y, a)).toBe(6); expect(amacAd(y, a)).toContain('6 şube'); expect(deserialize(serialize(y)).kasa).toBe(y.kasa);
  });
});
describe('denge ve eski kayıt', () => {
  it('yatırımcı değeri şirket değerini aşmaz ve gerçek kâra bağlıdır', () => { const s = yeni(); oyna(s, 60); const v = sirketDegeri(s); expect(teklifDegeri(s)).toBeLessThanOrEqual(v.deger); expect(teklifDegeri(s)).toBeLessThanOrEqual(Math.max(0, v.kar) / 365 * 200 + s.subeler.length * 400000 * s.market.fiyat + 1); });
  it('yeni alanları olmayan eski kayıt açılır ve oynanır; önceden açılmış sayfa kapanmaz', () => { const s = yeni(); oyna(s, 20); const d = D(s); delete d.pat; delete d.yet; delete d.bol; d.acilan = { ...(d.acilan ?? {}), mulk: 5 }; const j = deserialize(serialize(s)); expect(tabAcik(j, 'mulk')).toBe(true); oyna(j, 15); expect(Number.isFinite(j.kasa)).toBe(true); bolumKontrol(j); expect(BL(j).n).toBeGreaterThanOrEqual(0); });
});
