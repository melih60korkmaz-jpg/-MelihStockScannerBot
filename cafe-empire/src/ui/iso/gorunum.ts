/**
 * İzometrik sahne — GÖRÜNÜM KATMANI: Merkez'deki önizleme, tam ekran kamera (kaydır / sıkıştır-yakınlaştır /
 * çift dokunma), nesne seçimi ve bilgi paneli. Kamera viewBox ile çalışır (her ölçekte keskin, yeniden düzen yok).
 * Önizleme düğümü kalıcıdır: sayfa her tazelendiğinde yeniden çizilmez, yalnızca yeni yuvaya taşınır.
 */
import { levelOf } from '../../core/sim';
import { DEKOR } from '../../core/kur';
import { animEtkin } from '../anim';
import type { GameState } from '../../core/types';
import { cizSahne, musteriSvg, nesneMerkez, type Cikti } from './ciz';
import { musteriYolu, sahneKur, type Obj, type Sahne } from './sahne';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as Record<string, string>)[c] ?? c);
let uidSay = 0;
/** Sahnede gösterilen şube (kayıt dışı, yalnızca arayüz durumu). Silinmiş şubede ilk şubeye düşer. */
let seciliSube = -1;
const isoSube = (s: GameState) => s.subeler.find((x) => x.id === seciliSube) ?? s.subeler[0];
function subeGec(yon: number): void {
  const s = sRef; if (!s || s.subeler.length < 2) return; const i = Math.max(0, s.subeler.findIndex((x) => x.id === isoSube(s)?.id)); seciliSube = s.subeler[(i + yon + s.subeler.length) % s.subeler.length]!.id; isoTik(s); if (ov) { secili = null; olc(); sigdirKamera(); uygula(); }
}

interface Ctl { git: (tab: string) => void; root: HTMLElement; bahsisVar: () => boolean; bahsis: (sube: number, x: number, y: number) => void }
let ctl: Ctl | null = null;
export function isoKur(c: Ctl): void { ctl = c; }

/* ---------- Kalıcı önizleme ---------- */
let host: HTMLElement | null = null, hostSig = '', sahne: Sahne | null = null, cikti: Cikti | null = null;
function yenidenKur(s: GameState): boolean {
  const b = isoSube(s); if (!b) { sahne = null; return false; }
  const sc = sahneKur(s, b); if (host && sc.sig === hostSig) { sahne = sc; return false; }   // aynı görünüm: yeniden çizme
  sahne = sc; hostSig = sc.sig; cikti = cizSahne(sc, `on${++uidSay}`);
  if (!host) { host = document.createElement('div'); host.className = 'isoOn'; host.addEventListener('click', onizlemeTik); }
  host.innerHTML = `${cikti.svg}<div class="isoEtiket"><b>${esc(sc.sube)}</b><span>${sc.masaGercek} masa · ${esc(DEKOR[sc.dekor - 1]!.ad)} dekor</span></div>${sayi() > 1 ? '<div class="isoGec"><button data-sw="-1" aria-label="Önceki şube" type="button">‹</button><button data-sw="1" aria-label="Sonraki şube" type="button">›</button></div>' : ''}<button class="isoBuyut" aria-label="Sahneyi tam ekran aç" type="button">⤢ Kafeyi incele</button>`;
  return true;
}
/** Sayfa her çizildiğinde çağrılır: kalıcı önizleme düğümünü #isoSlot yuvasına koyar. */
export function isoYuva(s: GameState, page: HTMLElement): void {
  const slot = page.querySelector<HTMLElement>('#isoSlot'); if (!slot) return; yenidenKur(s); if (host && sahne) slot.appendChild(host);
}
const sayi = (): number => sRef?.subeler.length ?? 0;
/** Oturan müşteri masaya bahşiş bırakır (yalnız Merkez önizlemesinde, en çok 4 tane; toplanmazsa 14 sn sonra kaybolur). */
function bahsisBirak(subeId: number, koltukId: string): void {
  if (!host?.isConnected || !sRef || isoSube(sRef)?.id !== subeId || !ctl?.bahsisVar() || host.querySelectorAll('.bahsis').length >= 4) return;
  const m = host.querySelector(`[data-o="${koltukId}"]`)?.getBoundingClientRect(), h = host.getBoundingClientRect(); if (!m || !m.width) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'bahsis'; b.dataset.bahsis = String(subeId); b.setAttribute('aria-label', 'Bahşişi topla'); b.innerHTML = '<i>₺</i>';
  b.style.left = `${(m.left + m.width / 2 - h.left).toFixed(0)}px`; b.style.top = `${(m.top - h.top).toFixed(0)}px`; host.appendChild(b); setTimeout(() => b.remove(), 14000);
}
function onizlemeTik(e: MouseEvent): void {
  const bh = (e.target as Element).closest<HTMLElement>('[data-bahsis]'); if (bh) { e.stopPropagation(); const r = bh.getBoundingClientRect(); bh.remove(); ctl?.bahsis(+bh.dataset.bahsis!, r.left + r.width / 2, r.top); return; }
  const sw = (e.target as Element).closest<HTMLElement>('[data-sw]'); if (sw) { e.stopPropagation(); subeGec(+sw.dataset.sw!); return; }
  const hedef = (e.target as Element).closest('[data-o]') as HTMLElement | null; acTamEkran(hedef?.dataset.o);
}

