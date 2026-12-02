import { BOOST_DAYS, BOOST_MULT } from '../sim/construction';
import { iapAvailable, iapBuy, iapBusy, iapProducts, onIap } from '../platform/iap';
import type { App } from './app';
import { h, press, toast } from './dom';

export const cardsOf = (app: App): number => app.store.state.boost?.cards ?? 0;
const today = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

/** Mağaza içeriği: kartın ne işe yaradığı, günlük hediye ve (iPhone sürümünde) satın alma paketleri. `host` her çağrıda yeniden çizilir. */
function renderShop(app: App, host: HTMLElement, onClose?: () => void): void {
  host.innerHTML = '';
  const cards = cardsOf(app), claimed = app.store.state.boost?.daily === today(), redo = () => renderShop(app, host, onClose);
  host.append(
    h('h2', { style: 'margin:0 0 4px' }, '⚡ Hızlandırma kartları'),
    h('p', { class: 'mute', style: 'margin:0 0 10px' }, `Elindeki kart: ${cards}`),
    h('button', { class: 'btn block', disabled: claimed, onclick: () => { const r = app.store.run('ClaimDailyBoost', { date: today() }); if (r.ok) { app.audio.sfx('coin'); toast('+1 hızlandırma kartı'); } else toast(r.error); redo(); } }, claimed ? 'Bugünkü hediye alındı' : '🎁 Günlük hediyeyi al (+1)'),
  );
  if (iapAvailable()) {
    const list = iapProducts();
    host.append(h('div', { class: 'lbl-s', style: 'margin:8px 0 4px' }, 'Kart paketleri'));
    if (!list.length) host.append(h('div', { class: 'empty' }, 'Paketler yükleniyor…'));
    const row = h('div', { style: 'display:flex;gap:8px' });
    for (const p of list) row.append(h('button', { class: 'btn gold', style: 'flex:1;display:flex;flex-direction:column;align-items:center;padding:8px 4px', disabled: iapBusy(), onclick: () => { press(app); iapBuy(p.id); } }, h('span', {}, `⚡ ${p.cards} kart`), h('b', {}, p.price)));
    if (list.length) host.append(row);
    host.append(h('small', { class: 'mute', style: 'display:block;margin-top:6px;font-size:11px' }, 'Satın alma App Store üzerinden yapılır. Kartlar tüketilebilir ürünlerdir, geri yüklenmez; kayıt dosyanla birlikte cihazında saklanır.'));
  } else host.append(h('small', { class: 'mute', style: 'display:block;margin-top:8px' }, 'Kart paketleri iPhone uygulamasında satın alınabilir.'));
  host.append(    h('ul', { style: 'margin:10px 0 0;padding-left:18px;line-height:1.35;font-size:14px' },
      h('li', {}, `Şantiye: bir inşaatı ${BOOST_DAYS} gün boyunca ×${BOOST_MULT} hızlı ilerletir.`),
      h('li', {}, 'Tedarik: yoldaki bir malzeme siparişini bekletmeden hemen teslim aldırır.'),
      h('li', {}, 'Her gün 1 kart hediye. Kartlar yalnızca beklemeyi kısaltır.')));
  if (onClose) host.append(h('button', { class: 'btn', style: 'margin-top:8px', onclick: onClose }, 'Kapat'));
}

/** Açılır pencere (şantiye gibi sekmesiz ekranlar için). */
export function openBoostShop(app: App): void {
  const m = h('div', { class: 'modal', role: 'dialog', 'aria-label': 'Hızlandırma kartları', style: 'z-index:130' });
  const card = h('div', { class: 'card', style: 'width:min(640px,94vw);max-height:92vh;overflow:auto;padding:12px 16px' }); m.append(card);
  const close = () => { off(); m.remove(); };
  const off = onIap(() => renderShop(app, card, close));
  m.addEventListener('pointerdown', (e) => { if (e.target === m) close(); });
  document.body.append(m); renderShop(app, card, close);
}

/** Şirket kabuğundaki "Hızlandırma" sekmesi. */
export function boostView(app: App): HTMLElement {
  const host = h('div', { class: 'card', style: 'max-width:640px;margin:8px auto' });
  const off = onIap(() => { if (host.isConnected) renderShop(app, host); else off(); });
  renderShop(app, host); return host;
}

/** Üst başlıktaki ⚡ rozeti: kart sayısı, dokununca mağaza. */
export function boostChip(app: App): HTMLElement {
  return h('button', { class: 'pghelp', 'aria-label': 'Hızlandırma kartları', style: 'width:auto;padding:0 10px;font-weight:700', onclick: () => { press(app); if (app.openTab) app.openTab('hizlandirma'); else openBoostShop(app); } }, `⚡ ${cardsOf(app)}`);
}
