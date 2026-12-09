/** Bölüm içeriği hafif işaretleme kullanır: paragraf başında "~o " (ortala) / "~s " (sağa), "# Başlık", "> alıntı", "* * *" ayraç, "![](url)" görsel, **kalın**, _italik_. */
export type Block = { type: 'p' | 'h' | 'q' | 'hr' | 'img'; text: string; index: number; rawStart?: number; align?: 'center' | 'right' };
export type Span = { t: string; b?: boolean; i?: boolean; h?: boolean; c?: boolean };
export type Range = { start: number; end: number };

export function parseBlocks(content: string): Block[] {
  const out: Block[] = [];
  const parts = content.replace(/\r/g, '').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean);
  parts.forEach((rawIn, index) => {
    let raw = rawIn; let align: Block['align'];
    const am = raw.match(/^~([os]) /); if (am) { align = am[1] === 'o' ? 'center' : 'right'; raw = raw.slice(3); }
    if (/^(\*\s*){3,}$|^-{3,}$/.test(raw)) out.push({ type: 'hr', text: '', index });
    else if (/^!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)$/.test(raw)) out.push({ type: 'img', text: raw.match(/\((https?:\/\/[^)\s]+)\)/)![1], index });
    else if (raw.startsWith('# ')) out.push({ type: 'h', text: raw.slice(2), index, align });
    else if (raw.startsWith('> ')) out.push({ type: 'q', text: raw.replace(/^>\s?/gm, ''), index, align });
    else out.push({ type: 'p', text: raw, index, align });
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

/** Düz metin (işaretlemesiz) koordinatlarındaki vurgu aralıklarını span'lara uygular. */
export function applyRanges(spans: Span[], ranges: Range[], key: 'h' | 'c' = 'h'): Span[] {
  if (!ranges.length) return spans;
  const out: Span[] = []; let pos = 0;
  for (const sp of spans) {
    const a = pos, z = pos + sp.t.length; pos = z;
    const cuts = new Set<number>([a, z]);
    for (const r of ranges) { if (r.start > a && r.start < z) cuts.add(r.start); if (r.end > a && r.end < z) cuts.add(r.end); }
    const pts = [...cuts].sort((x, y) => x - y);
    for (let i = 0; i < pts.length - 1; i++) {
      const s0 = pts[i], e0 = pts[i + 1];
      if (e0 <= s0) continue;
      out.push({ ...sp, t: sp.t.slice(s0 - a, e0 - a), [key]: ranges.some((r) => r.start <= s0 && r.end >= e0) || sp[key] || undefined });
    }
  }
  return out;
}

/** Düz metni dokunulabilir kelime/boşluk parçalarına böler (kelime seçici için). */
export function tokenize(text: string): { t: string; start: number; end: number; word: boolean }[] {
  const out: { t: string; start: number; end: number; word: boolean }[] = [];
  const re = /(\s+)|([^\s]+)/g; let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ t: m[0], start: m.index, end: m.index + m[0].length, word: !!m[2] });
  return out;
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
      let rest = b.text; let consumed = 0;
      while (rest.length) {
        const room = Math.max(2, linesPerPage - used - 1) * charsPerLine;
        if (rest.length <= room) { cur.push({ ...b, text: rest, rawStart: consumed }); used += Math.ceil(rest.length / charsPerLine) + 1; rest = ''; break; }
        let cut = rest.lastIndexOf(' ', room); if (cut < room * 0.5) cut = room;
        cur.push({ ...b, text: rest.slice(0, cut), rawStart: consumed }); const after = rest.slice(cut); const next = after.trimStart(); consumed += cut + (after.length - next.length); rest = next; flush();
      }
      continue;
    }
    flush(); cur.push(b); used = Math.min(c, linesPerPage);
  }
  flush();
  return pages.length ? pages : [[]];
}
