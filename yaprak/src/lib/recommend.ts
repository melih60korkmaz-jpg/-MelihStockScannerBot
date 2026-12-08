/** Açıklanabilir, kurallı öneri puanlayıcı (saf fonksiyon; test edilebilir). */
export type Cand = { id: string; authorId: string; categoryId: number | null; categoryName?: string | null; tags: string[]; popularity: number };
export type Signals = { categories: Record<number, number>; tags: Record<string, number>; followedAuthors: Set<string>; seen: Set<string>; me: string };
export type Scored = { id: string; score: number; reason: string };

export function rank(cands: Cand[], sig: Signals, limit = 12): Scored[] {
  const out: Scored[] = [];
  for (const c of cands) {
    if (sig.seen.has(c.id) || c.authorId === sig.me) continue;
    let score = 0; const why: { w: number; t: string }[] = [];
    if (sig.followedAuthors.has(c.authorId)) { score += 4; why.push({ w: 4, t: 'Takip ettiğin yazardan' }); }
    const sharedTags = c.tags.filter((t) => sig.tags[t]);
    if (sharedTags.length) { const w = Math.min(3, sharedTags.length) * 2; score += w; why.push({ w, t: `#${sharedTags[0]} etiketini sevdiğin için` }); }
    if (c.categoryId !== null && sig.categories[c.categoryId]) { const w = Math.min(3, sig.categories[c.categoryId]) + 1; score += w; why.push({ w, t: `${c.categoryName ?? 'Bu kategoriyi'} okuduğun için` }); }
    if (score === 0) continue;
    score += Math.log10(1 + Math.max(0, c.popularity)) * 0.5;
    why.sort((a, b) => b.w - a.w);
    out.push({ id: c.id, score, reason: why[0].t });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
