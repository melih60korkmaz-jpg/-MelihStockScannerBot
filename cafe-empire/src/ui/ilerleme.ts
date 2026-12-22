/** Yetkiler (kim nerede ne yapar) ve Kariyer yolculuğu (bölümler, patron yetenekleri, yeni kuşak) sayfaları. */
import { fmt, type Result } from '../core/actions';
import { amacAd, amacHedef, amacOran, BL, bolumOran, bolumSimdi, BOLUMLER, KUSAK_PUAN, kusakAcik } from '../core/bolum';
import { P, PATRON, patronAl, type PatId } from '../core/patron';
import { bolgeMuduru, haftalikIs, hepsiniDevret, kapasite, limitAyarla, LIMITLER, sorumlu, subeYetki, yetkiDegistir, YETKILER, yetkiVar, YT, yuk, type YetkiId } from '../core/yetki';
import { STAFF_TYPE } from '../data/catalog';
import { staffOf } from '../core/hr';
import { bar, bchips, cur, esc, S as getS, type Helpers } from './panels';
import type { Branch, GameState } from '../core/types';

const rolAd = (id: YetkiId): string => YETKILER.find((y) => y.id === id)!.rol.map((r) => STAFF_TYPE[r].ad).join(' / ');
function yonetici(s: GameState, b: Branch): { ad: string; tam: string } | null {
  const e = staffOf(b, 'sube_muduru')[0] ?? bolgeMuduru(s, b); return e ? { ad: e.ad, tam: `${e.ad} · ${STAFF_TYPE[e.tip].ad}` } : null;
}
export function pYetki(): string {
  const s = getS(), b = cur(), t = YT(s), y = subeYetki(s, b), kisi = [...new Set(YETKILER.map((x) => sorumlu(s, b, x.id)).filter((e) => !!e))], buHafta = haftalikIs(y);
  const satir = YETKILER.map((x) => { const e = sorumlu(s, b, x.id), v = yetkiVar(s, b, x.id), calisiyor = v && !!e, n = (y.hafta[x.id] ?? 0) + (y.gecen[x.id] ?? 0);
    return `<div class="ytk ${calisiyor ? 'on' : ''}"><i>${x.ik}</i><span><b>${x.ad}</b><small>${x.ac}</small><em>${calisiyor ? `${esc(e.ad)} bakıyor${n ? ` · ${n} iş yaptı` : ''}` : v ? `Sorumlu yok: ${rolAd(x.id)} gerekir` : e ? 'Sen bakıyorsun' : `${rolAd(x.id)} gerekir`}</em></span><button class="btn sm ${calisiyor ? '' : e ? 'pri' : 'dis'}" data-a="ytk" data-k="${x.id}">${v ? 'Geri al' : 'Devret'}</button></div>`; }).join('');
  const ekip = kisi.map((e) => `<div class="row small" style="margin-top:6px"><span><b>${esc(e.ad)}</b> · ${STAFF_TYPE[e.tip].ad}</span><b>${yuk(s, b, e)}/${kapasite(s, e)} iş</b></div>${bar(yuk(s, b, e) / kapasite(s, e) * 100, 'var(--gold)')}<div class="tiny muted">Beceri ${Math.round(e.beceri)}. İş yaptıkça becerisi ve kapasitesi artar.</div>`).join('');
  const zincir = s.subeler.map((x) => { const m = yonetici(s, x), n = YETKILER.filter((z) => yetkiVar(s, x, z.id) && sorumlu(s, x, z.id)).length; return `<div class="row small ytkS"><span><b>${esc(x.ad)}</b><small>${m ? esc(m.tam) : 'Yönetici yok'}</small></span><b class="${n ? 'good' : ''}">${n}/${YETKILER.length}</b></div>`; }).join('');
  return `${s.subeler.length > 1 ? bchips() : ''}<div class="duo"><div class="duoL"><div class="cardx"><div class="row"><b>🗂️ ${esc(b.ad)}: kim ne yapıyor?</b><button class="btn sm" data-a="ytkHepsi">Hepsini devret</button></div><div class="ytk on"><i>📦</i><span><b>Stok siparişi</b><small>Azalan malzemeyi kendiliğinden ısmarlar.</small><em>${b.otoSiparis ? 'Otomatik' : 'Sen bakıyorsun'}</em></span><button class="btn sm" data-a="oto">${b.otoSiparis ? 'Geri al' : 'Otomatik yap'}</button></div>${satir}</div></div>
  <div class="duoR"><div class="cardx"><b>👔 Sorumlular</b>${ekip || '<div class="small muted" style="margin-top:4px">Bu şubede yönetici yok. Şube müdürü bütün işlere, vardiya sorumlusu vardiya planına bakar.</div><button class="btn sm pri" data-a="git" data-t="personel" style="margin-top:8px">Personele git ›</button>'}</div>
  <div class="cardx"><b>💳 Harcama tutumu</b><div class="tiny muted">Ekibin maaş ve işe alımda ne kadar cömert davransın?</div><div class="chiprow" style="margin-top:6px">${LIMITLER.map((l, i) => `<button class="cx ${t.limit === i ? 'on' : ''}" data-a="ytkLimit" data-i="${i}">${l.ad}</button>`).join('')}</div></div>
  <div class="cardx"><div class="row"><b>🏪 Bütün şubeler</b><span class="pill">Bu hafta burada ${buHafta} iş</span></div>${zincir}${s.subeler.length > 1 ? '<button class="btn sm" data-a="ytkZincir" style="margin-top:8px;width:100%">Bütün şubelerde devret</button>' : ''}<div class="tiny muted" style="margin-top:6px">Müdürü olmayan şubeye bölge müdürü bakar; bir bölge müdürü 4 şubeye yeter.</div></div></div></div>`;
}

