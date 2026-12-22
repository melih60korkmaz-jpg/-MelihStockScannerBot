/** "Tekrar hoş geldin" penceresi: yokken biriken kazanç, günlük hediye ve sıradaki hedef. */
import { fmt } from '../core/actions';
import { donusOf, hediyeAl, hediyeHazirMi, HEDIYELER, yoklukTavan, yoklukKazanci } from '../core/donus';
import { servisHazirMi } from '../core/servis';
import type { GameState } from '../core/types';
import { animEtkin, kapatAnimli } from './anim';
import { sfx } from './audio';
import { confetti } from './juice';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as Record<string, string>)[c] ?? c);
const sureYaz = (dk: number): string => { const g = Math.floor(dk / 1440), s = Math.floor((dk % 1440) / 60), d = dk % 60; return g ? `${g} gün${s ? ` ${s} saat` : ''}` : s ? `${s} saat${d ? ` ${d} dakika` : ''}` : `${d} dakika`; };
/** Pencereyi açar; gösterilecek bir şey yoksa false döner. bitti: ödüller işlendikten sonra çağrılır. */
export function donusAc(root: HTMLElement, s: GameState, dk: number, bitti: (mesaj: string) => void): boolean {
  if (root.querySelector('.dns')) return false; const para = yoklukKazanci(s, dk), hed = hediyeHazirMi(s, Date.now()); if (!para && !hed) return false;
  const sira = donusOf(s).hediyeSira, gorev = s.gorevler.find((x) => !x.tamam), el = document.createElement('div'); el.className = 'modal dns';
  const siradaki = [gorev ? `🎯 ${esc(gorev.ad)}` : '', servisHazirMi(s) ? '🎮 Yoğun saat oyunu hazır' : ''].filter(Boolean);
  el.innerHTML = `<div class="mbox"><h2>${dk ? 'Tekrar hoş geldin' : 'Günün hediyesi'}</h2>${para ? `<div class="dnsP"><small>${sureYaz(dk)} yoktun, ekibin dükkânı açık tuttu</small><b id="dnsV">+${fmt(para)}</b>${dk > yoklukTavan(s) ? `<em>Birikim en fazla ${yoklukTavan(s) / 60} saat sürer.</em>` : ''}</div>` : ''}
  ${hed ? `<div class="dnsH">${HEDIYELER.map((h, i) => `<div class="${i < sira ? 'alindi' : i === sira ? 'bugun' : ''}"><small>${i === sira ? 'Bugün' : `${i + 1}.`}</small><i>${i < sira ? '✓' : h.ik}</i><span>${h.ad}</span></div>`).join('')}</div><p class="tiny muted">Her gün bir hediye. Gün kaçırırsan sıran kaybolmaz, kaldığın yerden sürer.</p>` : ''}
  ${siradaki.length ? `<div class="dnsS">${siradaki.map((x) => `<span>${x}</span>`).join('')}</div>` : ''}<button class="btn pri" id="dnsOk">Topla</button></div>`;
  root.appendChild(el);
  const v = el.querySelector<HTMLElement>('#dnsV'); if (v && animEtkin() !== 'kapali') { const t0 = performance.now(), adim = (n: number): void => { const k = Math.min(1, (n - t0) / 900); v.textContent = '+' + fmt(Math.round(para * (1 - Math.pow(1 - k, 3)))); if (k < 1 && v.isConnected) requestAnimationFrame(adim); }; requestAnimationFrame(adim); }
  let alindi = false; el.querySelector<HTMLElement>('#dnsOk')!.onclick = () => {
    if (alindi) return; alindi = true; s.kasa += para; const h = hed ? hediyeAl(s, Date.now()) : null; sfx.coin(); if (h) sfx.ach(); confetti(h?.buyuk ? 160 : 50); kapatAnimli(el); bitti([para ? `+${fmt(para)} birikmiş kazanç` : '', h ? `🎁 ${h.metin}` : ''].filter(Boolean).join(' · '));
  };
  return true;
}
