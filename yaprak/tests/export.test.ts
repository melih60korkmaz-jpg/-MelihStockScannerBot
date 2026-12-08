import test from 'node:test';
import assert from 'node:assert/strict';
import { zipStore, crc32, utf8 } from '../src/lib/export/zip.ts';
import { buildEpub } from '../src/lib/export/epub.ts';
import { buildDocx } from '../src/lib/export/docx.ts';
import { buildPdfHtml } from '../src/lib/export/pdfhtml.ts';
import { sniffImage, base64, slug, esc, type ExportBook } from '../src/lib/export/common.ts';

// Tek parça ZIP okuyucu (yalnızca "store"): kendi çıktımızı doğrulamak için
function readZip(z: Uint8Array) {
  const dv = new DataView(z.buffer, z.byteOffset, z.byteLength); const out: { name: string; data: Uint8Array; crcOk: boolean; extra: number }[] = [];
  let p = 0;
  while (dv.getUint32(p, true) === 0x04034b50) {
    const crc = dv.getUint32(p + 14, true), size = dv.getUint32(p + 22, true), nl = dv.getUint16(p + 26, true), el = dv.getUint16(p + 28, true);
    const name = new TextDecoder().decode(z.slice(p + 30, p + 30 + nl)); const data = z.slice(p + 30 + nl + el, p + 30 + nl + el + size);
    out.push({ name, data, crcOk: crc32(data) === crc, extra: el }); p += 30 + nl + el + size;
  }
  return out;
}
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 1, 0x2c, 0, 0, 1, 0xf4, 8, 6, 0, 0, 0]);
const book = (o: Partial<ExportBook> = {}): ExportBook => ({ id: '11111111-2222-3333-4444-555555555555', title: 'Şafak & “Gölge”', author: 'yazar', description: 'Açıklama <b>', language: 'tr', cover: null, date: new Date(Date.UTC(2026, 11, 8, 12, 0, 0)),
  chapters: [{ title: 'Birinci', content: '# Alt başlık\n\nMerhaba **kalın** ve _eğik_ ğüşiöç İI.\n\n> alıntı\n\n* * *\n\n![](https://x.co/a.png)\n\nSon.' }, { title: ' ', content: '' }], ...o });

test('crc32 bilinen değer', () => { assert.equal(crc32(utf8('123456789')), 0xcbf43926); });
test('zip: sıra, CRC ve UTF-8 adlar korunur', () => {
  const f = readZip(zipStore([{ name: 'a.txt', data: utf8('merhaba') }, { name: 'klasör/ş.txt', data: utf8('x') }]));
  assert.deepEqual(f.map((x) => x.name), ['a.txt', 'klasör/ş.txt']); assert.ok(f.every((x) => x.crcOk));
});
test('epub: mimetype ilk ve ekstrasız, gerekli dosyalar var, görsel bloğu atılır', () => {
  const f = readZip(buildEpub(book())); const names = f.map((x) => x.name);
  assert.equal(names[0], 'mimetype'); assert.equal(f[0].extra, 0); assert.equal(new TextDecoder().decode(f[0].data), 'application/epub+zip');
  for (const n of ['META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/nav.xhtml', 'OEBPS/toc.ncx', 'OEBPS/ch1.xhtml', 'OEBPS/ch2.xhtml']) assert.ok(names.includes(n), n);
  assert.ok(f.every((x) => x.crcOk));
  const ch1 = new TextDecoder().decode(f.find((x) => x.name === 'OEBPS/ch1.xhtml')!.data);
  assert.ok(ch1.includes('<strong>kalın</strong>') && ch1.includes('<em>eğik</em>') && ch1.includes('<blockquote>') && ch1.includes('class="sep"') && !ch1.includes('x.co'));
  const opf = new TextDecoder().decode(f.find((x) => x.name === 'OEBPS/content.opf')!.data);
  assert.ok(opf.includes('Şafak &amp; “Gölge”') && opf.includes('<dc:language>tr</dc:language>') && opf.includes('2026-12-08T12:00:00Z'));
});
test('epub: kapak varsa manifest ve görsel dosyası eklenir; çıktı deterministik', () => {
  const c = sniffImage(PNG)!; const a = buildEpub(book({ cover: c })); const b = buildEpub(book({ cover: c }));
  assert.deepEqual(a, b); const names = readZip(a).map((x) => x.name); assert.ok(names.includes('OEBPS/cover.png') && names.includes('OEBPS/cover.xhtml'));
});
test('docx: bölümler, başlık ve kapak ilişkisi', () => {
  const f = readZip(buildDocx(book({ cover: sniffImage(PNG)! }))); const names = f.map((x) => x.name);
  for (const n of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/_rels/document.xml.rels', 'word/media/cover.png']) assert.ok(names.includes(n), n);
  const doc = new TextDecoder().decode(f.find((x) => x.name === 'word/document.xml')!.data);
  assert.ok(doc.includes('Şafak &amp; “Gölge”') && doc.includes('<w:b/>') && doc.includes('w:pageBreakBefore') && doc.includes('rIdCover') && !doc.includes('x.co'));
});
test('pdf html: kapak gömülür, kaçışlar yapılır', () => {
  const h = buildPdfHtml(book({ cover: sniffImage(PNG)! })); assert.ok(h.includes('data:image/png;base64,') && h.includes('Şafak &amp;') && h.includes('Açıklama &lt;b&gt;') && h.includes('page-break-before'));
});
test('yardımcılar: png boyutu, base64, slug, esc', () => {
  const i = sniffImage(PNG)!; assert.equal(i.width, 300); assert.equal(i.height, 500);
  assert.equal(base64(utf8('Man')), 'TWFu'); assert.equal(base64(utf8('Ma')), 'TWE='); assert.equal(base64(utf8('M')), 'TQ==');
  assert.equal(slug('Şafak’ın Gölgesi!'), 'safak-in-golgesi'); assert.equal(esc('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  assert.equal(sniffImage(Uint8Array.from([1, 2, 3])), null);
});
