// Dışa aktarma çıktılarını örnek kitapla üretir (dış doğrulayıcılarla denetlemek için). Kullanım: node --experimental-strip-types scripts/export_sample.ts <çıktı klasörü> [kapak.png|jpg]
import { readFileSync, writeFileSync } from 'node:fs';
import { buildEpub } from '../src/lib/export/epub.ts';
import { buildDocx } from '../src/lib/export/docx.ts';
import { buildPdfHtml } from '../src/lib/export/pdfhtml.ts';
import { sniffImage } from '../src/lib/export/common.ts';

const dir = process.argv[2]; const cover = process.argv[3] ? sniffImage(new Uint8Array(readFileSync(process.argv[3]))) : null;
const para = (n: number) => Array.from({ length: n }, (_, i) => `Bu, ${i + 1}. paragraf: “Şafak sökerken ığdır’ın ötesinde ÇĞİÖŞÜ çğıöşü karakterleri **kalın** ve _eğik_ biçimde yazılır; satır sonu ve uzun cümleler düzgün kırılmalıdır.`).join('\n\n');
const book = { id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', title: 'Gölgelerin Şafağı', author: 'Ayşe Yazar', description: 'Bir özgün roman denemesi: kısa açıklama.', language: 'tr', cover,
  chapters: [{ title: 'Başlangıç', content: `${para(6)}\n\n> Bir alıntı cümlesi.\n\n* * *\n\n# Alt başlık\n\n${para(3)}` }, { title: 'İkinci Bölüm: “Dönüm”', content: para(8) }, { title: 'Final', content: para(4) }], date: new Date(Date.UTC(2026, 11, 8, 12)) };
writeFileSync(`${dir}/sample.epub`, buildEpub(book)); writeFileSync(`${dir}/sample.docx`, buildDocx(book)); writeFileSync(`${dir}/sample.html`, buildPdfHtml(book));
console.log('ok');
