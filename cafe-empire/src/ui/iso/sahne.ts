/**
 * İzometrik kafe sahnesi — VERİ KATMANI (saf fonksiyon, DOM yok).
 * Bir şubenin gerçek verisinden (m², masa, dekor, ekipman yatırımları, cephe geliştirmeleri, konsept, oyun saati)
 * sahne nesnelerini üretir. Kayıt dosyasına hiçbir şey yazmaz: sahne her açılışta kayıtlı veriden yeniden kurulur,
 * bu yüzden eski kayıtlarla uyumludur ve uygulama kapanıp açılınca aynı görünür.
 */
import { SHOP, STAFF_TYPE, UPGRADE, type UpgradeId } from '../../data/catalog';
import { isWorking, shiftWindow } from '../../core/hr';
import { INVEST, investCost } from '../../core/invest';
import { DEKOR } from '../../core/kur';
import { hourOf, dayOf, dateOf } from '../../core/calendar';
import type { Branch, GameState } from '../../core/types';

export type Tur = 'tezgah' | 'espresso' | 'degirmen' | 'soguk' | 'pos' | 'firin' | 'vitrin' | 'masa' | 'sandalye' | 'dismasa' | 'bitki' | 'pencere' | 'kapi' | 'raf' | 'tabela' | 'led' | 'tente' | 'enerji' | 'banner' | 'tarif' | 'tablo' | 'lamba' | 'personel' | 'zemin';
export type Faz = 'gunduz' | 'aksam' | 'gece';

/** Yerde duran nesne: zemin ızgarasında dikdörtgen taban (x,y,w,d) ve yükseklik h (kare birimi). */
export interface Obj {
  id: string; tur: Tur; x: number; y: number; w: number; d: number; h: number;
  /** Ekipman/yükseltme düzeyi (gerçek veri: b.yat / b.facade / b.dekor). */
  duzey: number;
  /** Üst nesne: bu nesne, üstünde durduğu nesnenin hemen ardından çizilir (ör. tezgâh üstündeki makine). */
  ust?: string;
  /** Duvara monte nesne: R = sağ arka duvar (y=0), L = sol arka duvar (x=0); u0..u1 duvar boyunca, z0..z1 yükseklik. */
  duvar?: 'R' | 'L'; u0?: number; u1?: number; z0?: number; z1?: number;
  /** Bilgi paneli. */
  ad: string; kaynak: string; satirlar: string[]; git?: string; yeniDuzey?: string;
  /** Personel figürü: gerçek çalışan kaydından (b.staff) ve o anki vardiya durumundan gelir. rota varsa gezer, yoksa yerinde durur. */
  kisi?: { tip: string; tohum: number; rota?: Array<[number, number]>; faz: number };
}
/** İleride animasyon eklenecek noktalar (şimdilik yalnızca konum; hiçbir şey hareket etmez). */
export interface Capa { tur: 'buhar' | 'musteri-giris' | 'kapi-mentese' | 'isik' | 'garson-rota'; x: number; y: number; z: number; ref?: string }
export interface Sahne {
  W: number; D: number; tx: number; H: number;
  faz: Faz; dekor: number; marka: { ad: string; renk: string; renk2: string };
  nesneler: Obj[]; capalar: Capa[];
  masaGercek: number; masaGosterilen: number; disGercek: number; disGosterilen: number;
  sig: string; sube: string;
  /** Şu an vardiyada olan personel sayısı / şubedeki toplam personel / sahnede yeri olmayanlar. */
  calisan: number; toplamPersonel: number; sigmayan: number;
  /** Müşteri yolu için sabit noktalar: kapı içi, koridor (y), tezgâh önü sırası ve kuzey sıra masalarındaki koltuklar. */
  gez: { giris: [number, number]; koridor: number; sira: [number, number]; koltuklar: Array<{ id: string; x: number; y: number }> };
}
export interface Nokta { x: number; y: number; bekle: number }
/** Gerçek bir müşteri geldiğinde izlenecek yol: kapı → tezgâh (sipariş) → (varsa boş koltuk) → kapı. koltuk=-1: paket/ayakta. */
export function musteriYolu(sc: Sahne, koltuk: number): Nokta[] {
  const { giris, koridor, sira, koltuklar } = sc.gez, k = koltuklar[koltuk];
  const yol: Nokta[] = [{ x: giris[0], y: giris[1], bekle: 0 }, { x: giris[0], y: koridor, bekle: 0 }, { x: sira[0], y: koridor, bekle: 0 }, { x: sira[0], y: sira[1], bekle: 3 }, { x: sira[0], y: koridor, bekle: 0 }];
  if (k) yol.push({ x: k.x, y: koridor, bekle: 0 }, { x: k.x, y: k.y, bekle: 25 }, { x: k.x, y: koridor, bekle: 0 });
  yol.push({ x: giris[0], y: koridor, bekle: 0 }, { x: giris[0], y: giris[1], bekle: 0 });
  return yol;
}
export const fazOf = (saat: number): Faz => (saat >= 19 || saat < 6 ? 'gece' : saat >= 17 || saat < 8 ? 'aksam' : 'gunduz');

