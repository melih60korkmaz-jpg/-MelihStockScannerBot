import './style.css';
import './tema.css';
import './anim.css';
import { animUygula, animEtkin, kareIzle, kapatAnimli } from './anim';
import { cityById, CITIES } from '../data/turkey';
import { ilDurum } from '../core/region';
import { LEVELS } from '../data/catalog';
import { kutlamaEkle, seviyeKontrol, seviyeSifirla } from './seviye';
import { newGame, fmt, type Result } from '../core/actions';
import { step, dateText, timeText, dayOf, levelOf, resolveEvent } from '../core/sim';
import { oyunDakikasi } from '../core/pace';
import { save, load, wipe, kurtar } from '../core/save';
import { NAT_VB, type VB } from './map';
import type { GameState } from '../core/types';
import { startAudio, setAudio, sfx, stopAudio } from './audio';
import { BASARIM } from '../core/goals';
import { ctx, cur, esc as _esc, NAV, GRUPLAR, grupOf, PANELS, LIVE_TABS, handle, isBranchTab } from './panels';
import { handleDerin } from './derin';
import { handleDerin2 } from './derin2';
import { handleYonet, KARAR_ETIKET, gorunurGruplar, altSekmeler, acilisKontrol, yeniGrup } from './yonet';
import { kararKaydet, Kd } from '../core/karar';
import { yolKontrol } from '../core/rehber';
import '../core/kademe';
import { ZORLUK } from '../core/derin';
import { confetti, ucanYazi } from './juice';
import { oneriler } from '../core/rehber';
import { yardimAc, ogrCiz } from './yardim';
import { menuAc } from './menu';
import './oyun.css';
import './iso.css';
import './donus.css';
import './ilerleme.css';
import { handleIlerleme } from './ilerleme';
import { BOLUMLER, bolumKontrol, yeniKusak, KUSAK_PUAN } from '../core/bolum';
import { donusAc } from './donus';
import { gorulduYaz, yoklukDk, YOKLUK_EN_AZ, bahsisAl, bahsisVarMi, hediyeHazirMi } from '../core/donus';
import { makeEmployee } from '../core/hr';
import { cizSahne } from './iso/ciz';
import { sahneKur } from './iso/sahne';
import { isoKur, isoYuva, isoTik } from './iso/gorunum';
import { sayac } from './sayac';
import { servisAc } from './servis';
import { servisHazirMi } from '../core/servis';
import { ogrKontrol, ogrEylem, OGR, type OgrAdim } from '../core/ogretici';
import { PAGES, handlePages, kurHtml, kisa, BOS_UYARI } from './pages';

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const esc = _esc;
const root = document.getElementById('app') as HTMLElement;
let S: GameState | null = null, TAB = 'ana';
let lastSumDay = -1, lastAch = new Set<string>();
let known = new Set<number>(), newOpp = false, oppT = 0;
let accMin = 0, uiT = 0, saveT = 0, modalOpen = false, rafId = 0;
const ALL: Record<string, () => string> = { ...PANELS, ...PAGES };
/** Bildirimler üstte yığılır (en çok 3), türüne göre renk/titreşim alır ve kendiliğinden kapanır. */
function toast(m: string, tip: 'ok' | 'bad' | 'warn' | '' = ''): void {
  let k = document.getElementById('toasts'); if (!k || !root.contains(k)) { k = document.createElement('div'); k.id = 'toasts'; k.setAttribute('role', 'status'); k.setAttribute('aria-live', 'polite'); root.appendChild(k); }
  while (k.childElementCount >= 3) k.firstElementChild!.remove();
  const t = document.createElement('div'); t.className = 'toast' + (tip ? ' ' + tip : ''); t.textContent = m; k.appendChild(t); setTimeout(() => kapatAnimli(t, 200), 2600);
}

