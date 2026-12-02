/**
 * Uygulama içi satın alma köprüsü (yalnızca iOS kabuğunda). Oyun HTML'i WebView içinde çalışır; StoreKit kabuktadır.
 * Web → kabuk: iap-ready, iap-buy, iap-ack.   Kabuk → web: window.__iap.receive({ k: 'products' | 'grant' | 'error' | 'busy' | 'done', ... }).
 * Kart, oyun durumuna eklendikten SONRA iap-ack gönderilir; ack gelmeyen satın alma bir sonraki açılışta yeniden iletilir (kart kaybolmaz).
 */
export interface IapProduct { id: string; cards: number; price: string }
export type IapMsg =
  | { k: 'products'; list: IapProduct[] }
  | { k: 'grant'; txId: string; productId: string; cards: number }
  | { k: 'error'; text: string }
  | { k: 'busy'; on: boolean };
type W = Window & { ReactNativeWebView?: { postMessage(s: string): void }; __NATIVE_SHELL?: string; __iap?: { receive(m: IapMsg): void } };
const w = window as W;

export const iapAvailable = (): boolean => !!w.__NATIVE_SHELL && !!w.ReactNativeWebView;
const post = (m: Record<string, unknown>) => { try { w.ReactNativeWebView?.postMessage(JSON.stringify(m)); } catch { /* yok say */ } };

let products: IapProduct[] = [];
let busy = false;
const subs = new Set<() => void>();
let grantHandler: (txId: string, cards: number) => boolean = () => false;
let errHandler: (text: string) => void = () => {};

export const iapProducts = (): IapProduct[] => products;
export const iapBusy = (): boolean => busy;
export const onIap = (f: () => void) => { subs.add(f); return () => subs.delete(f); };

/** Satın almayı başlat (kabuk StoreKit penceresini açar). */
export function iapBuy(productId: string): void { if (!iapAvailable() || busy) return; busy = true; subs.forEach((f) => f()); post({ t: 'iap-buy', id: productId }); }

/** Kabuğa kuruluş: kart ekleme (grant) ve hata bildirimi geri çağrıları. */
export function initIap(onGrant: (txId: string, cards: number) => boolean, onError: (text: string) => void): void {
  grantHandler = onGrant; errHandler = onError;
  w.__iap = {
    receive(m) {
      if (m.k === 'products') { products = m.list; subs.forEach((f) => f()); }
      else if (m.k === 'busy') { busy = m.on; subs.forEach((f) => f()); }
      else if (m.k === 'error') { busy = false; errHandler(m.text); subs.forEach((f) => f()); }
      else if (m.k === 'grant') {
        const ok = grantHandler(m.txId, m.cards);
        if (ok) { post({ t: 'iap-ack', txId: m.txId }); busy = false; subs.forEach((f) => f()); }
      }
    },
  };
  if (iapAvailable()) post({ t: 'iap-ready' });
}
/** Oyun yüklenince ya da şirket kurulunca bekleyen satın almaları yeniden iste. */
export const iapSync = (): void => { if (iapAvailable()) post({ t: 'iap-ready' }); };
