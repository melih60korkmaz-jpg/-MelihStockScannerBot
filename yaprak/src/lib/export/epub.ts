// EPUB 3 üretici (Apple Books, Kindle uygulamaları ve diğer okuyucularla uyumlu, deterministik).
import { zipStore, utf8, type ZipFile } from './zip.ts';
import { esc, isoNoMs, items, type ExportBook, type Item } from './common.ts';

const spanX = (s: { t: string; b?: boolean; i?: boolean }) => { let x = esc(s.t); if (s.i) x = `<em>${x}</em>`; if (s.b) x = `<strong>${x}</strong>`; return x; };
const inline = (it: Item) => it.spans.map(spanX).join('');
function body(it: Item[]): string {
  return it.map((x) => x.type === 'hr' ? '<hr class="sep"/>' : x.type === 'h' ? `<h2>${inline(x)}</h2>` : x.type === 'q' ? `<blockquote><p>${inline(x)}</p></blockquote>` : `<p>${inline(x)}</p>`).join('\n');
}
const page = (title: string, lang: string, inner: string, epubType = '') => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}">
<head><meta charset="utf-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body${epubType ? ` epub:type="${epubType}"` : ''}>
${inner}
</body>
</html>
`;
const CSS = `body { font-family: serif; line-height: 1.5; margin: 5%; }
h1 { text-align: center; margin: 2em 0 1em; font-size: 1.6em; }
h2 { font-size: 1.2em; margin: 1.2em 0 0.6em; }
p { margin: 0; text-indent: 1.2em; text-align: justify; }
h1 + p, h2 + p, hr + p { text-indent: 0; }
blockquote { margin: 1em 1.5em; font-style: italic; }
blockquote p { text-indent: 0; }
hr.sep { border: 0; text-align: center; margin: 1.2em 0; }
hr.sep:after { content: "* * *"; }
.cover { text-align: center; margin: 0; padding: 0; }
.cover img { max-width: 100%; max-height: 100%; }
.title-page { text-align: center; margin-top: 30%; }
.title-page h1 { font-size: 2em; }
.author { font-size: 1.2em; margin-top: 1em; }
.desc { margin-top: 2em; font-style: italic; text-indent: 0; }
nav ol { list-style: none; padding-left: 0; }
`;

export function buildEpub(book: ExportBook): Uint8Array {
  const lang = /^[a-z]{2,3}$/.test(book.language) ? book.language : 'tr';
  const modified = isoNoMs(book.date); const uid = `urn:uuid:${book.id}`;
  const ext = book.cover ? (book.cover.type === 'image/png' ? 'png' : 'jpg') : '';
  const chs = book.chapters.map((c, i) => ({ id: `ch${i + 1}`, file: `ch${i + 1}.xhtml`, title: c.title.trim() || `Bölüm ${i + 1}`, content: c.content }));
  const files: ZipFile[] = [
    { name: 'mimetype', data: utf8('application/epub+zip') },
    { name: 'META-INF/container.xml', data: utf8(`<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>
`) },
    { name: 'OEBPS/style.css', data: utf8(CSS) },
  ];
  if (book.cover) {
    files.push({ name: `OEBPS/cover.${ext}`, data: book.cover.bytes });
    files.push({ name: 'OEBPS/cover.xhtml', data: utf8(page(book.title, lang, `<div class="cover"><img src="cover.${ext}" alt="${esc(book.title)} kapağı"/></div>`, 'cover')) });
  }
  files.push({ name: 'OEBPS/title.xhtml', data: utf8(page(book.title, lang, `<div class="title-page"><h1>${esc(book.title)}</h1><p class="author">${esc(book.author)}</p>${book.description.trim() ? `<p class="desc">${esc(book.description.trim())}</p>` : ''}</div>`, 'titlepage')) });
  files.push({ name: 'OEBPS/nav.xhtml', data: utf8(page('İçindekiler', lang, `<nav epub:type="toc" id="toc"><h1>İçindekiler</h1><ol>\n${chs.map((c) => `<li><a href="${c.file}">${esc(c.title)}</a></li>`).join('\n')}\n</ol></nav>`)) });
  for (const c of chs) files.push({ name: `OEBPS/${c.file}`, data: utf8(page(c.title, lang, `<h1>${esc(c.title)}</h1>\n${body(items(c.content))}`, 'chapter')) });
  files.push({ name: 'OEBPS/toc.ncx', data: utf8(`<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${esc(uid)}"/><meta name="dtb:depth" content="1"/><meta name="dtb:totalPageCount" content="0"/><meta name="dtb:maxPageNumber" content="0"/></head>
<docTitle><text>${esc(book.title)}</text></docTitle><navMap>
${chs.map((c, i) => `<navPoint id="np${i + 1}" playOrder="${i + 1}"><navLabel><text>${esc(c.title)}</text></navLabel><content src="${c.file}"/></navPoint>`).join('\n')}
</navMap></ncx>
`) });
  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
    '<item id="css" href="style.css" media-type="text/css"/>',
    '<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>',
    ...(book.cover ? [`<item id="cover-image" href="cover.${ext}" media-type="${book.cover.type}" properties="cover-image"/>`, '<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>'] : []),
    ...chs.map((c) => `<item id="${c.id}" href="${c.file}" media-type="application/xhtml+xml"/>`),
  ];
  const spine = [...(book.cover ? ['<itemref idref="cover" linear="yes"/>'] : []), '<itemref idref="title"/>', '<itemref idref="nav"/>', ...chs.map((c) => `<itemref idref="${c.id}"/>`)];
  files.splice(2, 0, { name: 'OEBPS/content.opf', data: utf8(`<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="bookid">${esc(uid)}</dc:identifier>
<dc:title>${esc(book.title)}</dc:title>
<dc:creator>${esc(book.author)}</dc:creator>
<dc:language>${lang}</dc:language>
${book.description.trim() ? `<dc:description>${esc(book.description.trim())}</dc:description>\n` : ''}<meta property="dcterms:modified">${modified}</meta>
${book.cover ? '<meta name="cover" content="cover-image"/>\n' : ''}</metadata>
<manifest>
${manifest.join('\n')}
</manifest>
<spine toc="ncx">
${spine.join('\n')}
</spine>
</package>
`) });
  return zipStore(files, book.date);
}