let kusakOnay = false;
export function bolumKarti(): string {
  const s = getS(), b = bolumSimdi(s); if (!b) return ''; const k = BL(s), bitti = b.amac.filter((a) => amacOran(s, a) >= 1).length;
  return `<button class="blm" data-a="git" data-t="yolculuk"><i>${b.ik}</i><span><small>${k.n + 1}. BÖLÜM</small><b>${b.ad}</b>${b.amac.map((a) => { const o = amacOran(s, a); return `<em class="${o >= 1 ? 'tm' : ''}">${o >= 1 ? '✓' : '○'} ${amacAd(s, a)}</em>`; }).join('')}</span><u>${bitti}/${b.amac.length}</u></button>`;
}
const sayi = (v: number): string => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} Mn` : Math.floor(v).toLocaleString('tr-TR'));
export function pYolculuk(): string {
  const s = getS(), k = BL(s), p = P(s), b = bolumSimdi(s);
  const simdi = b ? `<div class="cardx zafer"><div class="row"><b>${b.ik} ${k.n + 1}. bölüm: ${b.ad}</b><span class="pill">%${Math.round(bolumOran(s, b) * 100)}</span></div><div class="small muted">${b.ac}</div>${b.amac.map((a) => { const o = amacOran(s, a), h = amacHedef(s, a); return `<div class="blmA"><div class="row small"><span>${o >= 1 ? '✅' : '🎯'} ${amacAd(s, a)}</span><b class="${o >= 1 ? 'good' : ''}">${o >= 1 ? 'Tamam' : `${sayi(Math.max(0, a.v(s)))} / ${sayi(h)}`}</b></div>${o < 1 ? `<div class="row">${bar(o * 100, 'var(--gold)')}<button class="btn sm" data-a="git" data-t="${a.git}">Git ›</button></div>` : ''}</div>`; }).join('')}<div class="tiny muted" style="margin-top:8px">Ödül: <b class="good">+${fmt(Math.round(b.odul * s.market.fiyat / 500) * 500)}</b> ve 1 patron puanı</div></div>`
    : '<div class="cardx zafer"><b>👑 Yolculuk tamamlandı</b><div class="small muted">12 bölümün hepsini bitirdin. Oynamaya devam edebilir ya da yeni kuşağı başlatabilirsin.</div></div>';
  const liste = `<div class="cardx"><b>🗺️ Yol</b>${BOLUMLER.map((x, i) => `<div class="row small blmL ${i < k.n ? 'bitti' : i === k.n ? 'simdi' : ''}"><span>${i < k.n ? '✅' : i === k.n ? x.ik : '🔒'} ${i + 1}. ${x.ad}</span><span class="tiny muted">${i < k.n ? `${(k.gun[i] ?? 0) + 1}. gün` : i === k.n ? 'Şimdi' : ''}</span></div>`).join('')}</div>`;
  const yet = `<div class="cardx"><div class="row"><b>⭐ Patron yetenekleri</b><span class="pill">${p.puan} puan</span></div><div class="tiny muted">Her bölüm 1 puan verir. Yetenekler kalıcıdır.</div>${PATRON.map((t) => { const l = p.al[t.id] ?? 0; return `<div class="ytk ${l ? 'on' : ''}"><i>${t.ik}</i><span><b>${t.ad} <small class="yld">${'●'.repeat(l)}${'○'.repeat(t.max - l)}</small></b><small>${t.ac}</small></span><button class="btn sm ${p.puan > 0 && l < t.max ? 'pri' : 'dis'}" data-a="patAl" data-k="${t.id}">${l >= t.max ? 'Tam' : 'Geliştir'}</button></div>`; }).join('')}</div>`;
  const acik = kusakAcik(s), kus = `<div class="cardx ${acik ? '' : 'lock'}"><b>👶 Yeni kuşak ${p.kusak > 1 ? `(${p.kusak}. kuşaktasın)` : ''}</b><div class="small muted">${acik ? `Şirketi devret, baştan kur. Yeteneklerin ve puanların sende kalır, üstüne ${KUSAK_PUAN} puan ve ek sermaye alırsın. Şube ve müşteri hedefleri %25 büyür.` : 'Kahve İmparatoru olunca açılır: yeteneklerinle yeniden, daha büyük hedeflerle başlarsın.'}</div>${acik ? (kusakOnay ? '<div class="small badc" style="margin-top:6px">Bu şirketteki şubelerin ve kasan silinecek. Geri dönüş yok.</div><div class="chiprow" style="margin-top:6px"><button class="btn sm" data-a="kusakVaz">Vazgeç</button><button class="btn sm pri" data-a="kusakTamam">Evet, devret</button></div>' : '<button class="btn sm" data-a="kusakSor" style="margin-top:8px">Yeni kuşağı başlat</button>') : ''}</div>`;
  return `<div class="duo"><div class="duoL">${simdi}${yet}</div><div class="duoR">${liste}${kus}</div></div>`;
}
export const ILERLEME_PAGES: Record<string, () => string> = { yetki: pYetki, yolculuk: pYolculuk };
export function handleIlerleme(a: string, d: DOMStringMap, h: Helpers, devret: () => void): boolean {
  const s = getS(), R = (r: Result): true => { h.res(r); return true; };
  if (a !== 'kusakSor') { if (a !== 'kusakTamam') kusakOnay = false; }
  switch (a) {
    case 'ytk': return R(yetkiDegistir(s, cur(), d.k as YetkiId)); case 'ytkHepsi': return R(hepsiniDevret(s, cur())); case 'ytkLimit': return R(limitAyarla(s, +d.i!));
    case 'ytkZincir': { const n = s.subeler.filter((b) => hepsiniDevret(s, b).ok).length; return R(n ? { ok: true, m: `${n} şubede işler ekibe devredildi.` } : { ok: false, m: 'Devredilecek yeni iş yok. Müdürü olmayan şubelere müdür ata.' }); }
    case 'patAl': return R(patronAl(s, d.k as PatId));
    case 'kusakSor': kusakOnay = true; h.refresh(); return true; case 'kusakVaz': h.refresh(); return true;
    case 'kusakTamam': { const tamam = kusakOnay && kusakAcik(s); kusakOnay = false; if (tamam) devret(); return true; }
    default: return false;
  }
}
