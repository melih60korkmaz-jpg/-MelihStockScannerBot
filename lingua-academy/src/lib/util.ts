export const shuffle = <T,>(a: T[]): T[] => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
export const pick = <T,>(a: T[], n: number): T[] => shuffle(a).slice(0, n);
export const uniq = <T,>(a: T[]): T[] => Array.from(new Set(a));
export const dayKey = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (d: Date, n: number): Date => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const cn = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(' ');
export const norm = (s: string): string => s.toLowerCase().normalize('NFC').replace(/ß/g, 'ss').replace(/[.,!?;:"“”„'’()¿¡\-–]/g, ' ').replace(/\s+/g, ' ').trim();
export const normLoose = (s: string): string => norm(s).replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
export function lev(a: string, b: string): number {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
export const similarity = (a: string, b: string): number => { const x = normLoose(a), y = normLoose(b); const L = Math.max(x.length, y.length); return L ? 1 - lev(x, y) / L : 1; };
export const fmtDur = (sec: number): string => { const m = Math.floor(sec / 60); return m >= 60 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : m > 0 ? `${m} dk` : `${Math.round(sec)} sn`; };
export const trLower = (s: string) => s.toLocaleLowerCase('tr');
