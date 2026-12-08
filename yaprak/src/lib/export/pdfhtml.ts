// PDF için HTML (expo-print ile PDF'e çevrilir): kapak sayfası, künye, içindekiler, her bölüm yeni sayfada.
import { base64, esc, items, type ExportBook } from './common.ts';

export function buildPdfHtml(book: ExportBook): string {
  const inline = (spans: { t: string; b?: boolean; i?: boolean }[]) => spans.map((s) => { let x = esc(s.t); if (s.i) x = `<em>${x}</em>`; if (s.b) x = `<strong>${x}</strong>`; return x; }).join('');
  const chs = book.chapters.map((c, i) => ({ title: c.title.trim() || `Bölüm ${i + 1}`, it: items(c.content) }));
  return `<!DOCTYPE html><html lang="${esc(book.language)}"><head><meta charset="utf-8"/><title>${esc(book.title)}</title><style>
@page { size: A5; margin: 18mm 16mm; }
body { font-family: Georgia, 'Times New Roman', serif; font-size: 11.5pt; line-height: 1.55; color: #202923; }
.pg { page-break-after: always; }
.cover { text-align: center; } .cover img { max-width: 100%; max-height: 230mm; }
.title { text-align: center; margin-top: 35%; } .title h1 { font-size: 26pt; margin: 0 0 10pt; } .title .a { font-size: 14pt; } .title .d { margin-top: 24pt; font-style: italic; font-size: 10.5pt; }
h2.ch { text-align: center; font-size: 17pt; margin: 14pt 0 18pt; page-break-before: always; }
h3 { font-size: 13pt; margin: 16pt 0 8pt; }
p { margin: 0; text-indent: 1.2em; text-align: justify; } h2 + p, h3 + p, .sep + p { text-indent: 0; }
blockquote { margin: 10pt 18pt; font-style: italic; } blockquote p { text-indent: 0; }
.sep { text-align: center; margin: 12pt 0; }
ol.toc { list-style: none; padding: 0; } ol.toc li { margin: 4pt 0; }
</style></head><body>
${book.cover ? `<div class="cover pg"><img src="data:${book.cover.type};base64,${base64(book.cover.bytes)}"/></div>` : ''}
<div class="title pg"><h1>${esc(book.title)}</h1><div class="a">${esc(book.author)}</div>${book.description.trim() ? `<div class="d">${esc(book.description.trim())}</div>` : ''}</div>
<div class="pg"><h3 style="text-align:center">İçindekiler</h3><ol class="toc">${chs.map((c, i) => `<li>${i + 1}. ${esc(c.title)}</li>`).join('')}</ol></div>
${chs.map((c) => `<h2 class="ch">${esc(c.title)}</h2>\n${c.it.map((x) => x.type === 'hr' ? '<div class="sep">* * *</div>' : x.type === 'h' ? `<h3>${inline(x.spans)}</h3>` : x.type === 'q' ? `<blockquote><p>${inline(x.spans)}</p></blockquote>` : `<p>${inline(x.spans)}</p>`).join('\n')}`).join('\n')}
</body></html>`;
}
