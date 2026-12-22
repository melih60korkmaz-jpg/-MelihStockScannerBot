/** Yetki devri: şubede hangi işi kim yapar. Oyuncu bir işi yetkili bir çalışana bırakır; o kişi işi her gün gerçekten yapar.
 *  Kapasite yöneticinin becerisine bağlıdır. Müdürü olmayan şubelere bölge müdürü bakar (kişi başı 4 şube). */
import { hooks } from './sim';
import { dayOf } from './calendar';
import { D } from './derin';
import { hireCandidate, maasGeride, maaslariGuncelle, marketWage, postJob, resolveComplaint, staffOf, weekGaps, autoPlan } from './hr';
import { yorumYanit } from './yorum';
import { patLv } from './patron';
import { STAFF_TYPE, type StaffTypeId } from '../data/catalog';
import type { Branch, Employee, GameState } from './types';

export type YetkiId = 'vardiya' | 'sikayet' | 'maas' | 'isealim' | 'fiyat' | 'yorum';
export interface YetkiTanim { id: YetkiId; ad: string; ik: string; ac: string; rol: StaffTypeId[] }
export const YETKILER: YetkiTanim[] = [
  { id: 'vardiya', ad: 'Vardiya planı', ik: '🗓️', ac: 'Boş saat kalınca planı yeniler.', rol: ['vardiya_sor', 'sube_muduru'] },
  { id: 'sikayet', ad: 'Ekip şikâyetleri', ik: '🙋', ac: 'Çalışanı dinler, yorgun olana izin verir.', rol: ['sube_muduru'] },
  { id: 'isealim', ad: 'İşe alım', ik: '🧑‍🍳', ac: 'Ayrılanın yerine ilan açar, uygun adayı alır.', rol: ['sube_muduru'] },
  { id: 'maas', ad: 'Maaşlar', ik: '💵', ac: 'Piyasanın gerisinde kalan maaşı haftada bir günceller.', rol: ['sube_muduru'] },
  { id: 'fiyat', ad: 'Fiyatlar', ik: '🏷️', ac: 'Haftada bir önerilen fiyata yaklaşır (en çok %8).', rol: ['sube_muduru'] },
  { id: 'yorum', ad: 'Yorumlara yanıt', ik: '💬', ac: 'Her gün bir müşteri yorumunu yanıtlar.', rol: ['pazarlama', 'sube_muduru'] },
];
export const YETKI = Object.fromEntries(YETKILER.map((y) => [y.id, y])) as Record<YetkiId, YetkiTanim>;
export const LIMITLER = [{ ad: 'Tutumlu', tavan: 1, esik: 0.88 }, { ad: 'Dengeli', tavan: 1.12, esik: 0.95 }, { ad: 'Cömert', tavan: 1.3, esik: 1 }] as const;
export const BOLGE_SUBE = 4;
export interface SubeYetki { is: Partial<Record<YetkiId, true>>; kadro: Partial<Record<StaffTypeId, number>>; hafta: Partial<Record<YetkiId, number>>; gecen: Partial<Record<YetkiId, number>> }
export interface Yet { sube: Record<number, SubeYetki>; limit: 0 | 1 | 2; toplam: number }
export const YT = (s: GameState): Yet => (D(s).yet ??= { sube: {}, limit: 1, toplam: 0 });
export const subeYetki = (s: GameState, b: Branch): SubeYetki => (YT(s).sube[b.id] ??= { is: {}, kadro: {}, hafta: {}, gecen: {} });