/* ===================== Başlangıç ekranları ===================== */
/** Açılıştaki sahne: oyuncunun kendi kafesi; kayıt yoksa örnek bir dükkân. */
function girisKafe(has: GameState | null): string {
  try {
    const s0 = has?.subeler.length ? has : newGame({ ad: 'Cafe Empire', sehir: 34, tip: 'cadde', seed: 4, ilce: '34:Kadıköy' }).s, s = { ...s0, dk: dayOf(s0) * 1440 + 780 };   // açılışta hep öğle ışığı
    if (!has?.subeler.length) { const b = s.subeler[0]!; b.dekor = 3; b.yat = { espresso: 2, soguk: 2, pos: 1, mutfak: 2 }; b.facade = { ...b.facade, tabela: 2, cam: 2, tente: 2, peyzaj: 2, kapi: 1 }; for (const t of ['barista', 'barista', 'kasiyer', 'servis', 'temizlik'] as const) b.staff.push(makeEmployee(s, t)); }
    return cizSahne(sahneKur(s, s.subeler[0]!), 'giris').svg; } catch { return ''; }
}
function title(): void {
  const has = load(); root.innerHTML = `<div class="screen giris"><div class="girKafe">${girisKafe(has)}</div><div class="title"><h1>CAFE<span>EMPIRE</span></h1>${has ? '' : '<p>Tek dükkânla başla, Türkiye\'nin en sevilen kafe zincirini kur.</p>'}${has ? `<button class="btn pri" id="devam">Devam et<small>${esc(has.marka.ad)} · Gün ${dayOf(has) + 1} · ${has.subeler.length} şube</small></button><div class="girAlt"><button class="btn" id="yeni">Yeni oyun</button><button class="btn" id="nasil">Nasıl oynanır?</button></div>` : '<button class="btn pri" id="yeni">Yeni oyun</button><button class="btn" id="nasil">Nasıl oynanır?</button>'}</div></div>`;
  $('#yeni').onclick = setup; $('#nasil').onclick = () => yardimAc(root, null, { git: () => undefined }); if (has) $('#devam').onclick = () => { S = has; enter(); };
}
function setup(): void {
  let zor: 'kolay' | 'normal' | 'zor' = 'normal', ad = 'Korkmaz Kahve', renk = '#e0983c', renk2 = '#2d1f14', logo = 0; const renkler: Array<[string, string]> = [['#e0983c', '#2d1f14'], ['#2e86c1', '#1b2a38'], ['#27ae60', '#1d3a2b'], ['#c0392b', '#3a1d1d'], ['#8e44ad', '#2d1d3a'], ['#d4a017', '#2a2415']];
  const draw = (): void => {
    const inp = document.getElementById('ad') as HTMLInputElement | null; if (inp) ad = inp.value || ad;
    root.innerHTML = `<div class="screen"><div class="kurulum"><div class="kk"><div class="tiny muted">YENİ OYUN</div><h1>Zincirini kur</h1><p class="muted small">İstanbul'dan başlıyorsun (başlangıç parası zorluğa göre değişir). Önce markanı seç; sonra haritadan ilk dükkânını bul ve kirala.</p></div><div class="cardx"><div class="small muted">Kafe / şirket adı</div><input id="ad" class="kin" maxlength="22" value="${esc(ad)}"><div class="small muted" style="margin-top:10px">Marka rengi</div><div class="colors">${renkler.map((r, i) => `<i data-r="${i}" class="${r[0] === renk ? 'on' : ''}" style="background:${r[0]}"></i>`).join('')}</div><div class="small muted">Zorluk</div><div class="zorl">${(Object.keys(ZORLUK) as Array<keyof typeof ZORLUK>).map((z) => `<button data-z="${z}" class="${zor === z ? 'on' : ''}">${ZORLUK[z].ad}<small>${ZORLUK[z].ac}</small></button>`).join('')}</div><div class="small muted">Logo</div><div class="chiprow">${['☕', '🥐', '🌿', '⭐', '🔥', '🫘'].map((l, i) => `<button class="cx ${i === logo ? 'on' : ''}" data-l="${i}">${l}</button>`).join('')}</div></div><div class="kfoot2"><button class="btn" id="geri">Geri</button><button class="ybtn" id="basla">Başla ›</button></div></div></div>`;
    root.querySelectorAll<HTMLElement>('[data-r]').forEach((e) => { e.onclick = () => { const r = renkler[+e.dataset.r!]!; renk = r[0]; renk2 = r[1]; draw(); }; });
    root.querySelectorAll<HTMLElement>('[data-z]').forEach((e) => { e.onclick = () => { zor = e.dataset.z as typeof zor; draw(); }; });
    root.querySelectorAll<HTMLElement>('[data-l]').forEach((e) => { e.onclick = () => { logo = +e.dataset.l!; draw(); }; });
    $('#geri').onclick = title; $('#basla').onclick = () => { ad = ($('#ad') as HTMLInputElement).value || ad; const g = newGame({ ad, renk, renk2, logo, sehir: 34, tip: 'cadde', bos: true, zorluk: zor }); S = g.s; wipe(); enter(); toast('Hoş geldin! Önce ilk dükkânını bul.'); };
  };
  draw();
}
let zoomRaf = 0;
function zoomTo(vb: VB, done?: () => void, ms = 650): void {
  cancelAnimationFrame(zoomRaf); const from = [...ctx.vb] as VB, t0 = performance.now(), ease = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const tick = (now: number): void => { const k = Math.min(1, (now - t0) / ms), e = ease(k); ctx.vb = from.map((v, i) => v + (vb[i]! - v) * e) as VB; document.getElementById('mapsvg')?.setAttribute('viewBox', ctx.vb.map((v) => v.toFixed(2)).join(' ')); if (k < 1) zoomRaf = requestAnimationFrame(tick); else { ctx.vb = vb; done?.(); } };
  zoomRaf = requestAnimationFrame(tick);
}

