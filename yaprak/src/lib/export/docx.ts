// DOCX (Office Open XML) üretici: kapak, başlık, içindekiler, bölümler; Word, Pages ve Google Docs ile açılır.
import { zipStore, utf8, type ZipFile } from './zip.ts';
import { esc, isoNoMs, items, type ExportBook } from './common.ts';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const run = (t: string, o: { b?: boolean; i?: boolean } = {}) => `<w:r>${o.b || o.i ? `<w:rPr>${o.b ? '<w:b/>' : ''}${o.i ? '<w:i/>' : ''}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
const para = (inner: string, style?: string, extra = '') => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}</w:pPr>${inner}</w:p>`;
const pageBreak = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

export function buildDocx(book: ExportBook): Uint8Array {
  const ext = book.cover ? (book.cover.type === 'image/png' ? 'png' : 'jpeg') : '';
  const out: string[] = [];
  if (book.cover) {
    const maxW = 4320000, maxH = 6480000; const k = Math.min(maxW / Math.max(1, book.cover.width), maxH / Math.max(1, book.cover.height));
    const cx = Math.round(book.cover.width * k), cy = Math.round(book.cover.height * k);
    out.push(`<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Kapak" descr="${esc(book.title)} kapağı"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="cover.${ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdCover"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
    out.push(pageBreak);
  }
  out.push(para(run(book.title), 'Title'), para(run(book.author), 'Subtitle'));
  if (book.description.trim()) out.push(para(run(book.description.trim(), { i: true }), 'Description'));
  out.push(pageBreak, para(run('İçindekiler'), 'Heading1'));
  book.chapters.forEach((c, i) => out.push(para(run(`${i + 1}. ${c.title.trim() || `Bölüm ${i + 1}`}`), 'TocLine')));
  book.chapters.forEach((c, i) => {
    out.push(para(run(c.title.trim() || `Bölüm ${i + 1}`), 'Heading1', '<w:pageBreakBefore/>'));
    for (const it of items(c.content)) {
      if (it.type === 'hr') out.push(para(run('* * *'), 'Separator'));
      else if (it.type === 'h') out.push(para(it.spans.map((s) => run(s.t, { b: true, i: s.i })).join(''), 'Heading2'));
      else out.push(para(it.spans.map((s) => run(s.t, s)).join(''), it.type === 'q' ? 'Quote' : 'BodyText'));
    }
  });
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${NS}><w:body>
${out.join('\n')}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>
</w:body></w:document>
`;
  const style = (id: string, name: string, ppr: string, rpr = '', based = 'Normal') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="${based}"/><w:qFormat/><w:pPr>${ppr}</w:pPr>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}</w:style>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:eastAsia="Georgia" w:cs="Georgia"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="tr-TR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
${style('Title', 'Title', '<w:spacing w:before="3600" w:after="240"/><w:jc w:val="center"/>', '<w:b/><w:sz w:val="56"/><w:szCs w:val="56"/>')}
${style('Subtitle', 'Subtitle', '<w:spacing w:after="480"/><w:jc w:val="center"/>', '<w:sz w:val="32"/><w:szCs w:val="32"/>')}
${style('Description', 'Description', '<w:spacing w:before="480"/><w:jc w:val="center"/>')}
${style('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="480" w:after="360"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="36"/><w:szCs w:val="36"/>')}
${style('Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="360" w:after="200"/><w:outlineLvl w:val="1"/>', '<w:b/><w:sz w:val="28"/><w:szCs w:val="28"/>')}
${style('BodyText', 'Body Text', '<w:spacing w:after="0" w:line="360" w:lineRule="auto"/><w:ind w:firstLine="425"/><w:jc w:val="both"/>')}
${style('Quote', 'Quote', '<w:spacing w:before="200" w:after="200"/><w:ind w:left="720" w:right="720"/>', '<w:i/>')}
${style('Separator', 'Separator', '<w:spacing w:before="240" w:after="240"/><w:jc w:val="center"/>')}
${style('TocLine', 'Toc Line', '<w:spacing w:after="80"/>')}
</w:styles>
`;
  const files: ZipFile[] = [
    { name: '[Content_Types].xml', data: utf8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${book.cover ? `<Default Extension="${ext}" ContentType="${book.cover.type}"/>` : ''}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>
`) },
    { name: '_rels/.rels', data: utf8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>
`) },
    { name: 'docProps/core.xml', data: utf8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(book.title)}</dc:title><dc:creator>${esc(book.author)}</dc:creator><dc:language>${esc(book.language)}</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">${isoNoMs(book.date)}</dcterms:created></cp:coreProperties>
`) },
    { name: 'word/_rels/document.xml.rels', data: utf8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${book.cover ? `<Relationship Id="rIdCover" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/cover.${ext}"/>` : ''}</Relationships>
`) },
    { name: 'word/document.xml', data: utf8(document) },
    { name: 'word/styles.xml', data: utf8(styles) },
  ];
  if (book.cover) files.push({ name: `word/media/cover.${ext}`, data: book.cover.bytes });
  return zipStore(files, book.date);
}
