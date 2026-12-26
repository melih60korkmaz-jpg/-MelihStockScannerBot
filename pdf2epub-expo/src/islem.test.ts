// Calistir: node --experimental-strip-types --test src/islem.test.ts   (gercek SQLite: node:sqlite)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { decodeBase64 } from './bridge.ts';
import { encodeBase64, IslemDeposu, type Db, type Kaynak } from './islem.ts';

export function kur(yol = ':memory:', dosyalar = new Map<string, Uint8Array>()) {
  const d = new DatabaseSync(yol);
  const db: Db = { async execAsync(s) { d.exec(s); }, async runAsync(s, ...p) { return d.prepare(s).run(...p); }, async getFirstAsync(s, ...p) { return (d.prepare(s).get(...p) ?? null) as never; }, async getAllAsync(s, ...p) { return d.prepare(s).all(...p) as never; } };
  let P: Uint8Array[] = [];
  const k: Kaynak = { async basla() { P = []; }, async yaz(b) { P.push(b); }, async bitir(id) { dosyalar.set(id, Buffer.concat(P)); return 'file:///' + id; }, async boyut(id) { return dosyalar.get(id)?.length ?? -1; }, async oku(id, o, n) { return dosyalar.get(id)!.subarray(o, o + n); }, async sil(id) { dosyalar.delete(id); } };
  let t = 1; return { depo: new IslemDeposu(db, k, decodeBase64, () => t++), d, dosyalar };
}
const PDF = Buffer.from(Array.from({ length: 1000 }, (_, i) => (i * 7) & 255)), IS = 's1-abc-1';
const yukle = async (x: IslemDeposu, is = IS) => { await x.handle({ t: 'is-basla', is, ad: 'Kitap.pdf', boyut: 1000, ayar: '{}' }); await x.handle({ t: 'is-pdf-basla', is, boyut: 1000 }); for (let o = 0; o < 1000; o += 384) await x.handle({ t: 'is-pdf-parca', is, b64: PDF.subarray(o, o + 384).toString('base64') }); await x.handle({ t: 'is-pdf-bitir', is }); };

test('base64 yazma', () => { for (let n = 0; n < 200; n++) { const b = Uint8Array.from({ length: n }, (_, i) => (i * 31 + n) & 255); assert.equal(encodeBase64(b), Buffer.from(b).toString('base64')); } });

test('coken is: okunan sayfalar ve PDF durur, ayni sayfa iki kez yazilmaz', async () => {
  const { depo } = kur(); await depo.kur(); await depo.kur(); await yukle(depo);
  await depo.handle({ t: 'is-sayfa', is: IS, n: 3, metin: 'ğüşıöç â' }); await depo.handle({ t: 'is-sayfa', is: IS, n: 3, metin: 'baska' }); await depo.handle({ t: 'is-sayfa', is: IS, n: 4, metin: 'x', guven: 91.5, ms: 1200 });
  await depo.handle({ t: 'is-durum', is: IS, durum: 'suruyor', toplam: 10 }); await depo.arkaplan(true); await depo.coktu();
  const [x] = await depo.liste() as Record<string, unknown>[]; assert.equal(x.okunan, 2); assert.equal(x.pdf, true); assert.equal(x.cokme, 1); assert.equal(x.durum, 'yarim'); assert.equal(x.toplam, 10); assert.equal(x.son, 4);
  assert.equal(await depo.handle({ t: 'is-sayfa-al', is: IS, n: 3 }), 'ğüşıöç â');
  let s = ''; for (let o = 0; o < 1000; o += 384) s += Buffer.from(await depo.handle({ t: 'is-pdf-oku', is: IS, off: o, len: 384 }) as string, 'base64').toString('latin1'); assert.equal(s, PDF.toString('latin1'));
  assert.deepEqual(await depo.handle({ t: 'is-basla', is: IS, ad: 'Kitap.pdf', boyut: 1000 }), { pdf: true, cokme: 1 });
});

test('bitince PDF kopyasi silinir, okumalar kalir; eski isler budanir', async () => {
  const { depo, dosyalar } = kur(); await depo.kur(); await yukle(depo); await depo.handle({ t: 'is-sayfa', is: IS, n: 1, metin: 'a' }); await depo.handle({ t: 'is-durum', is: IS, durum: 'bitti', toplam: 1 });
  assert.equal(dosyalar.size, 0); assert.deepEqual(await depo.liste(), []); assert.equal(await depo.handle({ t: 'is-sayfa-al', is: IS, n: 1 }), 'a');
  for (let k = 0; k < 20; k++) { const is = 's1-yeni-' + k; await depo.handle({ t: 'is-basla', is, ad: 'x', boyut: 1 }); await depo.handle({ t: 'is-durum', is, durum: 'bitti' }); }
  assert.equal(await depo.handle({ t: 'is-sayfa-al', is: IS, n: 1 }), null);
});

test('eksik PDF kopyasi kabul edilmez; gecersiz kimlik reddedilir', async () => {
  const { depo, dosyalar } = kur(); await depo.kur(); await depo.handle({ t: 'is-basla', is: IS, ad: 'x', boyut: 1000 }); await depo.handle({ t: 'is-pdf-basla', is: IS, boyut: 1000 }); await depo.handle({ t: 'is-pdf-parca', is: IS, b64: 'AAAA' });
  await assert.rejects(depo.handle({ t: 'is-pdf-bitir', is: IS }), /eksik/); assert.equal(dosyalar.size, 0); await assert.rejects(depo.handle({ t: 'is-sil', is: '../x' }), /Gecersiz/);
});