/* ===================== Oyun ekranı ===================== */
function enter(): void {
  if (!S) return; cancelAnimationFrame(zoomRaf); seviyeSifirla(); navSon = -1; kasaGor = NaN; sayac.kasa = NaN; sayac.xp = {}; cancelAnimationFrame(kasaRaf); kasaRaf = 0; ctx.S = S; ctx.bid = S.subeler[0]?.id ?? 0; TAB = 'ana'; ctx.zoomIl = null; ctx.selIlce = null; ctx.vb = NAT_VB; ctx.fx = []; ctx.mapsel = 34; ctx.mapm = 'erisim'; ctx.kur = null; ctx.subeAcik = null; known = new Set(); newOpp = false;
  root.innerHTML = `<div class="top"><div class="brandw"><i>☕</i><div><b id="tBrand"></b><small id="tSub"></small></div></div><span class="sp"></span><div class="chip tm" id="tTime"></div><button class="chip money" id="tKasa" title="Banka"></button><button class="chip star" id="tMarka" title="Prestij"></button><button class="chip lvl" id="tSv" title="Seviye"></button><button class="chip bell sifir" id="tBell" title="Bildirimler" aria-label="Bildirimler">🔔<u></u></button><div class="spd" id="spd"></div><button class="chip" id="tServis" title="Yoğun saat: elle servis yap, ödül kazan" aria-label="Servis">🎮<span class="lbl"> Servis</span></button><button class="ibtn" id="tMenu" title="Tüm menüler" aria-label="Tüm menüler">☰</button><button class="ibtn" id="tHelp" title="Oyun rehberi" aria-label="Oyun rehberi">?</button><button class="ibtn" id="tSet" title="Ayarlar">⚙</button></div><div id="page" class="page"></div><div class="nav" id="nav"></div><div id="kur"></div>`;
  setAudio({ ses: S.ayar.ses, muzik: S.ayar.muzik, vol: S.ayar.ses_vol }); root.onpointerdown = () => startAudio(); lastSumDay = dayOf(S); lastAch = new Set(Object.keys(S.basarim)); $('#tBell').onclick = bildirimAc; $('#tHelp').onclick = () => yardimGoster(); $('#tServis').onclick = () => servisBaslat(); $('#tMenu').onclick = () => menuAc(root, S!, TAB, { git: (t) => sekmeAc(t), kilit: (id) => act('kilit', { id }) }); $('#tSet').onclick = () => sekmeAc('ayar'); $('#tKasa').onclick = () => sekmeAc('finans'); $('#tMarka').onclick = () => sekmeAc('prestij');
  isoKur({ root, git: (tab) => sekmeAc(tab), bahsisVar: () => !!S && bahsisVarMi(S), bahsis: bahsisTopla }); S.hiz = 1; nav(); spdBar(); hud(); page(false);
  cancelAnimationFrame(rafId); let son = performance.now(); const kare = (n: number): void => { rafId = requestAnimationFrame(kare); const dt = Math.min(0.1, (n - son) / 1000); son = n; kareIzle(dt); loop(dt); }; rafId = requestAnimationFrame(kare); S.tur = -1; ogrYenile(); donusKontrol();
  document.addEventListener('visibilitychange', () => { if (!S) return; if (document.hidden) kaydet(); else donusKontrol(); });
  window.addEventListener('focus', donusKontrol); window.addEventListener('pagehide', () => { if (S) kaydet(); });
}
/** Kayıt alır ve "son görülme" saatini yazar; uzun aradan sonra önce dönüş penceresine sıra verir. */
function kaydet(): void { if (!S) return; if (yoklukDk(S, Date.now()) < YOKLUK_EN_AZ) gorulduYaz(S, Date.now()); save(S); }
/** Oyuncu yarım saatten uzun ayrı kaldıysa karşılama penceresini açar. */
function donusKontrol(): void { if (!S || modalOpen || S.oyunBitti) return; const dk = yoklukDk(S, Date.now()); if (dk < YOKLUK_EN_AZ) { kaydet(); return; } if (!donusGoster(dk)) { gorulduYaz(S, Date.now()); save(S); } }
function donusGoster(dk: number): boolean {
  if (!S || modalOpen) return false; const hiz = S.hiz, acildi = donusAc(root, S, dk, (m) => { modalOpen = false; if (!S) return; gorulduYaz(S, Date.now()); S.hiz = hiz || 1; spdBar(); save(S); hud(); if (TAB === 'ana') page(true); toast(m, 'ok'); });
  if (acildi) { modalOpen = true; S.hiz = 0; spdBar(); } return acildi;
}
/** Masada kalan bahşişi toplar; 6 saniye içinde art arda toplanırsa çarpan büyür. */
let bahSeri = 0, bahSon = 0;
function bahsisTopla(subeId: number, x: number, y: number): void {
  if (!S) return; const n = performance.now(); bahSeri = n - bahSon < 6000 ? Math.min(5, bahSeri + 1) : 1; bahSon = n; const p = bahsisAl(S, subeId, bahSeri); if (!p) return;
  sfx.coin(); try { navigator.vibrate?.(8); } catch { /* desteklenmiyor */ } ucanYazi(`+${fmt(p)}${bahSeri > 1 ? ` x${bahSeri}` : ''}`, x, y, '#E6D6C5');
}
const sonSekme: Record<string, string> = {};
function sekmeAc(tab: string): void { const eskiG = GRUPLAR.findIndex((g) => g.id === grupOf(TAB).id), yeniG = GRUPLAR.findIndex((g) => g.id === grupOf(tab).id); $('#page').dataset.yon = yeniG > eskiG ? 'sag' : yeniG < eskiG ? 'sol' : 'ayni'; TAB = tab; sonSekme[grupOf(tab).id] = tab; ctx.anim = true; sfx.tick(); if (tab === 'harita') newOpp = false; nav(); page(false); const pg = $('#page'); pg.classList.remove('gecis'); void pg.offsetWidth; pg.classList.add('gecis'); setTimeout(() => pg.classList.remove('gecis'), 350); ogrBildir(ogrKontrol(S!, ogrUi(), dayOf(S!))); ogrYenile(); }
function nav(): void {
  const gt = grupOf(TAB).id; $('#tSet')?.classList.toggle('on', TAB === 'ayar');
  if (yeniGrup.has(gt)) yeniGrup.delete(gt); $('#nav').innerHTML = gorunurGruplar(S!).map((g) => `<button data-g="${g.id}" class="${gt === g.id ? 'on' : ''}" style="--c:${g.renk}"><i>${g.ik}</i><span>${g.ad}</span>${(g.id === 'harita' && newOpp && TAB !== 'harita') || yeniGrup.has(g.id) ? '<u class="dot"></u>' : ''}</button>`).join('');
  $('#nav').querySelectorAll<HTMLElement>('[data-g]').forEach((b) => { b.onclick = () => { const g = GRUPLAR.find((x) => x.id === b.dataset.g)!; sekmeAc(sonSekme[g.id] ?? g.tabs[0]!); }; });
  navGostergeci();
  requestAnimationFrame(dockOlc);
}
/** Alt menüde seçili düğmenin altındaki altın çizgi: önceki düğmeden yenisine kayar (animasyon kapalıysa doğrudan oturur). */
let navSon = -1;
function navGostergeci(): void {
  const nv = $('#nav'), on = nv.querySelector<HTMLElement>('button.on'); if (!on) return;
  const ind = document.createElement('b'); ind.className = 'navInd'; nv.appendChild(ind); const x = on.offsetLeft + on.offsetWidth / 2 - 11; ind.style.left = x + 'px';
  if (navSon >= 0 && animEtkin() !== 'kapali' && navSon !== x) { ind.style.transition = 'none'; ind.style.transform = `translateX(${navSon - x}px)`; void ind.offsetWidth; ind.style.transition = ''; requestAnimationFrame(() => { ind.style.transform = 'none'; }); }
  navSon = x;
}
function spdBar(): void { const V: Array<[number, string]> = [[0, '⏸'], [1, '▶'], [2, '⏩'], [4, '⏭']]; $('#spd').innerHTML = V.map(([v, t]) => `<button data-s="${v}" class="${S!.hiz === v ? 'on' : ''}">${t}</button>`).join(''); $('#spd').querySelectorAll<HTMLElement>('button').forEach((b) => { b.onclick = () => { S!.hiz = +b.dataset.s!; spdBar(); }; }); }
/* Kasa rakamı yumuşakça artar/azalır; artış yeşil, düşüş kırmızı kısa bir vurguyla gösterilir. */
let kasaGor = NaN, kasaHed = 0, kasaRaf = 0, kasaSon = 0, kasaT = 0;
function kasaYaz(): void {
  sayac.kasa = kasaGor; const el = document.getElementById('tKasaV'); if (el) { const t = kisa(kasaGor); if (el.textContent !== t) el.textContent = t; }
  const m = document.getElementById('mKasa'); if (m) { const t = fmt(kasaGor); if (m.textContent !== t) m.textContent = t; }   // Merkez kasa kutusu da aynı sayaçla akar
}
function kasaAdim(now: number): void {
  const dt = Math.min(0.1, (now - kasaSon) / 1000 || 0.016); kasaSon = now; kasaGor += (kasaHed - kasaGor) * Math.min(1, dt * 7);
  if (Math.abs(kasaHed - kasaGor) < 1) { kasaGor = kasaHed; kasaRaf = 0; } else kasaRaf = requestAnimationFrame(kasaAdim); kasaYaz();
}
function kasaHedefle(v: number): void {
  if (Number.isNaN(kasaGor)) kasaGor = v; const fark = v - kasaHed; kasaHed = v;
  if (animEtkin() === 'kapali') { kasaGor = v; kasaYaz(); return; }
  if (Math.abs(fark) >= Math.max(25000, Math.abs(kasaHed) * 0.015) && animEtkin() !== 'kapali') { const r = document.getElementById('tKasa')?.getBoundingClientRect(); if (r && r.width) ucanYazi(`${fark > 0 ? '+' : '−'}${kisa(Math.abs(fark))}`, r.left + r.width / 2, r.bottom + 14, fark > 0 ? '#43A77B' : '#D9535F'); }
  if (Math.abs(fark) >= 1) { const el = document.getElementById('tKasa'); if (el) { el.classList.remove('up', 'dn'); void el.offsetWidth; el.classList.add(fark > 0 ? 'up' : 'dn'); clearTimeout(kasaT); kasaT = window.setTimeout(() => el.classList.remove('up', 'dn'), 950); } }
  if (!kasaRaf && Math.abs(kasaHed - kasaGor) >= 1) { kasaSon = performance.now(); kasaRaf = requestAnimationFrame(kasaAdim); }
}
function bildirimGuncelle(): void {
  const el = document.getElementById('tBell'); if (!el || !S) return; const n = S.subeler.length ? oneriler(S).length : 0, u = el.querySelector('u');
  if (u && u.textContent !== String(n)) u.textContent = String(n); el.classList.toggle('sifir', n === 0);
}
function bildirimAc(): void { if (TAB !== 'ana') sekmeAc('ana'); setTimeout(() => document.getElementById('hqAlerts')?.scrollIntoView({ block: 'start', behavior: animEtkin() === 'kapali' ? 'auto' : 'smooth' }), 120); }
function hud(): void {
  if (!S) return; { const sv = document.getElementById('tServis'); if (sv) { const h = servisHazirMi(S); sv.classList.toggle('hazir', h); sv.classList.toggle('bekle', !h); } } const b = S.subeler.length ? cur() : null, hv = b ? S.hava[b.city] ?? 'gunesli' : 'gunesli', ikon = { gunesli: '☀️', bulutlu: '⛅', yagmur: '🌧️', kar: '❄️' }[hv], gece = Math.floor((S.dk % 1440) / 60) >= 19 || Math.floor((S.dk % 1440) / 60) < 6;
  $('#tBrand').textContent = S.marka.ad; $('#tSub').textContent = `Gün ${dayOf(S) + 1} · ${S.subeler.length} şube`; $('#tTime').innerHTML = `<span>${gece ? '🌙' : ikon}</span><div><b>${timeText(S)}</b><small>${dateText(S)}</small></div>`; if (!document.getElementById('tKasaV')) { $('#tKasa').innerHTML = `<i class="coin">₺</i><b id="tKasaV">${kisa(S.kasa)}</b>`; kasaGor = S.kasa; } kasaHedefle(S.kasa); $('#tMarka').innerHTML = `<i>★</i><b>${Math.round(S.marka_puani)}</b>`; seviyeKontrol(S, root); bildirimGuncelle(); isoTik(S); $('#tKasa').title = `${fmt(S.kasa)} · ${LEVELS[levelOf(S) - 1]?.ad ?? ''}`;
}
/** Yoğun Saat mini oyununu açar; oyun saati o sürede durur. */
function servisBaslat(): void {
  if (!S || root.querySelector('.sv')) return;
  if (!S.subeler.length) { toast('Önce bir dükkân aç; servis oyunu şube ister.', 'warn'); return; }
  if (!servisHazirMi(S)) { toast('Bugünkü servis ödülünü aldın. Yarın yeniden oyna!'); return; }
  const hiz = S.hiz; S.hiz = 0; spdBar(); servisAc(root, S, () => { hud(); save(S!); }); const izle = setInterval(() => { if (!root.querySelector('.sv')) { clearInterval(izle); if (S && !S.oyunBitti) { S.hiz = hiz || 1; spdBar(); hud(); } } }, 250);
}
function loop(dt: number): void {
  if (!S) return; if (S.kasa !== kasaHed && !Number.isNaN(kasaGor)) kasaHedefle(S.kasa); /* kasa değişince sayaç hemen yanıt verir (HUD yenilemesini beklemez) */ const dk = oyunDakikasi(dt, S.hiz, S.ayar.gunSn); accMin += dk; let n = 0;
  while (accMin >= 10 && n < 8) { accMin -= 10; const ev = step(S, 10); if (ev.some((e) => e.t === 'musteri')) sfx.door(); if (ev.some((e) => e.t === 'olay')) sfx.warn(); n++; if (S.oyunBitti) break; }
  if (dayOf(S) !== lastSumDay) { lastSumDay = dayOf(S); gunOzeti(); if (TAB === 'ekonomi') page(true); } oppT += dt; if (oppT > 2) { oppT = 0; checkOpportunities(); } uiT += dt; saveT += dt; if (uiT > 0.5) { uiT = 0; hud(); if (LIVE_TABS.has(TAB) && performance.now() - sayfaZ > 750 && !(TAB === 'subeler' && ctx.subeAcik !== null && ctx.subeSekme !== 'ozet')) page(true); if (S.bekleyen.length && !modalOpen) showEvent(); if (S.oyunBitti) gameOver(); }
  if (saveT > 15) { saveT = 0; if (yoklukDk(S, Date.now()) >= YOKLUK_EN_AZ) donusKontrol(); else kaydet(); }
}
/** Seviye/komşuluk şartı sağlanan yeni pazarları bildirir (zamanla gelişen harita). */
function checkOpportunities(): void {
  if (!S) return; const ac = acilisKontrol(S); if (ac.length) { sfx.unlock(); toast(`🔓 Yeni sistem açıldı: ${ac.slice(0, 3).join(', ')}${ac.length > 3 ? ' +' + (ac.length - 3) : ''}`); nav(); if (TAB === 'ana') page(true); } ogrBildir(ogrKontrol(S, ogrUi(), dayOf(S))); const bol = bolumKontrol(S); if (bol.length) { const x = bol[bol.length - 1]!; kutlamaEkle({ ust: 'BÖLÜM', buyuk: String(BOLUMLER.indexOf(x.b) + 1), ad: x.b.ad, ac: `Bölüm bitti: +${fmt(bol.reduce((t, y) => t + y.para, 0))} ve ${bol.length} patron puanı.` }); save(S); if (TAB === 'ana' || TAB === 'yolculuk') page(true); } const yol = yolKontrol(S); if (yol.length) { sfx.ach(); confetti(30); toast(`🧭 Yol haritası: ${yol.join(', ')}`); if (TAB === 'ana') page(true); } const kd = Kd(S); if (kd.yeni.length) { toast(kd.yeni[0]!); kd.yeni.length = 0; if (TAB === 'ana') page(true); } const yeniB = Object.keys(S.basarim).filter((k) => !lastAch.has(k)); if (yeniB.length) { lastAch = new Set(Object.keys(S.basarim)); sfx.ach(); confetti(50); toast(`🏆 Başarım: ${yeniB.map((k) => BASARIM[k]?.ad ?? k).join(', ')}`); if (TAB === 'hedefler') page(true); } const lv = levelOf(S), now = new Set(CITIES.filter((c) => ilDurum(S!, c.id, lv).d === 'satilik').map((c) => c.id));
  if (known.size === 0 && S.subeler.length && dayOf(S) < 2) { known = now; return; }
  const yeni = [...now].filter((id) => !known.has(id)); known = now;
  if (yeni.length) { newOpp = true; nav(); toast(yeni.length > 8 ? `🇹🇷 Ulusal zincir oldun: ${yeni.length} ilin pazarı artık açılabilir!` : `🗺️ Yeni pazar fırsatı: ${yeni.slice(0, 3).map((id) => cityById(id).ad).join(', ')}${yeni.length > 3 ? ' +' + (yeni.length - 3) : ''}`); }
}
/* ===================== Günlük özet ===================== */
function gunOzeti(): void {
  if (!S || S.ayar.ozet === 'kapali' || !S.rapor.length || modalOpen) return; const d = dayOf(S); if (S.ayar.ozet === 'hafta' && d % 7 !== 0) return; if (S.ayar.ozet === 'her' && S.hiz >= 4) return;
  const r = S.rapor[S.rapor.length - 1]!, p = S.rapor[S.rapor.length - 2], b = cur(), top = Object.entries(b.sonAdet).sort((a, z) => (z[1] ?? 0) - (a[1] ?? 0))[0], dg = p ? r.kar - p.kar : 0;
  const tips: string[] = []; if (r.kar < 0) tips.push('Zarar ettin: Ekonomi Merkezi\'nde gider dağılımına ve fiyat eğrisine bak.'); if (r.musteri && r.kayip / (r.musteri + r.kayip) > 0.3) tips.push(`Müşterilerin %${Math.round(r.kayip / (r.musteri + r.kayip) * 100)}'ini kaybettin: stok, vardiya boşluğu ya da kuyruk olabilir.`);
  if (S.kasa < 150000) tips.push('Nakit azaldı: harcamaları ve siparişleri gözden geçir.'); if (!tips.length) tips.push(r.kar > 0 ? 'Gidiş iyi. Kasada birikeni yeni ilçe/şubeye ya da ekipmana yatırmayı düşün.' : 'Kampanyaları ve fiyatları yeniden dene.');
  const box = document.createElement('div'); box.className = 'gun'; box.innerHTML = `<div class="row"><b>📅 Gün ${d} özeti</b><button class="btn sm" id="gunk">✕</button></div><div class="grid2 small"><div>Müşteri <b>${r.musteri}</b> · kayıp ${r.kayip}</div><div>Net kâr <b class="${r.kar >= 0 ? 'good' : 'badc'}">${fmt(r.kar)}</b> ${p ? (dg >= 0 ? '<span class="good">▲</span>' : '<span class="badc">▼</span>') : ''}</div><div>Gelir <b>${fmt(r.toplamGelir)}</b></div><div>${top ? 'En çok satan: <b>' + esc(top[0]) + '</b> (' + top[1] + ')' : ''}</div></div><div class="small muted" style="margin-top:4px">💡 ${tips[0]}</div><button class="btn sm" id="gund" style="margin-top:6px">Ekonomi Merkezi</button>`;
  document.querySelector('.gun')?.remove(); root.appendChild(box); sfx.gun(); const kill = (): void => box.remove(); $('#gunk').onclick = kill; $('#gund').onclick = () => { kill(); sekmeAc('ekonomi'); }; setTimeout(kill, 15000);
}

