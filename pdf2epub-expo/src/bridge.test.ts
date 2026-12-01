// Calistir: node --experimental-strip-types --test src/bridge.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeBase64, safeFileName, SaveSession, type Sink } from './bridge.ts';

test('base64 cozumleme node ile ayni sonucu verir (her uzunluk, dolgulu/dolgusuz)', () => {
  for (let n = 0; n < 300; n++) {
    const src = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255);
    const b64 = Buffer.from(src).toString('base64');
    assert.deepEqual(Buffer.from(decodeBase64(b64)), Buffer.from(src), `n=${n}`);
    assert.deepEqual(Buffer.from(decodeBase64(b64.replace(/=+$/, ''))), Buffer.from(src), `dolgusuz n=${n}`);
  }
  assert.throws(() => decodeBase64('abc$'));
});

test('dosya adi guvenli hale gelir, Turkce harfler korunur', () => {
  assert.equal(safeFileName('Çok Güzel Kitap (1) ğüşıİ.epub'), 'Çok Güzel Kitap (1) ğüşıİ.epub');
  assert.equal(safeFileName('../../etc/passwd'), 'etc passwd.epub');
  assert.equal(safeFileName('a/b\\c:d*e?f"g<h>i|j'), 'a b c d e f g h i j.epub');
  assert.equal(safeFileName('  '), 'kitap.epub');
  assert.equal(safeFileName(undefined), 'kitap.epub');
  assert.equal(safeFileName('...gizli'), 'gizli.epub');
  assert.equal(safeFileName('x'.repeat(500)).length, 125);
  assert.equal(safeFileName('kitap.EPUB'), 'kitap.epub');
});

function memSink() {
  const s = { name: '', parts: [] as Uint8Array[], aborted: 0, ended: 0 };
  const sink: Sink = {
    async begin(n) { s.name = n; s.parts = []; },
    async write(b) { s.parts.push(b); },
    async end() { s.ended++; return 'file:///x/' + s.name; },
    async abort() { s.aborted++; },
  };
  return { s, sink };
}

test('oturum: begin -> chunk* -> end dogru birlestirir ve onDone cagrilir', async () => {
  const { s, sink } = memSink(); let done: [string, string] | null = null;
  const ses = new SaveSession(sink, async (u, n) => { done = [u, n]; });
  const data = Buffer.from(Array.from({ length: 1000 }, (_, i) => i & 255));
  await ses.handle({ t: 'save-begin', name: 'k.epub' });
  for (let o = 0; o < data.length; o += 384) await ses.handle({ t: 'save-chunk', b64: data.subarray(o, o + 384).toString('base64') });
  await ses.handle({ t: 'save-end', size: data.length });
  assert.deepEqual(Buffer.concat(s.parts), data);
  assert.deepEqual(done, ['file:///x/k.epub', 'k.epub']);
});

test('oturum: eksik boyut, baslamadan chunk ve bilinmeyen mesaj hata verir', async () => {
  const { s, sink } = memSink();
  const ses = new SaveSession(sink, async () => {});
  await assert.rejects(ses.handle({ t: 'save-chunk', b64: 'AAAA' }), /baslatilmadi/);
  await assert.rejects(ses.handle({ t: 'nope' }), /Bilinmeyen/);
  await ses.handle({ t: 'save-begin', name: 'a' });
  await ses.handle({ t: 'save-chunk', b64: 'AAAA' });
  await assert.rejects(ses.handle({ t: 'save-end', size: 999 }), /eksik/);
  assert.equal(s.aborted, 1);
  await assert.rejects(ses.handle({ t: 'save-chunk', b64: 'AAAA' }), /baslatilmadi/);
});

test('oturum: yazma hatasinda yarim dosya iptal edilir', async () => {
  const { s, sink } = memSink();
  const bad: Sink = { ...sink, async write() { throw new Error('disk dolu'); } };
  const ses = new SaveSession(bad, async () => {});
  await ses.handle({ t: 'save-begin', name: 'a' });
  await assert.rejects(ses.handle({ t: 'save-chunk', b64: 'AAAA' }), /disk dolu/);
  assert.equal(s.aborted, 1);
  await assert.rejects(ses.handle({ t: 'save-end' }), /baslatilmadi/);
});

test('oturum: yarim kalan kayit uzerine yenisi baslarsa eskisi iptal edilir; onDone hatasi yayilir', async () => {
  const { s, sink } = memSink();
  const ses = new SaveSession(sink, async () => { throw new Error('paylasim yok'); });
  await ses.handle({ t: 'save-begin', name: 'a' });
  await ses.handle({ t: 'save-begin', name: 'b' });
  assert.equal(s.aborted, 1);
  await assert.rejects(ses.handle({ t: 'save-end' }), /paylasim yok/);
});