/* ---------- Tam ekran kamera ---------- */
let ov: HTMLElement | null = null, vp: HTMLElement | null = null, svgEl: SVGSVGElement | null = null, bilgi: HTMLElement | null = null;
let cx = 0, cy = 0, sc = 1, sMin = 0.5, sMax = 4, vpW = 1, vpH = 1, secili: string | null = null, raf = 0, tween = 0, atalet = 0;
let ovSig = '', ovUid = '', gc: Cikti | null = null;
const sinir = (): void => { if (!gc) return; cx = Math.max(gc.w * 0.1, Math.min(gc.w * 0.9, cx)); cy = Math.max(gc.h * 0.1, Math.min(gc.h * 0.9, cy)); };
const uygula = (): void => {
  raf = 0; if (!svgEl || !gc) return; const gw = vpW / sc, gh = vpH / sc;
  svgEl.setAttribute('viewBox', `${(cx - gw / 2).toFixed(1)} ${(cy - gh / 2).toFixed(1)} ${gw.toFixed(1)} ${gh.toFixed(1)}`);
};
const iste = (): void => { if (!raf) raf = requestAnimationFrame(uygula); };
function olc(): void { if (!vp || !gc) return; const r = vp.getBoundingClientRect(); vpW = Math.max(1, r.width); vpH = Math.max(1, r.height); const fit = Math.min(vpW / gc.w, vpH / gc.h); sMin = fit * 0.9; sMax = fit * 4.5; }
function sigdir(): number { if (!gc) return 1; return Math.min(vpW / gc.w, vpH / gc.h); }
function sigdirKamera(): void { if (!gc) return; sc = sigdir(); cx = gc.w / 2; cy = gc.h / 2; }
function yumusak(hx: number, hy: number, hs: number, ms = 420): void {
  cancelAnimationFrame(tween); cancelAnimationFrame(atalet); hs = Math.max(sMin, Math.min(sMax, hs));
  if (animEtkin() === 'kapali') { cx = hx; cy = hy; sc = hs; sinir(); uygula(); return; }
  const x0 = cx, y0 = cy, s0 = sc, t0 = performance.now(), ease = (t: number): number => 1 - Math.pow(1 - t, 3);
  const adim = (n: number): void => { const k = Math.min(1, (n - t0) / ms), e = ease(k); sc = s0 * Math.pow(hs / s0, e); cx = x0 + (hx - x0) * e; cy = y0 + (hy - y0) * e; sinir(); uygula(); if (k < 1) tween = requestAnimationFrame(adim); };
  tween = requestAnimationFrame(adim);
}
function zoomNokta(px: number, py: number, yeni: number): void {
  // (px,py): görünüm penceresi içindeki piksel konumu; o noktanın altındaki dünya noktası sabit kalır
  yeni = Math.max(sMin, Math.min(sMax, yeni)); const wx = cx + (px - vpW / 2) / sc, wy = cy + (py - vpH / 2) / sc; sc = yeni; cx = wx - (px - vpW / 2) / sc; cy = wy - (py - vpH / 2) / sc; sinir(); iste();
}

