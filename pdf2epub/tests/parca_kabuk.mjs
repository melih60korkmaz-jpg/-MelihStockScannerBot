// Telefondaki kabugun yerine gecer: ayri parcalari (OCR, genis sozluk) uygulamadaki ayni kodla (src/parca.ts) verir. ist: istenen parcalar.
import fs from 'node:fs'; import { ParcaDeposu } from '../../pdf2epub-expo/src/parca.ts';
export const parcaDeposu = () => new ParcaDeposu(async ad => fs.readFileSync(new URL(`../../pdf2epub-expo/assets/parca/${ad}.b64`, import.meta.url), 'utf8'));
export async function parcaKabuk(pg, ist = new Set()) {
  const D = parcaDeposu();
  await pg.exposeFunction('__gonder', async s => { const m = JSON.parse(s); if (m.id === undefined) return; let a; try { if (m.t !== 'parca') throw new Error('Kayit yok'); ist.add(m.ad); a = [m.id, true, '', await D.handle(m)]; } catch (e) { a = [m.id, false, String(e.message), null]; } await pg.evaluate(x => window.__nativeAck(...x), a).catch(() => {}); });
  await pg.addInitScript(() => { window.ReactNativeWebView = { postMessage: s => window.__gonder(s) }; });
  return ist;
}
