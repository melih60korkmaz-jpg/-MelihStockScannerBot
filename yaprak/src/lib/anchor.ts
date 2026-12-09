import { type Block, type Range, plain } from './markup.ts';

/** Satır içi yorum bağlantısı: seçilen metin (q) + çevresindeki bağlam; paragraf sırası/konum yalnızca ipucudur. */
export type Anchor = { p: number; q: string; pre: string; suf: string; s: number; e: number };
export type Resolved = { index: number; start: number; end: number };
const CTX = 40; const MAXQ = 300;

export function makeAnchor(block: Block, range: Range): Anchor | null {
  const t = plain(block.text);
  const a = Math.max(0, Math.min(range.start, range.end)); let z = Math.min(t.length, Math.max(range.start, range.end));
  if (z - a > MAXQ) z = a + MAXQ;
  const q = t.slice(a, z);
  if (!q.trim()) return null;
  return { p: block.index, q, pre: t.slice(Math.max(0, a - CTX), a), suf: t.slice(z, z + CTX), s: a, e: z };
}

function overlapSuffix(a: string, b: string): number { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; return n; }
function overlapPrefix(a: string, b: string): number { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; }

/** Metin düzenlense de (paragraf eklendi/silindi/kaydı) alıntıyı bağlamla bulur; bulunamazsa null (yetim). */
export function resolveAnchor(blocks: Block[], an: Anchor): Resolved | null {
  let best: (Resolved & { score: number }) | null = null;
  for (const b of blocks) {
    if (b.type === 'img' || b.type === 'hr') continue;
    const t = plain(b.text);
    let from = 0;
    for (;;) {
      const i = t.indexOf(an.q, from); if (i < 0) break;
      from = i + 1;
      const ctx = overlapSuffix(t.slice(Math.max(0, i - CTX), i), an.pre) + overlapPrefix(t.slice(i + an.q.length, i + an.q.length + CTX), an.suf);
      // Başta/sonda çevresi olmayan alıntıda bağlam kısa kalır; tam eşleşme için bonus
      const full = (an.pre.length === 0 || t.slice(Math.max(0, i - an.pre.length), i) === an.pre) && (an.suf.length === 0 || t.slice(i + an.q.length, i + an.q.length + an.suf.length) === an.suf) ? 20 : 0;
      const prox = -Math.min(10, Math.abs(b.index - an.p) * 0.5) - Math.min(5, Math.abs(i - an.s) / 200);
      const score = ctx + full + prox;
      if (!best || score > best.score) best = { index: b.index, start: i, end: i + an.q.length, score };
    }
  }
  if (!best) return null;
  // Bağlam hiç tutmuyor ve alıntı çok kısaysa (ör. tek kelime) yanlış yere bağlamamak için yetim say
  const t = plain(blocks.find((x) => x.index === best!.index)!.text);
  const ctxHit = overlapSuffix(t.slice(Math.max(0, best.start - CTX), best.start), an.pre) + overlapPrefix(t.slice(best.end, best.end + CTX), an.suf);
  if (an.q.trim().length < 12 && ctxHit < 6 && (an.pre.length + an.suf.length) >= 6) return null;
  return { index: best.index, start: best.start, end: best.end };
}

export function parseAnchor(v: unknown): Anchor | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.q !== 'string' || typeof o.p !== 'number') return null;
  return { p: o.p, q: o.q, pre: typeof o.pre === 'string' ? o.pre : '', suf: typeof o.suf === 'string' ? o.suf : '', s: typeof o.s === 'number' ? o.s : 0, e: typeof o.e === 'number' ? o.e : 0 };
}

export type HlRow = { id: string; para_index: number; quote: string; start_char: number | null; end_char: number | null };
export type BmRow = { id: string; para_index: number; quote: string | null };
export type MarkMoves = { hl: { id: string; para: number; start: number | null; end: number | null }[]; bm: { id: string; para: number }[] };

/** Bölüm düzenlendikten sonra kaymış vurgu/yer imlerini bulur. Yalnızca konumdaki metin kayıtlı alıntıyla uyuşmuyorsa
 *  ve alıntı başka yerde bulunabiliyorsa taşır; bulunamazsa dokunmaz (kayıt ve not korunur). */
export function planMoves(blocks: Block[], hls: HlRow[], bms: BmRow[]): MarkMoves {
  const out: MarkMoves = { hl: [], bm: [] };
  const text = (i: number) => { const b = blocks.find((x) => x.index === i); return b && b.type !== 'img' && b.type !== 'hr' ? plain(b.text) : null; };
  for (const h of hls) {
    if (h.quote.trim().length < 8) continue;
    const t = text(h.para_index);
    if (h.start_char !== null && h.end_char !== null) {
      if (t !== null && t.slice(h.start_char, h.end_char) === h.quote) continue;
      const r = resolveAnchor(blocks, { p: h.para_index, q: h.quote.slice(0, 300), pre: '', suf: '', s: h.start_char, e: h.end_char });
      if (r && h.quote.length <= 300 && (r.index !== h.para_index || r.start !== h.start_char)) out.hl.push({ id: h.id, para: r.index, start: r.start, end: r.end });
    } else {
      if (t !== null && (t === h.quote || t.startsWith(h.quote.slice(0, 120)))) continue;
      const r = resolveAnchor(blocks, { p: h.para_index, q: h.quote.slice(0, 120), pre: '', suf: '', s: 0, e: 0 });
      if (r && r.start === 0 && r.index !== h.para_index) out.hl.push({ id: h.id, para: r.index, start: null, end: null });
    }
  }
  const taken = new Set(bms.map((b) => b.para_index));
  for (const b of bms) {
    if (!b.quote || b.quote.trim().length < 8) continue;
    const t = text(b.para_index);
    if (t !== null && t.startsWith(b.quote)) continue;
    const r = resolveAnchor(blocks, { p: b.para_index, q: b.quote, pre: '', suf: '', s: 0, e: 0 });
    if (r && r.start === 0 && r.index !== b.para_index && !taken.has(r.index)) { out.bm.push({ id: b.id, para: r.index }); taken.add(r.index); }
  }
  return out;
}
