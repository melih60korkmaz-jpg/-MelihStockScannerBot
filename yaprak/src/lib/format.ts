export function compact(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace('.0', '') + ' Mn';
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace('.0', '') + ' B';
  return String(n);
}
export function countWords(text: string): number {
  const t = text.trim();
  return t === '' ? 0 : t.split(/\s+/).length;
}
export function dateTR(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
}
/** Kullanıcı adı: küçük harf, rakam, alt çizgi; 3-24 karakter. */
export function validUsername(u: string): boolean { return /^[a-z0-9_]{3,24}$/.test(u); }
export function ageFromBirth(iso: string, now = new Date()): number {
  const b = new Date(iso);
  let a = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) a--;
  return a;
}
/** Arama terimini ilike için güvenli hale getirir (PostgREST filtre ayırıcılarını temizler). */
export function safeTerm(q: string): string { return q.replace(/[%_,()*\\]/g, ' ').trim(); }
