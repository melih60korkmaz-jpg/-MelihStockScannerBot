/** Seviye göstergesi (HUD rozeti + ilerleme halkası) ve seviye atlama kutlaması. Yalnızca okur; oyun verisini değiştirmez. */
import { LEVELS } from '../data/catalog';
import { levelOf } from '../core/sim';
import type { GameState } from '../core/types';
import { animEtkin, kapatAnimli } from './anim';
import { confetti } from './juice';
import { sfx } from './audio';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as Record<string, string>)[c] ?? c);

/** Sonraki seviyeye ilerleme 0..1 (şube ve marka şartının zayıf olanı). Son seviyede 1. */
export function seviyeIlerleme(s: GameState): number {
  const n = levelOf(s), nx = LEVELS[n]; if (!nx) return 1;
  const a = nx.sube > 0 ? s.subeler.length / nx.sube : 1, b = nx.marka > 0 ? s.marka_puani / nx.marka : 1;
  return Math.max(0, Math.min(1, Math.min(a, b)));
}
/** HUD rozeti içeriği: halka + "Sv N". */
export function rozetHtml(s: GameState): string {
  const n = levelOf(s), p = Math.round(seviyeIlerleme(s) * 100), ad = LEVELS[n - 1]?.ad ?? '';
  return `<span class="svr" style="${xpStil('hud', p)}" title="${esc(ad)} · sonraki seviyeye %${p}"><em>${n}</em></span><span class="lvt"><b>Sv ${n}</b><span class="xp"><i style="${xpStil('hudb', p)};width:${p}%"></i></span></span>`;
}

let gorulen = 0;          // son gösterilen seviye (0: henüz ölçülmedi)
interface Kutlama { ust: string; buyuk: string; ad: string; ac: string }
let kuyruk: Kutlama[] = [];
import { xpStil } from './sayac';
let acik = false;

/** Her HUD yenilemesinde çağrılır: rozeti günceller, seviye yükseldiyse kutlamayı kuyruğa alır. */
export function seviyeKontrol(s: GameState, root: HTMLElement): void {
  const el = document.getElementById('tSv'); const n = levelOf(s);
  if (el) { const h = rozetHtml(s); if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; } el.dataset.n = String(n); }
  if (gorulen === 0) { gorulen = n; return; }
  if (n > gorulen) { const d = LEVELS[n - 1]; if (d) kuyruk.push({ ust: 'SEVİYE', buyuk: String(n), ad: d.ad, ac: d.ac }); gorulen = n; /* tek ölçümde birden çok seviye atlandıysa yalnızca vardığı seviye kutlanır */ if (el && animEtkin() !== 'kapali') { el.classList.remove('svup'); void el.offsetWidth; el.classList.add('svup'); } }
  else if (n < gorulen) gorulen = n;   // yeni oyun / kayıt yükleme
  if (!acik && kuyruk.length) kutla(kuyruk.shift()!, root);
}
/** Yeni oyun ya da kayıt yüklendiğinde sayacı sıfırlar (ilk ölçüm kutlama göstermez). */
export function seviyeSifirla(): void { gorulen = 0; kuyruk = []; }

/** Bölüm sonu gibi başka kutlamaları da aynı sıraya alır; pencereler üst üste binmez. */
export function kutlamaEkle(k: Kutlama): void { kuyruk.push(k); }
function kutla(k: Kutlama, root: HTMLElement): void {
  acik = true;
  const kapali = animEtkin() === 'kapali';
  const o = document.createElement('div'); o.className = 'svup-o'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', `${k.ust} ${k.buyuk}`);
  o.innerHTML = `<div class="svup-c"><div class="svup-ray"></div><div class="svup-badge"><span>${esc(k.ust)}</span><b>${esc(k.buyuk)}</b></div><h2>${esc(k.ad)}</h2><p>${esc(k.ac)}</p><button class="btn pri" data-sv="ok">Devam</button></div>`;
  root.appendChild(o);
  if (!kapali) { sfx.ach(); confetti(animEtkin() === 'tam' ? 90 : 36); }
  let bitti = false;
  const bitir = (): void => { if (bitti) return; bitti = true; clearTimeout(t); kapatAnimli(o); setTimeout(() => { acik = false; if (kuyruk.length) kutla(kuyruk.shift()!, root); }, 260); };
  o.addEventListener('click', bitir);
  const t = window.setTimeout(bitir, 4800);
}