/* ===================== İlk adımlar rehberi + ? ekranı ===================== */
const ogrUi = (): { tab: string; subeAcik: number | null; subeSekme: string } => ({ tab: TAB, subeAcik: ctx.subeAcik, subeSekme: ctx.subeSekme });
function ogrGit(a: OgrAdim): void { if (a.eylem) act(a.eylem, {}); else if (a.git) sekmeAc(a.git); }
/** İlk adımlar çubuğunu yeniden çizer (rehber açık değilse kaldırır). */
function ogrYenile(): void { ogrCiz(root, S, { git: ogrGit, degisti: () => { if (S) save(S); } }); }
function ogrBildir(yeni: string[]): void { if (!yeni.length) return; sfx.ach(); toast(`🧭 Tamamlandı: ${yeni.join(', ')}`); ogrYenile(); if (S) save(S); }
function yardimGoster(): void { yardimAc(root, S, { git: (t) => sekmeAc(t), ogrAc: () => { ogrYenile(); sekmeAc('ana'); } }); }
function showEvent(): void {
  const p = S!.bekleyen[0]; if (!p) return; modalOpen = true; S!.hiz = 0; spdBar();
  if (p.tip === 'd_hikaye_zafer') { sfx.zafer(); confetti(220); } else if (p.tip === 'd_hikaye_fuar') { if (/madalya/.test(p.metin)) { sfx.madalya(); confetti(130); } else sfx.olay(); } else if (p.tip.startsWith('d_')) { if (['denetim', 'yorum', 'ariza', 'tedarik', 'hirsizlik', 'sendika', 'kapma', 'bayi'].includes(p.tip.slice(2))) sfx.kriz(); else sfx.olay(); } const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="mbox"><div class="pill">Olay</div><h2>${p.ikon} ${esc(p.baslik)}</h2><p>${esc(p.metin)}</p>${p.secenek.map((c, i) => `<button class="btn" data-o="${i}" style="width:100%;margin-top:6px;justify-content:flex-start;text-align:left"><span><b>${esc(c.ad)}</b><br><small class="muted">${esc(c.ac)}</small></span></button>`).join('')}</div>`; root.appendChild(m);
  m.querySelectorAll<HTMLElement>('[data-o]').forEach((b) => { b.onclick = () => { resolveEvent(S!, p.id, +b.dataset.o!); kapatAnimli(m); modalOpen = false; S!.hiz = 1; spdBar(); save(S!); hud(); page(true); }; });
}
function gameOver(): void { if (modalOpen) return; modalOpen = true; S!.hiz = 0; const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="mbox"><h2>📉 İflas</h2><p>Kasa uzun süre eksi kaldı ve zincir kapandı. Bir dahaki sefere stok, ekip ve fiyat dengesini daha dikkatli kur.</p><div class="row"><span>Süre</span><b>${dayOf(S!)} gün</b></div><div class="row"><span>Şube</span><b>${S!.subeler.length}</b></div><button class="btn pri" id="y" style="width:100%;margin-top:8px">Ana menü</button></div>`; root.appendChild(m); $('#y').onclick = () => { wipe(); modalOpen = false; cancelAnimationFrame(rafId); stopAudio(); S = null; title(); }; }


