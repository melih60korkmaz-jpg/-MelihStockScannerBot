/** Kariyer yolculuğu: ilk dükkândan imparatorluğa 12 bölüm. Her bölüm 4 hedef, nakit ödül ve 1 patron puanı verir.
 *  Sonunda "yeni kuşak" açılır: yetenekler taşınır, hedefler büyür. */
import { newGame } from './actions';
import { dayOf } from './calendar';
import { D, yaz } from './derin';
import { P } from './patron';
import { hooks, levelOf } from './sim';
import { staffOf } from './hr';
import { devredilen } from './yetki';
import type { GameState } from './types';

export interface Amac { ad: string; v: (s: GameState) => number; h: number; git: string; olcek?: boolean; para?: boolean }
export interface Bolum { ad: string; ik: string; ac: string; odul: number; amac: Amac[] }
const sube = (h: number): Amac => ({ ad: `${h} şubeye ulaş`, v: (s) => s.subeler.length, h, git: 'harita', olcek: true });
const mus = (h: number): Amac => ({ ad: `Toplam ${h.toLocaleString('tr-TR')} müşteri ağırla`, v: (s) => s.stat.musteri, h, git: 'musteri', olcek: true });
const marka = (h: number): Amac => ({ ad: `Marka itibarını ${h} yap`, v: (s) => Math.floor(s.marka_puani), h, git: 'prestij' });
const mud = (h: number): Amac => ({ ad: h === 1 ? 'Bir şube müdürü ata' : `${h} şubede müdür olsun`, v: (s) => s.subeler.filter((b) => staffOf(b, 'sube_muduru').length).length, h, git: 'personel' });
const dev = (h: number): Amac => ({ ad: `${h} işi ekibine devret`, v: devredilen, h, git: 'yetki' });
const il = (h: number): Amac => ({ ad: `${h} ilde pazar aç`, v: (s) => Object.keys(s.bolge.il).length, h, git: 'harita' });
const gunKar = (h: number): Amac => ({ ad: `Haftalık ortalama kârı günde ${(h / 1000).toLocaleString('tr-TR')} B ₺ yap`, v: (s) => { const r = s.rapor.slice(-7); return r.length < 7 ? 0 : r.reduce((a, x) => a + x.kar, 0) / 7; }, h, git: 'finans', para: true, olcek: true });
const bayi = (h: number): Amac => ({ ad: `${h} franchise bayisi ver`, v: (s) => s.franchise.length, h, git: 'franchise' });
const memn = (h: number): Amac => ({ ad: `Ortalama memnuniyeti ${h} yap`, v: (s) => (s.subeler.length ? s.subeler.reduce((a, b) => a + b.memnuniyet, 0) / s.subeler.length : 0), h, git: 'musteri' });
export const BOLUMLER: Bolum[] = [
  { ad: 'Kepenkler açılıyor', ik: '🗝️', ac: 'İlk dükkânını kur, ilk kahveyi sat.', odul: 15000, amac: [sube(1), { ad: 'Ekibi 4 kişi yap', v: (s) => Math.max(0, ...s.subeler.map((b) => b.staff.length)), h: 4, git: 'personel' }, mus(100), { ad: '2 günü kârla kapat', v: (s) => s.stat.karGun, h: 2, git: 'finans' }] },
  { ad: 'Mahallenin kahvecisi', ik: '☕', ac: 'Semtte seni tanısınlar.', odul: 25000, amac: [mus(800), { ad: 'İlk tarifini yaz', v: (s) => s.derin?.tarif.length ?? 0, h: 1, git: 'tarif' }, { ad: 'Üst üste 3 gün kâr et', v: (s) => (s.derin?.bol?.enSeri ?? 0), h: 3, git: 'finans' }, { ad: 'Sosyal medyada paylaşım yap', v: (s) => Object.keys(s.sosyal.son ?? {}).length, h: 1, git: 'sosyal' }] },
  { ad: 'Adını duyur', ik: '📣', ac: 'Markan mahalleden taşıyor.', odul: 40000, amac: [{ ad: 'Kafe seviyesi 2 ol', v: levelOf, h: 2, git: 'prestij' }, mus(2500), { ad: '400 takipçiye ulaş', v: (s) => Math.floor(s.sosyal.takipci), h: 400, git: 'sosyal' }, { ad: 'Bir ekipmanı 2. düzeye çıkar', v: (s) => Math.max(0, ...s.subeler.flatMap((b) => Object.values(b.yat ?? {}))), h: 2, git: 'gelisim' }] },
  { ad: 'İkinci kapı', ik: '🏪', ac: 'Aynı anda iki yerde olamazsın: ekibine güven.', odul: 60000, amac: [sube(2), mud(1), dev(2), mus(6000)] },
  { ad: 'Patron olmak', ik: '🗂️', ac: 'Dükkânı değil, dükkânları yönet.', odul: 100000, amac: [sube(3), dev(6), marka(18), { ad: 'İmza içeceğini belirle', v: (s) => (s.derin?.imza != null ? 1 : 0), h: 1, git: 'tarif' }] },
  { ad: 'Şehrin markası', ik: '🌆', ac: 'Şehirde artık herkes biliyor.', odul: 150000, amac: [sube(5), marka(26), mus(30000), gunKar(40000)] },
  { ad: 'Arka mutfak', ik: '🏭', ac: 'Büyük zincir, merkezden yönetilir.', odul: 250000, amac: [sube(7), { ad: 'Merkezi depoyu kur', v: (s) => s.merkez.depo, h: 1, git: 'merkez' }, mud(4), memn(60)] },
  { ad: 'Şehir dışı', ik: '🛣️', ac: 'Yeni il, yeni müşteri, yeni kurallar.', odul: 400000, amac: [sube(9), il(2), dev(20), mus(100000)] },
  { ad: 'Bayilik', ik: '🤝', ac: 'Adını başkaları da taşısın.', odul: 600000, amac: [bayi(2), marka(50), gunKar(150000), { ad: 'Kendi kavurmahaneni kur', v: (s) => s.derin?.kav?.seviye ?? 0, h: 1, git: 'kavurmahane' }] },
  { ad: 'Ustalar ligi', ik: '🏆', ac: 'Kahvenle de konuşulan bir marka ol.', odul: 900000, amac: [{ ad: 'Fuarda altın madalya kazan', v: (s) => s.derin?.fuar.kupa ?? 0, h: 1, git: 'fuar' }, sube(13), il(4), marka(60)] },
  { ad: 'Ulusal zincir', ik: '🇹🇷', ac: 'Doğudan batıya aynı tabela.', odul: 1500000, amac: [sube(17), il(6), mus(500000), gunKar(300000)] },
  { ad: 'İmparatorluk', ik: '👑', ac: 'Son durak: bütün imparatorluk hedefleri.', odul: 3000000, amac: [sube(20), il(8), marka(85), { ad: 'Kahve İmparatoru ol', v: (s) => (s.derin?.zafer ? 1 : 0), h: 1, git: 'kariyer' }] },
];
export interface BolKayit { n: number; gun: number[]; enSeri: number }
export const BL = (s: GameState): BolKayit => (D(s).bol ??= { n: 0, gun: [], enSeri: 0 });
/** Sonraki kuşaklarda büyüyen hedefler (kuşak başına +%25). */
export const amacHedef = (s: GameState, a: Amac): number => (a.olcek && a.h > 1 ? Math.round(a.h * (1 + 0.25 * ((s.derin?.pat?.kusak ?? 1) - 1))) : a.h);
/** Hedefin yazısı; büyüyen hedefte sayı da güncellenir. */
export const amacAd = (s: GameState, a: Amac): string => { const h = amacHedef(s, a); return h === a.h ? a.ad : a.para ? a.ad.replace((a.h / 1000).toLocaleString('tr-TR'), (h / 1000).toLocaleString('tr-TR')) : a.ad.replace(a.h.toLocaleString('tr-TR'), h.toLocaleString('tr-TR')); };
export const amacOran = (s: GameState, a: Amac): number => Math.max(0, Math.min(1, a.v(s) / amacHedef(s, a)));
export const bolumSimdi = (s: GameState): Bolum | null => BOLUMLER[BL(s).n] ?? null;
export const bolumOran = (s: GameState, b: Bolum): number => b.amac.reduce((t, a) => t + amacOran(s, a), 0) / b.amac.length;
/** Biten bölümleri ödüllendirir; bitenleri döndürür (arayüz kutlaması için). */
export function bolumKontrol(s: GameState): Array<{ b: Bolum; para: number }> {
  const k = BL(s), out: Array<{ b: Bolum; para: number }> = []; k.enSeri = Math.max(k.enSeri, s.stat.seri ?? 0);
  while (k.n < BOLUMLER.length && BOLUMLER[k.n]!.amac.every((a) => a.v(s) >= amacHedef(s, a))) {
    const b = BOLUMLER[k.n]!, para = Math.round(b.odul * s.market.fiyat / 500) * 500; s.kasa += para; P(s).puan++; k.gun.push(dayOf(s)); k.n++; out.push({ b, para }); const m = `${k.n}. bölüm bitti: ${b.ad}`; s.log.unshift(`${b.ik} ${m} (+${para} ₺, +1 patron puanı)`); yaz(s, undefined, m);
  } return out;
}
hooks.gunSonu.push((s) => { const k = BL(s); k.enSeri = Math.max(k.enSeri, s.stat.seri ?? 0); });

/* ---------- Yeni kuşak ---------- */
export const kusakAcik = (s: GameState): boolean => (s.derin?.zafer ?? 0) > 0;
export const KUSAK_PUAN = 3;
/** Şirketi devredip yeniden başlar: yetenekler ve puanlar taşınır, +3 puan ve ek sermaye verilir. */
export function yeniKusak(s: GameState, seed: number): GameState | null {
  if (!kusakAcik(s)) return null; const e = P(s), y = newGame({ ad: s.marka.ad, renk: s.marka.renk, renk2: s.marka.renk2, logo: s.marka.logo, seed, sehir: 34, tip: 'cadde', bos: true, zorluk: D(s).zorluk }).s;
  D(y).pat = { puan: e.puan + KUSAK_PUAN, al: { ...e.al }, kusak: e.kusak + 1 }; y.kasa += 300000 * e.kusak; y.ayar = { ...s.ayar }; const d = D(s).donus; if (d) D(y).donus = { ...d }; return y;
}