const lv = (b: Branch, id: string): number => b.yat?.[id] ?? 0;
const fa = (b: Branch, id: UpgradeId): number => b.facade?.[id] ?? 0;
/** Ilan ile aynı formül: m² / 6,5 (yeni kurulan şubelerde b.masa kayıtlıdır; eski/başlangıç şubelerinde türetilir). */
export const masaSayisi = (b: Branch): number => Math.max(1, b.masa ?? Math.max(2, Math.round(b.m2 / 6.5)));
export const disMasaSayisi = (b: Branch): number => { const t = SHOP[b.tip]; return t.masa === 0 ? 0 : t.masa + 2 * fa(b, 'oturma'); };

/** Gösterilecek masa yuvası (iç mekân): her masa 2×2'lik hücre. */
const hucreler = (W: number, D: number): number => Math.max(0, Math.floor((W - 4) / 2)) * Math.max(0, Math.floor((D - 2) / 2));

export function sahneKur(s: GameState, b: Branch): Sahne {
  const nMasa = masaSayisi(b), nDis = disMasaSayisi(b);
  let W = 8, D = 6; while (hucreler(W, D) < nMasa && (W < 13 || D < 10)) { if (W <= D + 2 && W < 13) W++; else if (D < 10) D++; else W++; }
  // arka bar ekipmanları (soğutucu + fırın) sol duvar boyunca dizilir; sığması için derinliği gerekirse büyüt
  const soN = lv(b, 'soguk'), muN = lv(b, 'mutfak'), soD = soN ? 1 + (soN - 1) * 0.9 : 0, muD = muN ? 0.9 + (muN - 1) * 0.5 : 0, barGerek = 1.4 + soD + (soN && muN ? 0.2 : 0) + muD + 0.3;
  while (D < barGerek && D < 10) D++;
  const masaGoster = Math.min(nMasa, hucreler(W, D));
  const H = 3;
  const saat = hourOf(s), faz = fazOf(saat);
  const dekor = Math.max(1, Math.min(3, b.dekor ?? 1)), dk = DEKOR[dekor - 1]!;
  const nesneler: Obj[] = [], capalar: Capa[] = [];
  const put = (o: Omit<Obj, 'duzey'> & { duzey?: number }): Obj => { const n: Obj = { duzey: 0, ...o }; nesneler.push(n); return n; };
  const yatSatir = (id: string): { satirlar: string[]; yeniDuzey: string; git: string } => {
    const d = INVEST[id]!, n = lv(b, id), sonraki = n >= d.max ? 'En üst seviye' : `Sonraki seviye: ${Math.round(investCost(s, b, id)).toLocaleString('tr-TR')} ₺`;
    return { satirlar: [`Seviye ${n}/${d.max}`, d.etki, d.bakim ? `Aylık bakım: ${d.bakim.toLocaleString('tr-TR')} ₺ × seviye` : 'Bakım gideri yok'], yeniDuzey: sonraki, git: 'gelisim' };
  };
  const cephe = (id: UpgradeId): { satirlar: string[]; git: string; yeniDuzey: string } => { const u = UPGRADE[id]; return { satirlar: [`Seviye ${fa(b, id)}/${u.max}`, u.ac], git: 'subeler', yeniDuzey: fa(b, id) >= u.max ? 'En üst seviye' : `Sonraki: ${u.maliyet.toLocaleString('tr-TR')} ₺ (taban)` }; };

  /* ---- Tezgâh ve arka bar ---- */
  const cl = Math.min(D - 2, 3 + Math.floor((W - 8) / 2)), cy0 = 1;
  const pers = (t: string): number => b.staff.filter((e) => e.tip === t).length;
  const tezgahSatir = [`Barista ${pers('barista')} · Kasiyer ${pers('kasiyer')} · Servis ${pers('servis')} · Temizlik ${pers('temizlik')}`, `Şu an vardiyada: ${b.staff.filter((e) => isWorking(b, e, saat, dateOf(dayOf(s)).haftaGun, dayOf(s))).length}/${b.staff.length}`, `Bugün gelen müşteri: ${Math.round(b.bugun?.musteri ?? 0)}`, `Konsept: ${({ takeaway: 'Paket servis', self: 'Self servis', garson: 'Garsonlu servis', karma: 'Karma' } as Record<string, string>)[b.konsept ?? 'self']}`];
  const tezgahObj = put({ id: 'tezgah', tur: 'tezgah', x: 2, y: cy0, w: 1, d: cl, h: 1, ad: 'Sipariş tezgâhı', kaynak: 'Şube personeli ve konsept', satirlar: tezgahSatir, git: 'personel' });
  const mk = (id: string, tur: Tur, x: number, y: number, w: number, d: number, h: number, ad: string, duzey: number, kaynak: string, ex: { satirlar: string[]; git?: string; yeniDuzey?: string }, ust?: string): Obj => put({ id, tur, x, y, w, d, h, ad, duzey, kaynak, ust, ...ex });
  // Espresso: her kafede temel makine vardır (seviye 0); yükseltme seviyeleri b.yat.espresso'dan gelir.
  const esp = lv(b, 'espresso');
  mk('espresso', 'espresso', 2.1, cy0 + 0.35, 0.8, 0.9, 0.62, esp ? 'Profesyonel espresso makinesi' : 'Espresso makinesi (başlangıç)', esp, 'Yatırım: espresso', esp ? yatSatir('espresso') : { ...yatSatir('espresso'), satirlar: ['Başlangıç makinesi', ...yatSatir('espresso').satirlar.slice(1)] }, 'tezgah');
  capalar.push({ tur: 'buhar', x: 2.5, y: cy0 + 0.8, z: 1.7, ref: 'espresso' });
  const pos = lv(b, 'pos');
  mk('pos', 'pos', 2.2, cy0 + cl - 1.1, 0.6, 0.7, 0.5, pos ? 'Hızlı POS ve sipariş sistemi' : 'Kasa (standart)', pos, 'Yatırım: pos', pos ? yatSatir('pos') : { ...yatSatir('pos'), satirlar: ['Standart kasa', ...yatSatir('pos').satirlar.slice(1)] }, 'tezgah');
  if (fa(b, 'vitrin')) mk('vitrin', 'vitrin', 2.05, cy0 + cl - 2.4, 0.9, 1.1, 0.55, 'Büyük vitrin', fa(b, 'vitrin'), 'Cephe: vitrin', cephe('vitrin'), 'tezgah');
  const sg = lv(b, 'degirmen'); if (sg) mk('degirmen', 'degirmen', 0.15, cy0 + 0.4, 0.7, 0.7, 1.25, 'Hassas kahve değirmeni', sg, 'Yatırım: değirmen', yatSatir('degirmen'));
  const so = lv(b, 'soguk'); if (so) mk('soguk', 'soguk', 0.1, cy0 + 1.4, 0.85, Math.min(soD, D - 0.2 - cy0 - 1.4), 1.75, 'Soğutmalı depo ve vitrin', so, 'Yatırım: soğutma', yatSatir('soguk'));
  const mu = lv(b, 'mutfak'); if (mu) mk('firin', 'firin', 0.1, cy0 + 1.4 + (so ? soD + 0.2 : 0), 0.9, Math.max(0.6, Math.min(muD, D - 0.2 - (cy0 + 1.4 + (so ? soD + 0.2 : 0)))), 1.5, 'Mutfak ve fırın ekipmanı', mu, 'Yatırım: mutfak', yatSatir('mutfak'));

  /* ---- Duvar: sol (x=0): raf, afiş/tarif, banner, enerji; sağ (y=0): kapı, pencereler, tabela, tente ---- */
  const stokluKalem = Object.entries(b.stok).filter(([k, v]) => k !== 'clean' && (v as number) > 0).length;
  put({ id: 'raf', tur: 'raf', duvar: 'L', u0: cy0 + 0.2, u1: cy0 + cl - 0.2, z0: 1.75, z1: 2.4, x: 0, y: 0, w: 0, d: 0, h: 0, ad: 'Raflar', duzey: 0, kaynak: 'Şube stoku', satirlar: [`Stokta ${stokluKalem} kalem malzeme var`, 'Raftaki kavanozlar stoklu kalem sayısını gösterir.'], git: 'stok' });
  const ar = lv(b, 'arge'); if (ar) put({ id: 'tarif', tur: 'tarif', duvar: 'L', u0: cy0 + cl + 0.4, u1: cy0 + cl + 1.4, z0: 1.1, z1: 2.1, x: 0, y: 0, w: 0, d: 0, h: 0, ad: 'Tarif panosu (Ar-Ge)', duzey: ar, kaynak: 'Yatırım: Ar-Ge', ...yatSatir('arge') });
  const ku = lv(b, 'kurumsal'); if (ku) put({ id: 'banner', tur: 'banner', duvar: 'L', u0: Math.min(D - 1.2, cy0 + cl + 1.7), u1: Math.min(D - 0.5, cy0 + cl + 2.4), z0: 0.9, z1: 2.5, x: 0, y: 0, w: 0, d: 0, h: 0, ad: 'Marka programı', duzey: ku, kaynak: 'Yatırım: kurumsal kimlik', ...yatSatir('kurumsal') });
  const en = lv(b, 'enerji'); if (en) put({ id: 'enerji', tur: 'enerji', duvar: 'L', u0: 0.35, u1: 0.95, z0: 1.05, z1: 1.55, x: 0, y: 0, w: 0, d: 0, h: 0, ad: 'Enerji verimli ekipman', duzey: en, kaynak: 'Yatırım: enerji', ...yatSatir('enerji') });
  // sağ duvar
  const kapiX = W - 2.6, kapi = fa(b, 'kapi');
  put({ id: 'kapi', tur: 'kapi', duvar: 'R', u0: kapiX, u1: kapiX + 1.25, z0: 0, z1: 2.15, x: 0, y: 0, w: 0, d: 0, h: 0, ad: 'Giriş kapısı', duzey: kapi, kaynak: 'Cephe: giriş kapısı', ...cephe('kapi') });
  capalar.push({ tur: 'musteri-giris', x: kapiX + 0.6, y: 0.3, z: 0, ref: 'kapi' }, { tur: 'kapi-mentese', x: kapiX, y: 0, z: 0, ref: 'kapi' });
  const cam = fa(b, 'cam'), nPen = Math.min(4, 1 + cam), pw = 0.9 + 0.25 * cam, pAlan = kapiX - 3.2;
  for (let i = 0; i < nPen; i++) { const u0 = 3.4 + (pAlan - nPen * pw) / Math.max(1, nPen + 1) * (i + 1) + i * pw; put({ id: `pencere-${i}`, tur: 'pencere', duvar: 'R', u0, u1: u0 + pw, z0: 0.85, z1: 2.3, x: 0, y: 0, w: 0, d: 0, h: 0, ad: 'Cam cephe', duzey: cam, kaynak: 'Cephe: cam yenileme', ...cephe('cam') }); }
  const tb = fa(b, 'tabela'); put({ id: 'tabela', tur: 'tabela', duvar: 'R', u0: kapiX - 0.3, u1: kapiX + 1.55 + 0.25 * tb, z0: 2.3, z1: 2.8 + 0.1 * tb, x: 0, y: 0, w: 0, d: 0, h: 0, ad: 'Tabela', duzey: tb, kaynak: 'Cephe: tabela', ...cephe('tabela') });
  if (fa(b, 'led')) put({ id: 'led', tur: 'led', duvar: 'R', u0: 1.2, u1: W - 0.3, z0: 2.9, z1: 3, x: 0, y: 0, w: 0, d: 0, h: 0, ad: 'LED aydınlatma', duzey: 1, kaynak: 'Cephe: LED', ...cephe('led') });
  const te = fa(b, 'tente'); if (te) put({ id: 'tente', tur: 'tente', duvar: 'R', u0: kapiX - 0.6, u1: kapiX + 1.85, z0: 2.1, z1: 2.3, x: 0, y: 0, w: 0, d: 0, h: 0, ad: 'Özel tasarım tente', duzey: te, kaynak: 'Cephe: tente', ...cephe('tente') });
  if (dekor >= 2) put({ id: 'tablo', tur: 'tablo', duvar: 'L', u0: Math.min(D - 1.6, cy0 + cl + 0.6), u1: Math.min(D - 0.6, cy0 + cl + 1.6), z0: 1.6, z1: 2.4, x: 0, y: 0, w: 0, d: 0, h: 0, ad: 'Duvar dekoru', duzey: dekor, kaynak: 'Şube dekoru', satirlar: [`Dekor: ${dk.ad}`, dk.ac], git: 'subeler' });

  /* ---- Masalar (iç mekân): 2×2 hücreler, x ≥ 4 ---- */
  const cols = Math.floor((W - 4) / 2), rows = Math.floor((D - 2) / 2);
  for (let i = 0; i < masaGoster; i++) {
    const c = i % cols, r = Math.floor(i / cols), x = 4 + c * 2, y = 2 + r * 2;
    const ad = `Masa ${i + 1}/${nMasa}`, ex = { ad, duzey: dekor, kaynak: 'Şube masa sayısı', satirlar: [`Şubede ${nMasa} masa var${masaGoster < nMasa ? ` (sahnede ilk ${masaGoster} gösteriliyor)` : ''}`, `Dekor: ${dk.ad}`] };
    put({ id: `masa-${i}`, tur: 'masa', x: x + 0.3, y: y + 0.3, w: 0.8, d: 0.8, h: 0.62, ...ex });
    put({ id: `masa-${i}`, tur: 'sandalye', x: x - 0.2, y: y + 0.35, w: 0.4, d: 0.7, h: 0.8, ...ex });
    put({ id: `masa-${i}`, tur: 'sandalye', x: x + 0.35, y: y - 0.2, w: 0.7, d: 0.4, h: 0.8, ...ex });
    put({ id: `masa-${i}`, tur: 'sandalye', x: x + 1.15, y: y + 0.35, w: 0.35, d: 0.7, h: 0.38, ...ex });
    put({ id: `masa-${i}`, tur: 'sandalye', x: x + 0.35, y: y + 1.15, w: 0.7, d: 0.35, h: 0.38, ...ex });
  }
  /* ---- İç bitkiler: dekor seviyesine bağlı (Basit 0, Standart 2, Premium 4) ---- */
  const bitkiYer: Array<[number, number]> = [[W - 1.1, 0.9], [3.2, D - 0.8], [0.9, D - 0.8], [2.0, D - 0.8]];
  const nb = dekor === 1 ? 0 : dekor === 2 ? 2 : 4;
  for (let i = 0; i < nb; i++) { const [px, py] = bitkiYer[i]!; put({ id: `bitki-ic-${i}`, tur: 'bitki', x: px - 0.3, y: py - 0.3, w: 0.6, d: 0.6, h: 1.1, ad: 'Dekoratif bitki', duzey: dekor, kaynak: 'Şube dekoru', satirlar: [`Dekor: ${dk.ad}`, dk.ac] }); }

  /* ---- Dış alan (teras): SHOP.masa + 2×oturma geliştirmesi masa ---- */
  let tx = 0, disGoster = 0;
  if (nDis > 0) {
    const sat = Math.max(1, Math.floor((D - 1) / 2)); const sut = Math.min(2, Math.ceil(nDis / sat)); tx = 2 * sut + (fa(b, 'peyzaj') ? 1 : 0); disGoster = Math.min(nDis, sat * sut);
    for (let i = 0; i < disGoster; i++) {
      const c = Math.floor(i / sat), r = i % sat, x = W + 0.3 + c * 2, y = 0.9 + r * 2;
      const ex = { ad: `Dış masa ${i + 1}/${nDis}`, duzey: fa(b, 'oturma'), kaynak: 'Cephe: dış oturma alanı', satirlar: [`Dış alanda ${nDis} masa (4 kişilik) var${disGoster < nDis ? ` · sahnede ilk ${disGoster}` : ''}`, `Dış oturma seviyesi ${fa(b, 'oturma')}/${UPGRADE.oturma.max}`], git: 'subeler' };
      put({ id: `dis-${i}`, tur: 'dismasa', x, y, w: 0.8, d: 0.8, h: 0.62, ...ex });
      put({ id: `dis-${i}`, tur: 'sandalye', x: x - 0.5, y: y + 0.2, w: 0.4, d: 0.4, h: 0.38, ...ex });
      put({ id: `dis-${i}`, tur: 'sandalye', x: x + 0.9, y: y + 0.2, w: 0.4, d: 0.4, h: 0.38, ...ex });
    }
    const pz = fa(b, 'peyzaj');
    const yer: Array<[number, number]> = []; for (let x = W + 0.2; x + 0.6 <= W + tx - 0.9; x += 1.1) yer.push([x, D - 0.7]); if (pz) for (let y = D - 1.9; y >= 1; y -= 1.4) yer.push([W + tx - 0.8, y]);
    for (let i = 0; i < Math.min(pz * 2, yer.length); i++) put({ id: `bitki-dis-${i}`, tur: 'bitki', x: yer[i]![0], y: yer[i]![1], w: 0.6, d: 0.55, h: 1.0, ad: 'Peyzaj bitkisi', duzey: pz, kaynak: 'Cephe: peyzaj', ...cephe('peyzaj') });
  } else if (fa(b, 'peyzaj')) {
    // dış alanı olmayan şubede peyzaj giriş çevresinde saksı olarak görünür
    for (let i = 0; i < fa(b, 'peyzaj'); i++) put({ id: `bitki-dis-${i}`, tur: 'bitki', x: W - 1.6 - i * 0.8, y: 0.25, w: 0.5, d: 0.5, h: 0.9, ad: 'Peyzaj bitkisi', duzey: fa(b, 'peyzaj'), kaynak: 'Cephe: peyzaj', ...cephe('peyzaj') });
  }
  /* ---- Asma lambalar (ışık kaynakları) ---- */
  const lambaSay = dekor === 3 ? Math.min(masaGoster, 6) : dekor === 2 ? Math.min(3, masaGoster) : 0;
  for (let i = 0; i < lambaSay; i++) { const c = i % cols, r = Math.floor(i / cols); const lx = 4 + c * 2 + 0.7, ly = 2 + r * 2 + 0.7; put({ id: `lamba-${i}`, tur: 'lamba', x: lx - 0.2, y: ly - 0.2, w: 0.4, d: 0.4, h: 0, ad: 'Asma lamba', duzey: dekor, kaynak: 'Şube dekoru', satirlar: [`Dekor: ${dk.ad}`, `Akşam ve gece yanar (oyun saati ${String(saat).padStart(2, '0')}:00)`] }); capalar.push({ tur: 'isik', x: lx, y: ly, z: 2.4, ref: `lamba-${i}` }); }
  /* ---- Personel: yalnızca O AN vardiyada olan gerçek çalışanlar (isWorking, oyun saati + haftanın günü) ---- */
  const now = dayOf(s), hg = dateOf(now).haftaGun, calisanlar = b.staff.filter((e) => isWorking(b, e, saat, hg, now));
  const tip = (t: string) => calisanlar.filter((e) => e.tip === t);
  const kisiAd = (e: typeof b.staff[number]) => { const w = shiftWindow(b, e.vardiya), f = (n: number) => `${String(Math.floor(n) % 24).padStart(2, '0')}:00`; return w ? `${f(w[0])}–${f(w[1] + (e.mesai ? 3 : 0))}` : '—'; };
  const kisiEkle = (e: typeof b.staff[number], x: number, y: number, rota?: Array<[number, number]>, faz = 0): void => {
    put({ id: `kisi-${e.id}`, tur: 'personel', x, y, w: 0.4, d: 0.4, h: 1.5, ad: e.ad, duzey: 0, kaynak: 'Personel kaydı (şu an vardiyada)', kisi: { tip: e.tip, tohum: e.gorunum ?? e.id, rota, faz },
      satirlar: [`Görev: ${STAFF_TYPE[e.tip].ad}`, `Vardiya: ${kisiAd(e)}${e.mesai ? ' (fazla mesai)' : ''}`, `Tecrübe ${e.tecrube} yıl · Beceri ${Math.round(e.beceri)}`, `Yorgunluk %${Math.round(e.yorgunluk)} · Motivasyon %${Math.round(e.motivasyon)}`], git: 'personel' });
  };
  // Tezgâh arkası (x≈1.3): baristalar baştan, kasiyerler sondan yuvalara yerleşir.
  const yuvalar: number[] = []; for (let y = cy0 + 0.35; y + 0.4 <= cy0 + cl - 0.05; y += 0.8) yuvalar.push(y);
  let sigmayan = 0;
  const bars = tip('barista'), kas = tip('kasiyer');
  bars.forEach((e, i) => { const y = yuvalar[i]; if (y === undefined) sigmayan++; else kisiEkle(e, 1.25, y); });
  kas.forEach((e, i) => { const y = yuvalar[yuvalar.length - 1 - i]; if (y === undefined || (yuvalar.length - 1 - i) < bars.length) sigmayan++; else kisiEkle(e, 1.25, y); });
  tip('sube_muduru').forEach((e, i) => kisiEkle(e, kapiX - 1.0 - i * 0.7, 0.6));
  tip('vardiya_sor').forEach((e, i) => kisiEkle(e, 3.35 + i * 0.6, 0.5));
  // Gezenler: servis iki koridorda, temizlik ön şeritte (yalnızca gerçekten vardiyada olanlar)
  const rotalar: Array<Array<[number, number]>> = [[[3.4, 1.7], [3.4, D - 1.3]], [[3.4, 1.45], [Math.max(5, W - 2.4), 1.45]]];
  tip('servis').forEach((e, i) => { const r = rotalar[i % 2]!; kisiEkle(e, r[0]![0], r[0]![1], r, i); });
  tip('temizlik').forEach((e, i) => kisiEkle(e, 4, D - 0.22, [[4, D - 0.22], [Math.max(5, W - 1.0), D - 0.22]], i + 1));
  const kisiSay = nesneler.filter((o) => o.kisi).length;
  if (sigmayan > 0) tezgahObj.satirlar.push(`${sigmayan} çalışan daha vardiyada (sahnede yer kalmadı)`);
  const koltuklar = nesneler.filter((o) => o.tur === 'sandalye' && o.id.startsWith('masa-') && Math.abs(o.y + o.d / 2 - 2.0) < 1e-6).map((o) => ({ id: o.id, x: o.x + o.w / 2, y: o.y + o.d / 2 }));
  capalar.push({ tur: 'garson-rota', x: 3.5, y: 1.5, z: 0, ref: 'tezgah' });

  const sig = [b.id, b.m2, nMasa, dekor, b.konsept ?? '', b.tip, faz, s.marka.renk, s.marka.renk2, b.ad, Object.entries(b.yat ?? {}).sort().join(','), Object.entries(b.facade ?? {}).sort().join(','), b.staff.length, stokluKalem, calisanlar.map((e) => e.id).join('.')].join('|');
  return { W, D, tx, H, faz, dekor, marka: { ad: b.ad, renk: s.marka.renk, renk2: s.marka.renk2 }, nesneler, capalar, masaGercek: nMasa, masaGosterilen: masaGoster, disGercek: nDis, disGosterilen: disGoster, sig, sube: b.ad, calisan: kisiSay, toplamPersonel: b.staff.length, sigmayan, gez: { giris: [kapiX + 0.6, 0.45], koridor: 1.45, sira: [3.4, cy0 + cl - 0.8], koltuklar } };
}