/* ===================== Sayfa ===================== */
const FIT = new Set(['harita']);
const YATAY = '.subtabs,.innertabs,.chiprow,.hqshops'; let sayfaGrup = '';
/** Yatay şeritlerin kaydırma yerini korur; yeni sayfada seçili sekmeyi görünür alana getirir. */
function yatayKoru(el: HTMLElement, eski: number[], keep: boolean, ayniGrup: boolean): void {
  el.querySelectorAll<HTMLElement>(YATAY).forEach((x, i) => {
    if (x.scrollWidth <= x.clientWidth + 1) return; if (keep || (i === 0 && ayniGrup)) x.scrollLeft = eski[i] ?? 0; if (keep) return;
    const on = x.querySelector<HTMLElement>('.on'); if (!on) return; const a = x.getBoundingClientRect(), b = on.getBoundingClientRect(), pay = 36;
    if (b.left < a.left + pay) x.scrollLeft += b.left - a.left - pay; else if (b.right > a.right - pay) x.scrollLeft += b.right - a.right + pay;
  });
}
let sayfaZ = 0;   // son sayfa girişi (canlı yenileme, giriş animasyonu bitmeden sayfayı yeniden çizmesin)
function page(keep: boolean): void {
  if (!S) return; if (!keep) sayfaZ = performance.now(); const el = $('#page'); const sc = keep ? el.querySelector<HTMLElement>('.pb')?.scrollTop ?? 0 : 0, nm = NAV.find((n) => n[0] === TAB)!; ctx.S = S;
  const body = isBranchTab(TAB) && !S.subeler.length ? BOS_UYARI(TAB) : (ALL[TAB] ?? ALL.ana!)(); const wasAnim = ctx.anim; ctx.anim = false;
  const gr = grupOf(TAB), alt = altSekmeler(S, gr, TAB);
  const yatay = [...el.querySelectorAll<HTMLElement>(YATAY)].map((x) => x.scrollLeft), ayniGrup = sayfaGrup === gr.id; sayfaGrup = gr.id;
  el.innerHTML = `${alt}<div class="pb ${FIT.has(TAB) ? 'fit' : 'cols'}${keep ? '' : ' in'}" data-tab="${TAB}">${body}</div>`; isoYuva(S, el); el.querySelectorAll<HTMLElement>('.subtabs [data-n]').forEach((b) => { b.onclick = () => sekmeAc(b.dataset.n!); }); el.querySelectorAll<HTMLElement>('.subtabs [data-lock]').forEach((b) => { b.onclick = () => act('kilit', { id: b.dataset.lock! }); }); el.querySelectorAll<HTMLElement>('.subtabs [data-mn]').forEach((b) => { b.onclick = () => document.getElementById('tMenu')?.click(); }); const pb = el.querySelector<HTMLElement>('.pb')!; pb.scrollTop = sc; yatayKoru(el, yatay, keep, ayniGrup); bind(pb); if (wasAnim) animateCounters(pb); void nm;
}
function animateCounters(pb: HTMLElement): void {
  const els = [...pb.querySelectorAll<HTMLElement>('.cnt')]; if (!els.length) return; if (animEtkin() === 'kapali') { for (const e of els) e.textContent = fmt(+e.dataset.v!); return; } const t0 = performance.now(), ease = (t: number): number => 1 - Math.pow(1 - t, 3), sure = animEtkin() === 'hafif' ? 500 : 900;
  const tick = (now: number): void => { const k = Math.min(1, (now - t0) / sure); for (const e of els) e.textContent = fmt(+e.dataset.v! * ease(k)); if (k < 1) requestAnimationFrame(tick); else for (const e of els) e.textContent = fmt(+e.dataset.v!); };
  requestAnimationFrame(tick);
}

