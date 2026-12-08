// Yazarın kitabını düz metin olarak yedeklemesi için (saf fonksiyon, test edilebilir).
export type MsChapter = { position: number; title: string; content: string; status?: string };

export function buildManuscript(book: { title: string; description?: string | null }, chapters: MsChapter[], includeDrafts = true): string {
  const list = [...chapters].filter((c) => includeDrafts || c.status === 'published').sort((a, b) => a.position - b.position);
  const out: string[] = [book.title.trim() || 'Adsız kitap'];
  if (book.description?.trim()) out.push('', book.description.trim());
  for (const c of list) {
    out.push('', '='.repeat(24), `${c.position}. ${c.title.trim() || 'Adsız bölüm'}${c.status && c.status !== 'published' ? ' (taslak)' : ''}`, '='.repeat(24), '', (c.content ?? '').replace(/\r\n/g, '\n').trim());
  }
  return out.join('\n') + '\n';
}