/** Yerde duran nesneleri arkadan öne doğru sıralar (sol-arka köşe en uzak). Taban dikdörtgenleri üst üste binmediği için
 *  "A, B'nin arkasındadır" ilişkisi kesindir: A.x2 ≤ B.x1 ya da A.y2 ≤ B.y1. Üst nesneler (ust) ebeveynin hemen ardından gelir. */
export function derinlikSirala(list: Obj[]): Obj[] {
  const yerde = list.filter((o) => !o.duvar && o.tur !== 'lamba' && !o.ust && !o.kisi?.rota);
  const n = yerde.length, arka: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (i === j) continue; const a = yerde[i]!, c = yerde[j]!, aArka = a.x + a.w <= c.x + 1e-9 || a.y + a.d <= c.y + 1e-9, cArka = c.x + c.w <= a.x + 1e-9 || c.y + c.d <= a.y + 1e-9; if (aArka && !cArka) arka[j]!.push(i); }
  const out: Obj[] = [], durum = new Array<number>(n).fill(0);
  const ziyaret = (i: number): void => { if (durum[i]) return; durum[i] = 1; for (const k of arka[i]!) ziyaret(k); durum[i] = 2; const o = yerde[i]!; out.push(o); for (const c of list) if (c.ust === o.id) out.push(c); };
  const sirali = [...Array(n).keys()].sort((a, c) => yerde[a]!.x + yerde[a]!.w + yerde[a]!.y + yerde[a]!.d - (yerde[c]!.x + yerde[c]!.w + yerde[c]!.y + yerde[c]!.d));
  for (const i of sirali) ziyaret(i);
  return out;
}
