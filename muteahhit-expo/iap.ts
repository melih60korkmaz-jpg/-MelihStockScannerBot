/**
 * Müteahhit — uygulama içi satın alma (StoreKit 2, expo-iap). Üç tüketilebilir "Hızlandırma Kartı" paketi.
 * Güvenlik/dayanıklılık: işlem, oyun kartı kayda ekleyip "iap-ack" gönderene kadar bitirilmez (finishTransaction);
 * oyun kapanırsa Apple işlemi yeniden iletir, kart kaybolmaz. Aynı işlem iki kez eklenmez (oyun tarafında txId kontrolü).
 */
export const PACKS: Record<string, number> = { muteahhit_boost_5: 5, muteahhit_boost_15: 15, muteahhit_boost_40: 40 };
export const SKUS = Object.keys(PACKS);

type Send = (m: Record<string, unknown>) => void;
/* eslint-disable @typescript-eslint/no-explicit-any */
let IAP: any = null;
try { IAP = require('expo-iap'); } catch { IAP = null; } // Expo Go'da yerel modül yok: sessizce devre dışı

export function createIap(send: Send) {
  const pending = new Map<string, any>(); // txId -> purchase (ack bekleyen)
  let started = false;
  const subs: { remove(): void }[] = [];

  const push = (p: any) => {
    const productId = String(p.productId ?? p.id ?? ''), cards = PACKS[productId];
    const txId = String(p.transactionId ?? p.id ?? '');
    if (!cards || !txId) return;
    pending.set(txId, p);
    send({ k: 'grant', txId, productId, cards });
  };

  async function start() {
    if (!IAP || started) return;
    started = true;
    try {
      await IAP.initConnection();
      subs.push(IAP.purchaseUpdatedListener((p: any) => push(p)));
      subs.push(IAP.purchaseErrorListener((e: any) => {
        const cancelled = e?.code === 'user-cancelled' || e?.code === IAP.ErrorCode?.UserCancelled;
        send({ k: 'busy', on: false });
        if (!cancelled) send({ k: 'error', text: 'Satın alma tamamlanamadı. Lütfen tekrar dene.' });
      }));
      const list: any[] = (await IAP.fetchProducts({ skus: SKUS, type: 'in-app' })) ?? [];
      send({ k: 'products', list: list.map((p) => ({ id: String(p.id ?? p.productId), cards: PACKS[String(p.id ?? p.productId)] ?? 0, price: String(p.displayPrice ?? '') })).filter((p) => p.cards > 0).sort((a, b) => a.cards - b.cards) });
    } catch {
      started = false;
      send({ k: 'error', text: 'Mağazaya ulaşılamadı.' });
    }
  }

  return {
    /** Oyun açıldı / şirket yüklendi: bağlantıyı kur, ürünleri gönder, ack bekleyen işlemleri yeniden ilet. */
    async ready() { await start(); for (const p of pending.values()) push(p); },
    async buy(id: string) {
      if (!IAP) { send({ k: 'error', text: 'Satın alma bu sürümde kullanılamıyor.' }); return; }
      if (!PACKS[id]) return;
      await start();
      try { await IAP.requestPurchase({ request: { apple: { sku: id, quantity: 1 } }, type: 'in-app' }); }
      catch (e: any) { send({ k: 'busy', on: false }); if (e?.code !== 'user-cancelled') send({ k: 'error', text: 'Satın alma başlatılamadı.' }); }
    },
    /** Oyun kartı kayda ekledi: işlemi bitir. */
    async ack(txId: string) {
      const p = pending.get(txId); if (!p) return;
      try { await IAP.finishTransaction({ purchase: p, isConsumable: true }); } catch { /* zaten bitmiş */ }
      pending.delete(txId);
    },
    dispose() { subs.forEach((s) => s.remove()); },
  };
}
