// Zaman çizelgesi mantığı (saf fonksiyonlar). Sonuçlar KESİN HÜKÜM değil, yazara "inceleme önerisi"dir.
export type TEvent = { id: string; title: string; day_index: number; start_min: number | null; end_min: number | null; place: string; character_ids: string[]; after_id: string | null };
export type Conflict = { kind: 'overlap' | 'same_day' | 'order'; characterId: string | null; a: TEvent; b: TEvent; note: string };

const norm = (s: string) => s.trim().toLocaleLowerCase('tr-TR');
const startOf = (e: TEvent) => e.day_index * 1440 + (e.start_min ?? 0);
export const sortEvents = <T extends TEvent>(list: T[]): T[] => [...list].sort((x, y) => startOf(x) - startOf(y) || x.title.localeCompare(y.title, 'tr'));
export const fmtMin = (m: number | null) => (m == null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
/** "HH:MM" → dakika; boş → null; geçersiz → undefined */
export function parseHM(s: string): number | null | undefined {
  const t = s.trim(); if (!t) return null;
  const m = t.match(/^(\d{1,2}):(\d{2})$/); if (!m) return undefined;
  const h = +m[1], mi = +m[2]; return h > 23 || mi > 59 ? undefined : h * 60 + mi;
}

export function findConflicts(events: TEvent[]): Conflict[] {
  const out: Conflict[] = [];
  const byId = new Map(events.map((e) => [e.id, e]));
  // 1) Aynı karakter, aynı gün, farklı mekân
  for (let i = 0; i < events.length; i++) for (let j = i + 1; j < events.length; j++) {
    const a = events[i], b = events[j];
    if (a.day_index !== b.day_index) continue;
    if (!a.place.trim() || !b.place.trim() || norm(a.place) === norm(b.place)) continue;
    const shared = a.character_ids.filter((c) => b.character_ids.includes(c));
    if (!shared.length) continue;
    const timed = a.start_min != null && b.start_min != null;
    const aEnd = a.end_min != null && a.end_min >= (a.start_min ?? 0) ? a.end_min : (a.start_min ?? 0);
    const bEnd = b.end_min != null && b.end_min >= (b.start_min ?? 0) ? b.end_min : (b.start_min ?? 0);
    const overlap = timed && (a.start_min! <= bEnd && b.start_min! <= aEnd);
    for (const c of shared) out.push(overlap
      ? { kind: 'overlap', characterId: c, a, b, note: `Aynı saatlerde iki farklı mekânda görünüyor: “${a.place}” ve “${b.place}”. Aynı anda iki yerde olması amaçlı değilse gözden geçir.` }
      : { kind: 'same_day', characterId: c, a, b, note: timed ? `Aynı gün “${a.place}” ve “${b.place}” mekânlarında; aradaki yolculuk süresi yeterli mi, kontrol et.` : `Aynı gün “${a.place}” ve “${b.place}” mekânlarında; saat girilmediği için çakışıp çakışmadığı bilinmiyor.` });
  }
  // 2) "Önceki olay" bağlantısı kronolojiye aykırı
  for (const e of events) {
    const p = e.after_id ? byId.get(e.after_id) : undefined;
    if (p && startOf(p) > startOf(e)) out.push({ kind: 'order', characterId: null, a: p, b: e, note: `“${e.title}”, “${p.title}” olayından sonra olarak işaretli ama tarihi daha önce.` });
  }
  return out;
}

/** Bir karakterin olay dizisi (kronolojik): "karakter nerede?" görünümü için */
export const characterPath = <T extends TEvent>(events: T[], characterId: string): T[] => sortEvents(events.filter((e) => e.character_ids.includes(characterId)));
