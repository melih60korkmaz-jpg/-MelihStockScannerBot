/** Bölüm içeriği hafif işaretleme kullanır: "# Başlık", "> alıntı", "* * *" ayraç, "![](url)" görsel, **kalın**, _italik_. */
export type Block = { type: 'p' | 'h' | 'q' | 'hr' | 'img'; text: string; index: number };
export type Span = { t: string; b?: boolean; i?: boolean };

export function parseBlocks(content: string): Block[] {
  const out: Block[] = [];
  const parts = content.replace(/\r/g, '').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean);
  parts.forEach((raw, index) => {
    if (/^(\*\s*){3,}$|^-{3,}$/.test(raw)) out.push({ type: 'hr', text: '', index });
    else if (/^!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)$/.test(raw)) out.push({ type: 'img', text: raw.match(/\((https?:\/\/[^)\s]+)\)/)![1], index });
    else if (raw.startsWith('# ')) out.push({ type: 'h', text: raw.slice(2), index });
    else if (raw.startsWith('> ')) out.push({ type: 'q', text: raw.replace(/^>\s?/gm, ''), index });
    else out.push({ type: 'p', text: raw, index });
  });
  return out;
}

export function parseInline(text: string): Span[] {
  const spans: Span[] = [];
  const re = /(\*\*[^*]+\*\*|_[^_]+_)/g;
  let last = 0; let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) spans.push({ t: text.slice(last, m.index) });
    const tok = m[0];
    spans.push(tok.startsWith('**') ? { t: tok.slice(2, -2), b: true } : { t: tok.slice(1, -1), i: true });
    last = m.index + tok.length;
  }
  if (last < text.length) spans.push({ t: text.slice(last) });
  return spans;
}

export function plain(text: string): string { return parseInline(text).map((s) => s.t).join(''); }

/** Sayfa modu için: blokları yaklaşık satır sayısına göre sayfalara böler (uzun paragraflar kelime sınırından bölünür). */
export function paginate(blocks: Block[], linesPerPage: number, charsPerLine: number): Block[][] {
  const pages: Block[][] = []; let cur: Block[] = []; let used = 0;
  const cost = (b: Block) => (b.type === 'img' ? 10 : b.type === 'hr' ? 2 : Math.ceil(plain(b.text).length / charsPerLine) + 1);
  const flush = () => { if (cur.length) pages.push(cur); cur = []; used = 0; };
  for (const b of blocks) {
    let c = cost(b);
    if (c <= linesPerPage - used) { cur.push(b); used += c; continue; }
    if (b.type === 'p' && c > linesPerPage) {
      let rest = b.text;
      while (rest.length) {
        const room = Math.max(2, linesPerPage - used - 1) * charsPerLine;
        if (rest.length <= room) { cur.push({ ...b, text: rest }); used += Math.ceil(rest.length / charsPerLine) + 1; rest = ''; break; }
        let cut = rest.lastIndexOf(' ', room); if (cut < room * 0.5) cut = room;
        cur.push({ ...b, text: rest.slice(0, cut) }); rest = rest.slice(cut).trimStart(); flush();
      }
      continue;
    }
    flush(); cur.push(b); used = Math.min(c, linesPerPage);
  }
  flush();
  return pages.length ? pages : [[]];
}