const ustHtml = (s: Sahne): string => `${sayi() > 1 ? '<button data-sw="-1" aria-label="Önceki şube" type="button">‹</button>' : ''}<div><b>${esc(s.sube)}</b><span>${s.masaGercek} masa · ${esc(DEKOR[s.dekor - 1]!.ad)} dekor · ${s.faz === 'gece' ? 'Gece' : s.faz === 'aksam' ? 'Akşam' : 'Gündüz'}</span></div>${sayi() > 1 ? '<button data-sw="1" aria-label="Sonraki şube" type="button">›</button>' : ''}`;
export function acTamEkran(odak?: string): void {
  if (!ctl || !sahne || !cikti || ov) return;
  ov = document.createElement('div'); ov.className = 'isoO';
  ovUid = `ov${++uidSay}`; const ci = cizSahne(sahne, ovUid); ovSig = sahne.sig; gc = ci;
  const s = sahne;
  ov.innerHTML = `<div class="isoVp" tabindex="0">${ci.svg}</div><div class="isoUst">${ustHtml(s)}</div><div class="isoBar"><button data-i="kapat" aria-label="Kapat" type="button">✕</button><button data-i="yak" aria-label="Yakınlaştır" type="button">＋</button><button data-i="uzak" aria-label="Uzaklaştır" type="button">－</button><button data-i="sifir" aria-label="Sahneyi sığdır" type="button">⌂</button></div><div class="isoInfo" hidden></div><div class="isoIpucu">Kaydır · iki parmakla yakınlaştır · nesneye dokun</div>`;
  ctl.root.appendChild(ov); vp = ov.querySelector<HTMLElement>('.isoVp')!; svgEl = vp.querySelector('svg'); bilgi = ov.querySelector<HTMLElement>('.isoInfo')!;
  olc(); sigdirKamera(); uygula(); bagla(vp); ov.querySelector('.isoBar')!.addEventListener('click', barTik); ov.querySelector('.isoUst')!.addEventListener('click', (e) => { const sw = (e.target as Element).closest<HTMLElement>('[data-sw]'); if (sw) subeGec(+sw.dataset.sw!); }); bilgi.addEventListener('click', bilgiTik);
  ov.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Escape') kapat(); });
  window.addEventListener('resize', yenidenOlc);
  setTimeout(() => { const t = ov?.querySelector<HTMLElement>('.isoIpucu'); t?.classList.add('gizle'); }, 3500);
  if (odak) sec(odak, true);
}
function yenidenOlc(): void { if (!ov) return; const oran = vpW && gc ? sc / Math.min(vpW / gc.w, vpH / gc.h) : 1; olc(); const f = sigdir(); sc = Math.max(sMin, Math.min(sMax, f * oran)); sinir(); uygula(); }
export function kapat(): void {
  if (!ov) return; cancelAnimationFrame(tween); cancelAnimationFrame(atalet); cancelAnimationFrame(raf); raf = 0; window.removeEventListener('resize', yenidenOlc);
  const o = ov; ov = null; vp = null; svgEl = null; bilgi = null; secili = null;
  if (animEtkin() === 'kapali') o.remove(); else { o.classList.add('cikis'); setTimeout(() => o.remove(), 200); }
}
const barTik = (e: Event): void => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-i]'); if (!b) return; const i = b.dataset.i;
  if (i === 'kapat') kapat(); else if (i === 'yak') yumusak(cx, cy, sc * 1.5, 260); else if (i === 'uzak') yumusak(cx, cy, sc / 1.5, 260); else if (i === 'sifir') { secimiBirak(); yumusak(gc!.w / 2, gc!.h / 2, sigdir(), 420); }
};
const bilgiTik = (e: Event): void => {
  const t = e.target as HTMLElement; if (t.closest('[data-k]')) { secimiBirak(); return; } const g = t.closest<HTMLElement>('[data-git]'); if (g && ctl) { const tab = g.dataset.git!; kapat(); ctl.git(tab); }
};

/* ---------- Seçim ---------- */
function secimiBirak(): void { svgEl?.querySelectorAll('.sec').forEach((n) => n.classList.remove('sec')); secili = null; if (bilgi) bilgi.hidden = true; ov?.classList.remove('bilgiAcik'); }
function sec(id: string, odakla: boolean): void {
  if (!sahne || !gc || !svgEl || !bilgi) return; const o = sahne.nesneler.find((n) => n.id === id); if (!o) return;
  svgEl.querySelectorAll('.sec').forEach((n) => n.classList.remove('sec')); svgEl.querySelectorAll(`[data-o="${id}"]`).forEach((n) => n.classList.add('sec')); secili = id;
  bilgi.hidden = false; ov!.classList.add('bilgiAcik'); bilgi.innerHTML = bilgiHtml(o, sahne);
  if (odakla) { const [mx, my] = nesneMerkez(sahne, o, gc.ox, gc.oy); const hs = Math.max(sc, sigdir() * 2.0); yumusak(mx - (ov!.clientWidth * 0.12) / hs, my, hs, 450); }
}
function bilgiHtml(o: Obj, _sc0: Sahne): string {
  const r = (x: string): string => `<div class="ir">${esc(x)}</div>`;
  return `<div class="ih"><b>${esc(o.ad)}</b><button data-k type="button" aria-label="Paneli kapat">✕</button></div><div class="ik">Veri kaynağı: ${esc(o.kaynak)}</div>${o.satirlar.map(r).join('')}${o.yeniDuzey ? `<div class="ir iy">${esc(o.yeniDuzey)}</div>` : ''}${o.git ? `<button class="btn sm pri" data-git="${o.git}" type="button">${o.git === 'gelisim' ? 'Geliştirmelere git ›' : o.git === 'stok' ? 'Stoka git ›' : o.git === 'personel' ? 'Personele git ›' : 'Dükkânlara git ›'}</button>` : ''}`;
}
let sRef: GameState | null = null;
export const isoKafeSeviye = (): number => (sRef ? levelOf(sRef) : 0);