/** Şubenin bağlı olduğu bölge müdürü: kendi müdürü olmayan şubeler sırayla dağıtılır. */
export function bolgeMuduru(s: GameState, b: Branch): Employee | null {
  if (staffOf(b, 'sube_muduru').length) return null; const bm = s.subeler.flatMap((x) => staffOf(x, 'bolge_muduru')), sira = s.subeler.filter((x) => !staffOf(x, 'sube_muduru').length).indexOf(b);
  return bm[Math.floor(sira / BOLGE_SUBE)] ?? null;
}
/** Bu işi şu an kim yapabilir? Kimse yoksa null. */
export function sorumlu(s: GameState, b: Branch, id: YetkiId): Employee | null { for (const r of YETKI[id].rol) { const e = staffOf(b, r)[0]; if (e) return e; } return bolgeMuduru(s, b); }
export const kapasite = (s: GameState, e: Employee): number => Math.min(YETKILER.length, 2 + Math.floor(e.beceri / 40) + patLv(s, 'orgut'));
export const yetkiVar = (s: GameState, b: Branch, id: YetkiId): boolean => (id === 'fiyat' ? !!b.promo?.yetkiFiyat : !!s.derin?.yet?.sube[b.id]?.is[id]);
export const yuk = (s: GameState, b: Branch, e: Employee): number => YETKILER.filter((y) => yetkiVar(s, b, y.id) && sorumlu(s, b, y.id) === e).length;
export const devredilen = (s: GameState): number => s.subeler.reduce((a, b) => a + YETKILER.filter((y) => yetkiVar(s, b, y.id) && sorumlu(s, b, y.id)).length, 0);
export interface YRes { ok: boolean; m: string }
const rolAd = (id: YetkiId): string => YETKI[id].rol.map((r) => STAFF_TYPE[r].ad.toLocaleLowerCase('tr')).join(' ya da ');
export function yetkiDegistir(s: GameState, b: Branch, id: YetkiId): YRes {
  const y = subeYetki(s, b), acik = yetkiVar(s, b, id);
  if (acik) { delete y.is[id]; if (id === 'fiyat') b.promo!.yetkiFiyat = false; return { ok: true, m: `${YETKI[id].ad}: artık sen bakıyorsun.` }; }
  const e = sorumlu(s, b, id); if (!e) return { ok: false, m: `Bu iş için ${rolAd(id)} gerekir.` };
  if (yuk(s, b, e) >= kapasite(s, e)) return { ok: false, m: `${e.ad} en fazla ${kapasite(s, e)} iş taşıyabilir. Becerisi artınca kapasitesi de artar.` };
  y.is[id] = true; if (id === 'fiyat') (b.promo ??= {}).yetkiFiyat = true; if (id === 'isealim') { y.kadro = {}; for (const x of b.staff) y.kadro[x.tip] = (y.kadro[x.tip] ?? 0) + 1; }
  return { ok: true, m: `${YETKI[id].ad} işini ${e.ad} üstlendi.` };
}
/** Şubedeki yöneticinin kapasitesi yettiği kadar işi tek dokunuşla devreder. */
export function hepsiniDevret(s: GameState, b: Branch): YRes { let n = 0; for (const y of YETKILER) if (!yetkiVar(s, b, y.id) && yetkiDegistir(s, b, y.id).ok) n++; return n ? { ok: true, m: `${b.ad}: ${n} iş devredildi.` } : { ok: false, m: 'Devredilecek iş ya da uygun yönetici yok.' }; }
export function limitAyarla(s: GameState, l: number): YRes { YT(s).limit = Math.max(0, Math.min(2, Math.round(l))) as 0 | 1 | 2; return { ok: true, m: `Harcama tutumu: ${LIMITLER[YT(s).limit].ad}.` }; }

function eksikKadro(b: Branch, y: SubeYetki): StaffTypeId | null { for (const [t, n] of Object.entries(y.kadro) as Array<[StaffTypeId, number]>) if (staffOf(b, t).length < n) return t; return null; }
/** Sorumlular günlük işlerini yapar. Oyuncunun elle de yapabildiği işlemleri aynı kurallarla kullanır. */
export function yetkiGunluk(s: GameState): void {
  const t = s.derin?.yet; if (!t) return; const now = dayOf(s), lim = LIMITLER[t.limit];
  for (const k of Object.keys(t.sube)) if (!s.subeler.some((b) => b.id === +k)) delete t.sube[+k];
  for (const b of s.subeler) {
    const y = t.sube[b.id]; if (!y) continue; if (now % 7 === 0) { y.gecen = y.hafta; y.hafta = {}; }
    const yap = (id: YetkiId, f: (e: Employee) => number): void => { if (!yetkiVar(s, b, id)) return; const e = sorumlu(s, b, id); if (!e || e.hasta > 0) return; const n = f(e); if (n > 0) { y.hafta[id] = (y.hafta[id] ?? 0) + n; t.toplam += n; e.beceri = Math.min(100, e.beceri + 0.05 * n); } };
    yap('isealim', () => {
      const tip = eksikKadro(b, y); if (!tip) return 0; const piyasa = marketWage(tip, 3, s.market.fiyat), a = b.adaylar.filter((x) => x.tip === tip && x.maasBeklenti <= marketWage(tip, x.tecrube, s.market.fiyat) * lim.tavan * 1.05).sort((p, q) => q.beceri - p.beceri)[0];
      if (a) { const r = hireCandidate(s, b, a.id, a.maasBeklenti, b.staff.length + 1); if (r.ok) { b.ilanlar = b.ilanlar.filter((i) => i.tip !== tip); s.log.unshift(`${b.ad}: ${a.ad} işe alındı (yetkili kararı).`); return 1; } return 0; }
      if (!b.ilanlar.some((i) => i.tip === tip)) postJob(s, b, tip, Math.round(piyasa * lim.tavan / 500) * 500); return 0;
    });
    yap('vardiya', () => { const g = weekGaps(b, now); if (!g || (now + b.id) % 3) return 0; const eski = b.staff.map((e) => [e.vardiya, e.izin] as const); autoPlan(b); if (weekGaps(b, now) < g) return 1; b.staff.forEach((e, i) => { [e.vardiya, e.izin] = eski[i]!; }); return 0; });
    yap('sikayet', () => { let n = 0; for (const q of [...b.sikayetler]) { if (q.gun >= now) continue; resolveComplaint(s, b, q.id, q.tip === 'yorgun' ? 'izin' : q.tip === 'maas' && t.limit === 2 ? 'zam' : 'dinle'); n++; } return n; });
    yap('maas', () => (now % 7 === 3 && maasGeride(s, b, lim.esik) ? maaslariGuncelle(s, b, lim.esik).sayi : 0));
    yap('yorum', () => { const i = b.yorumlar.findIndex((r) => !r.yanit); return i >= 0 && yorumYanit(b, i).ok ? 1 : 0; });
  }
}
hooks.gunSonu.push(yetkiGunluk);
export const haftalikIs = (y: SubeYetki): number => Object.values(y.hafta).reduce((a, x) => a + (x ?? 0), 0);