function bind(pb: HTMLElement): void {
  pb.querySelectorAll<HTMLElement>('[data-a]').forEach((e) => { e.onclick = () => act(e.dataset.a!, e.dataset); });
  pb.querySelectorAll<SVGElement>('path[data-il]').forEach((p) => { p.onclick = () => act('ilsec', p.dataset); });
  pb.querySelectorAll<SVGElement>('path[data-ilce]').forEach((p) => { p.onclick = () => act('ilcesec', { id: p.dataset.ilce }); });
}
function kurYenile(): void {
  const k = $('#kur'); if (!ctx.kur) { k.innerHTML = ''; return; } ctx.S = S; k.innerHTML = kurHtml();
  k.querySelectorAll<HTMLElement>('[data-a]').forEach((e) => { e.onclick = () => act(e.dataset.a!, e.dataset); }); const inp = k.querySelector<HTMLInputElement>('[data-kuradi]'); if (inp) inp.oninput = () => { if (ctx.kur?.sc) ctx.kur.sc.ad = inp.value; };
}
function act(a: string, d: DOMStringMap): void {
  if (!S) return; ctx.S = S;
  const h = {
    zoom: (vb: VB, done?: () => void) => zoomTo(vb, () => { done?.(); page(true); }),
    res: (r: Result) => { toast(r.m, r.ok ? 'ok' : 'bad'); if (r.ok && KARAR_ETIKET[a]) kararKaydet(S!, KARAR_ETIKET[a]!, ctx.bid); if (r.ok) { if (['ilac', 'ilceac', 'sube', 'frver', 'merkez', 'invest', 'gel', 'kur_ac2', 'platKatil'].includes(a)) sfx.unlock(); else if (['kredi', 'siparis', 'ad', 'bonus', 'banka', 'paylas'].includes(a)) sfx.coin(); else sfx.tick(); } else sfx.err(); save(S!); page(true); hud(); if (r.ok) ogrBildir(ogrEylem(S!, a, dayOf(S!))); },
    toast, refresh: () => { page(true); if (a === 'fiyat' || a === 'fiyatTl') ogrBildir(ogrEylem(S!, a, dayOf(S!))); }, show: () => { hud(); }, go: (t: string) => { sekmeAc(t); },
    save: () => save(S!), exit: () => { save(S!); stopAudio(); cancelAnimationFrame(rafId); S = null; ctx.S = null; title(); }, wipe: () => { wipe(); stopAudio(); cancelAnimationFrame(rafId); S = null; ctx.S = null; title(); }, kurYenile,
  };
  if (a === 'hediye') { if (hediyeHazirMi(S, Date.now())) donusGoster(0); return; }
  if (handleIlerleme(a, d, h, () => { const y = yeniKusak(S!, Date.now() % 2147483647); if (!y) return; S = y; wipe(); save(S); enter(); toast(`👶 Yeni kuşak başladı: +${KUSAK_PUAN} patron puanı.`, 'ok'); })) return;
  if (handlePages(a, d, h) || handleDerin(a, d, h) || handleDerin2(a, d, h) || handleYonet(a, d, h)) { return; }
  handle(a, d, h);
  if (a === 'bsel') { hud(); page(true); }
}
/** Dikey tutulunca oyunu duraklat, yatay olunca eski hıza dön; destekleyen tarayıcılarda yatay kilidi dene. */
let hizEski = 1, dikeyde = false;
/** Alt menünün (dock) gerçek yüksekliğini ölçer; sayfa alanı tam dock'un üstünde biter (güvenli alan, yazı boyu ve yön değişimi dahil). */
function dockOlc(): void {
  const nav = document.querySelector<HTMLElement>('#nav'); if (!nav) return;
  const r = nav.getBoundingClientRect(); if (r.height < 10) return;
  const ust = Math.ceil(innerHeight - r.top) + 10;   // 10px: seçili düğmenin yukarı kalkışı ve nefes payı
  document.documentElement.style.setProperty('--dock-ust', ust + 'px');
}
function yonKontrol(): void {
  const dikey = innerHeight > innerWidth && innerWidth <= 900; if (dikey === dikeyde || !S) { dikeyde = dikey; return; } dikeyde = dikey;
  if (dikey) { hizEski = S.hiz || 1; S.hiz = 0; } else { S.hiz = hizEski; spdBar(); }
}
function yatayKilit(): void { try { void (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')?.catch(() => 0); } catch { /* desteklenmiyor */ } }
export function boot(): void { animUygula(); window.addEventListener('resize', dockOlc); window.addEventListener('orientationchange', dockOlc); window.addEventListener('resize', yonKontrol); window.addEventListener('orientationchange', yonKontrol); document.addEventListener('pointerdown', yatayKilit, { once: true }); void kurtar().catch(() => false).finally(() => title()); (window as unknown as Record<string, unknown>).__app = { get S() { return S; }, get TAB() { return TAB; }, openTab: (t: string) => sekmeAc(t), tabIds: () => NAV.map((n) => n[0]) }; }