/* ---------- Dokunma / fare ---------- */
function bagla(el: HTMLElement): void {
  const ptr = new Map<number, { x: number; y: number }>(); let sonMesafe = 0, hareket = 0, t0 = 0, sonTik = 0, hx = 0, hy = 0, vx = 0, vy = 0, sonT = 0, tapIlk: { x: number; y: number } | null = null;
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(tween); cancelAnimationFrame(atalet); try { el.setPointerCapture(e.pointerId); } catch { /* sentetik/bitmiş işaretçi: yakalama olmadan devam */ } const r = el.getBoundingClientRect(); ptr.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });
    if (ptr.size === 1) { hareket = 0; t0 = performance.now(); tapIlk = { x: e.clientX, y: e.clientY }; vx = vy = 0; sonT = t0; } if (ptr.size === 2) { const [a, b] = [...ptr.values()]; sonMesafe = Math.hypot(a!.x - b!.x, a!.y - b!.y); hareket = 99; }
  });
  el.addEventListener('pointermove', (e) => {
    const p = ptr.get(e.pointerId); if (!p) return; const r = el.getBoundingClientRect(), nx = e.clientX - r.left, ny = e.clientY - r.top, dx = nx - p.x, dy = ny - p.y;
    if (ptr.size === 1) { hareket += Math.abs(dx) + Math.abs(dy); if (hareket > 7) { cx -= dx / sc; cy -= dy / sc; sinir(); iste(); const n = performance.now(), dt = Math.max(1, n - sonT); vx = vx * 0.6 + (dx / dt) * 0.4; vy = vy * 0.6 + (dy / dt) * 0.4; sonT = n; } }
    else if (ptr.size === 2) { const o2 = [...ptr.entries()].find(([k]) => k !== e.pointerId)![1]; const m0x = (p.x + o2.x) / 2, m0y = (p.y + o2.y) / 2, m1x = (nx + o2.x) / 2, m1y = (ny + o2.y) / 2, d1 = Math.hypot(nx - o2.x, ny - o2.y); if (sonMesafe > 0) { cx -= (m1x - m0x) / sc; cy -= (m1y - m0y) / sc; zoomNokta(m1x, m1y, sc * (d1 / sonMesafe)); } sonMesafe = d1; }
    p.x = nx; p.y = ny;
  });
  const bitti = (e: PointerEvent): void => {
    if (!ptr.has(e.pointerId)) return; const tek = ptr.size === 1; ptr.delete(e.pointerId); if (ptr.size === 1) { sonMesafe = 0; }
    if (!tek || e.type === 'pointercancel') return;
    const sure = performance.now() - t0;
    if (hareket <= 7 && sure < 450 && tapIlk) { // dokunma
      const hedef = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-o]') as HTMLElement | null; const simdi = performance.now();
      if (simdi - sonTik < 320) { const r = el.getBoundingClientRect(); yumusak(cx + (e.clientX - r.left - vpW / 2) / sc, cy + (e.clientY - r.top - vpH / 2) / sc, sc > sigdir() * 1.8 ? sigdir() : sc * 2.2, 320); sonTik = 0; return; }
      sonTik = simdi; hx = e.clientX; hy = e.clientY; void hx; void hy;
      if (hedef) sec(hedef.dataset.o!, false); else secimiBirak();
    } else if (hareket > 7 && animEtkin() !== 'kapali') { // atalet
      let ax = vx, ay = vy, son = performance.now(); if (Math.hypot(ax, ay) > 0.15) { const adim = (n: number): void => { const dt = Math.min(40, n - son); son = n; cx -= (ax * dt) / sc; cy -= (ay * dt) / sc; const k = Math.pow(0.0035, dt / 1000); ax *= k; ay *= k; sinir(); uygula(); if (Math.hypot(ax, ay) > 0.02) atalet = requestAnimationFrame(adim); }; atalet = requestAnimationFrame(adim); }
    }
  };
  el.addEventListener('pointerup', bitti); el.addEventListener('pointercancel', bitti);
  el.addEventListener('wheel', (e) => { e.preventDefault(); const r = el.getBoundingClientRect(); zoomNokta(e.clientX - r.left, e.clientY - r.top, sc * Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
}


/* ---------- Gerçek müşteri geldikçe sahnede müşteri yürür (b.bugun.musteri artışından; kayda yazılmaz) ---------- */
const musSon = new Map<number, number>(); const dolu = new Map<string, number>(); let aktifMus = 0;
const hareketAzalt = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function musteriTakip(s: GameState, b: GameState['subeler'][number], sc: Sahne): void {
  const simdi = Number(b.bugun?.musteri ?? 0), once = musSon.get(b.id); musSon.set(b.id, simdi);
  if (once === undefined || simdi <= once) return;
  if (animEtkin() === 'kapali' || hareketAzalt() || document.hidden) return;
  const kokler: Array<{ svg: SVGSVGElement; c: { ox: number; oy: number } }> = [];
  const hs = host?.querySelector<SVGSVGElement>('svg.isoSvg'); if (hs && cikti) kokler.push({ svg: hs, c: cikti });
  if (ov && svgEl && gc) kokler.push({ svg: svgEl, c: gc });
  if (!kokler.length) return;
  const n = Math.min(2, simdi - once);
  for (let i = 0; i < n && aktifMus < 6; i++) {
    const tn = Date.now(); for (const [k, v] of dolu) if (v < tn) dolu.delete(k);
    const bos = sc.gez.koltuklar.map((_, j) => j).filter((j) => !dolu.has(`${b.id}:${j}`));
    const koltuk = b.konsept === 'takeaway' || !bos.length || (simdi + i) % 4 === 3 ? -1 : bos[(simdi + i) % bos.length]!;
    const yol = musteriYolu(sc, koltuk); let sure = 0;
    for (const k of kokler) {
      const m = musteriSvg(sc, k.c, yol, simdi + i, k.svg.getCurrentTime()); sure = m.sure; const layer = k.svg.querySelector('[data-kat="yerde"]'); if (!layer) continue;
      const eklenen: Element[] = [];
      for (const q of m.parcalar) { const o = q.once === null ? null : layer.querySelector(`:scope > [data-k="${q.once}"]`); const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'g'); tmp.innerHTML = q.svg; const el = tmp.firstElementChild!; layer.insertBefore(el, o); eklenen.push(el); }
      setTimeout(() => eklenen.forEach((e) => e.remove()), m.sure * 1000 + 400);
    }
    if (koltuk >= 0) { dolu.set(`${b.id}:${koltuk}`, Date.now() + sure * 1000); const kid = sc.gez.koltuklar[koltuk]!.id; setTimeout(() => bahsisBirak(b.id, kid), sure * 500); }
    aktifMus++; setTimeout(() => { aktifMus = Math.max(0, aktifMus - 1); }, sure * 1000);
  }
}

/** Her HUD tikinde (0,5 sn): oyun verisi (ekipman alımı, gün/gece) değiştiyse sahneyi tazeler. */
export function isoTik(s: GameState): void {
  sRef = s; if (!host && !ov) return; const b = isoSube(s); if (!b) return;
  const yeni = sahneKur(s, b); musteriTakip(s, b, yeni); if (yeni.sig === (ov ? ovSig : hostSig)) return; sahne = yeni;
  if (ov && svgEl && vp) { const ci = cizSahne(yeni, ovUid + 'x'); const t = document.createElement('div'); t.innerHTML = ci.svg; const eskiVB = svgEl.getAttribute('viewBox')!; const yenisvg = t.firstElementChild as SVGSVGElement; yenisvg.setAttribute('viewBox', eskiVB); svgEl.replaceWith(yenisvg); svgEl = yenisvg; gc = ci; ovSig = yeni.sig; hostSig = ''; const ub = ov.querySelector('.isoUst'); if (ub) ub.innerHTML = ustHtml(yeni); if (secili) { const id = secili; secili = null; if (yeni.nesneler.some((n) => n.id === id)) sec(id, false); else secimiBirak(); } }
  else { host && (hostSig = ''); yenidenKur(s); }
}
export function isoAcikMi(): boolean { return !!ov; }
export function isoDurum(): { secili: string | null; sc: number; cx: number; cy: number; sig: string } { return { secili, sc, cx, cy, sig: hostSig }; }
