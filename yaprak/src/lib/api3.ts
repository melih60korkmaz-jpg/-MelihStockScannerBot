// Yaprak yazar ekosistemi veri katmanı (migration 19-20): seriler, hikâye planı, dünya, karakter özel alanları, keşif, analitik.
import { supabase } from './supabase';
import type { Book } from './types';

type R<T> = { data: T | null; error: { message: string } | null };
function ok<T>(r: R<T>): T { if (r.error) throw new Error(r.error.message); return r.data as T; }

// ===== Seriler =====
export type Series = { id: string; author_id: string; title: string; description: string; cover_url: string | null; created_at: string };
export const mySeries = async (userId: string) => ok(await supabase.from('book_series').select('*').eq('author_id', userId).order('created_at', { ascending: false })) as Series[];
export const authorSeries = async (userId: string) => ok(await supabase.from('book_series').select('*').eq('author_id', userId).order('created_at', { ascending: false })) as Series[];
export const getSeries = async (id: string) => ok(await supabase.from('book_series').select('*').eq('id', id).maybeSingle()) as Series | null;
export async function saveSeries(userId: string, s: { id?: string; title: string; description: string; cover_url?: string | null }): Promise<string> {
  const row = { title: s.title.trim(), description: s.description.trim(), cover_url: s.cover_url ?? null };
  if (!row.title) throw new Error('Seri adı gerekli.');
  if (s.id) { const r = await supabase.from('book_series').update(row).eq('id', s.id); if (r.error) throw new Error(r.error.message); return s.id; }
  const r = await supabase.from('book_series').insert({ ...row, author_id: userId }).select('id').single();
  if (r.error) throw new Error(r.error.message); return (r.data as { id: string }).id;
}
export async function deleteSeries(id: string) { const r = await supabase.from('book_series').delete().eq('id', id); if (r.error) throw new Error(r.error.message); }
/** Serideki kitaplar yayın sırasına göre (RLS: okur yalnızca yayımlı olanları görür). */
export const seriesBooks = async (seriesId: string) => ok(await supabase.from('books')
  .select('*, profiles!books_author_id_fkey(username, display_name)').eq('series_id', seriesId).order('series_order', { nullsFirst: false }).order('created_at')) as unknown as Book[];
/** Bu kitaptan sonraki yayımlı kitap (aynı seri). */
export async function nextInSeries(book: Pick<Book, 'series_id' | 'series_order'>): Promise<Book | null> {
  if (!book.series_id || book.series_order == null) return null;
  const rows = ok(await supabase.from('books').select('*').eq('series_id', book.series_id).eq('visibility', 'published').gt('series_order', book.series_order).order('series_order').limit(1)) as unknown as Book[];
  return rows[0] ?? null;
}

// ===== Hikâye planı (yalnızca yazar) =====
export type Plan = { book_id: string; premise: string; summary: string; conflict: string; time_setting: string; place_setting: string; beginning: string; development: string; turning_points: string; ending: string; chapter_plan: string };
export const PLAN_FIELDS: { k: keyof Omit<Plan, 'book_id'>; label: string; hint: string; max: number }[] = [
  { k: 'premise', label: 'Ana fikir', hint: 'Hikâyen tek cümlede ne anlatıyor?', max: 1000 },
  { k: 'summary', label: 'Konu', hint: 'Olay örgüsünün kısa özeti', max: 3000 },
  { k: 'conflict', label: 'Ana çatışma', hint: 'Kahramanın karşısındaki engel veya karşıt güç', max: 1500 },
  { k: 'time_setting', label: 'Geçtiği zaman', hint: 'Dönem, yıl veya mevsim', max: 300 },
  { k: 'place_setting', label: 'Geçtiği yer', hint: 'Şehir, ülke veya hayal edilmiş bir yer', max: 300 },
  { k: 'beginning', label: 'Başlangıç', hint: 'Hikâye nasıl açılıyor?', max: 3000 },
  { k: 'development', label: 'Gelişme', hint: 'Olaylar nasıl ilerliyor?', max: 3000 },
  { k: 'turning_points', label: 'Dönüm noktaları', hint: 'Hikâyeyi değiştiren anlar', max: 3000 },
  { k: 'ending', label: 'Final', hint: 'Hikâye nasıl bitiyor?', max: 3000 },
  { k: 'chapter_plan', label: 'Bölüm planı', hint: 'Bölüm bölüm kısa notlar', max: 6000 },
];
export const getPlan = async (bookId: string) => ok(await supabase.from('book_plans').select('*').eq('book_id', bookId).maybeSingle()) as Plan | null;
export async function savePlan(bookId: string, p: Partial<Plan>) {
  const row: Record<string, unknown> = { book_id: bookId };
  for (const f of PLAN_FIELDS) row[f.k] = (p[f.k] ?? '').slice(0, f.max);
  const r = await supabase.from('book_plans').upsert(row); if (r.error) throw new Error(r.error.message);
}

// ===== Dünya / mekân =====
export const WORLD_KINDS = [
  { k: 'city', label: 'Şehir' }, { k: 'country', label: 'Ülke' }, { k: 'region', label: 'Bölge' }, { k: 'place', label: 'Mekân' },
  { k: 'event', label: 'Tarihsel olay' }, { k: 'rule', label: 'Kural' }, { k: 'culture', label: 'Kültür' }, { k: 'object', label: 'Önemli nesne' },
] as const;
export type WorldKind = typeof WORLD_KINDS[number]['k'];
export type WorldEntry = { id: string; book_id: string; kind: WorldKind; name: string; description: string; image_url: string | null; is_public: boolean; sort: number };
export const worldEntries = async (bookId: string) => ok(await supabase.from('world_entries').select('*').eq('book_id', bookId).order('kind').order('sort').order('created_at')) as WorldEntry[];
export async function saveWorldEntry(bookId: string, e: Partial<WorldEntry>) {
  const row = { book_id: bookId, kind: e.kind ?? 'place', name: (e.name ?? '').trim(), description: (e.description ?? '').trim(), is_public: !!e.is_public, image_url: e.image_url ?? null };
  if (!row.name) throw new Error('Ad gerekli.');
  const r = e.id ? await supabase.from('world_entries').update(row).eq('id', e.id) : await supabase.from('world_entries').insert(row);
  if (r.error) throw new Error(r.error.message);
}
export async function deleteWorldEntry(id: string) { const r = await supabase.from('world_entries').delete().eq('id', id); if (r.error) throw new Error(r.error.message); }

// ===== Karakter: tam kayıt + özel alanlar (korku, sır) =====
export type CharacterFull = { id?: string; name: string; role?: string | null; age?: string | null; appearance?: string | null; personality?: string | null; traits?: string | null; backstory?: string | null; goals?: string | null; reveal_position?: number | null; fears?: string; secrets?: string };
export const characterPrivate = async (bookId: string) => ok(await supabase.from('character_private').select('character_id, fears, secrets').eq('book_id', bookId)) as { character_id: string; fears: string; secrets: string }[];
export async function saveCharacterFull(bookId: string, c: CharacterFull): Promise<string> {
  const row = { book_id: bookId, name: c.name.trim(), role: c.role || null, age: c.age || null, appearance: c.appearance || null, personality: c.personality || null,
    traits: c.traits || null, backstory: c.backstory || null, goals: c.goals || null, reveal_position: c.reveal_position ?? null };
  if (!row.name) throw new Error('Karakter adı gerekli.');
  let id = c.id;
  if (id) { const r = await supabase.from('book_characters').update(row).eq('id', id); if (r.error) throw new Error(r.error.message); }
  else { const r = await supabase.from('book_characters').insert(row).select('id').single(); if (r.error) throw new Error(r.error.message); id = (r.data as { id: string }).id; }
  const p = await supabase.from('character_private').upsert({ character_id: id, book_id: bookId, fears: (c.fears ?? '').slice(0, 500), secrets: (c.secrets ?? '').slice(0, 2000) });
  if (p.error) throw new Error(p.error.message);
  return id!;
}

// ===== Keşif =====
export type RisingAuthor = { id: string; username: string; display_name: string | null; avatar_url: string | null; book_count: number; reads_14d: number; new_followers_14d: number };
export const risingAuthors = async () => ok(await supabase.rpc('rising_authors', { p_limit: 12 })) as RisingAuthor[];
async function byIds(ids: string[]): Promise<Book[]> {
  if (!ids.length) return [];
  const rows = ok(await supabase.from('books').select('*, profiles!books_author_id_fkey(username, display_name), book_categories!books_category_id_fkey(name)').in('id', ids)) as unknown as Book[];
  return ids.map((id) => rows.find((b) => b.id === id)).filter((b): b is Book => !!b);
}
export async function balancedBooks(page = 0, size = 20): Promise<Book[]> {
  const ids = (ok(await supabase.rpc('balanced_books', { p_limit: size, p_offset: page * size })) as { id: string }[]).map((b) => b.id); return byIds(ids);
}
export async function readerPicks(): Promise<Book[]> {
  const ids = (ok(await supabase.rpc('reader_picks', { p_limit: 20 })) as { id: string }[]).map((b) => b.id); return byIds(ids);
}

// ===== Yazar analitiği (kitap / bölüm) =====
export type BookStat = { id: string; title: string; visibility: string; reads: number; readers: number; completed: number; likes: number; comments: number; rating_avg: number | null; reads_7d: number; reads_30d: number; writing_seconds: number; words: number };
export const authorBookStats = async () => ok(await supabase.rpc('author_book_stats')) as BookStat[];
export type ChapterStat = { id: string; pos: number; title: string; status: string; reads: number; likes: number; words: number };
export const authorChapterStats = async (bookId: string) => ok(await supabase.rpc('author_chapter_stats', { p_book: bookId })) as ChapterStat[];

// ===== Yazar profili =====
export const ACCENTS: Record<string, { name: string; color: string }> = {
  green: { name: 'Yeşil', color: '#2F7055' }, teal: { name: 'Turkuaz', color: '#1F7A8C' }, plum: { name: 'Erik', color: '#6B3E7A' },
  amber: { name: 'Kehribar', color: '#B7791F' }, slate: { name: 'Kurşun', color: '#475569' },
};
export type ReaderComment = { id: string; body: string; created_at: string; profiles: { username: string } | null; books: { id: string; title: string } | null };
/** Yazarın yayımlanmış kitaplarına bırakılmış son okuyucu yorumları (gerçek kayıtlar). */
export const authorReaderComments = async (authorId: string) => ok(await supabase.from('comments')
  .select('id, body, created_at, profiles(username), books!inner(id, title, author_id, visibility)')
  .eq('books.author_id', authorId).eq('books.visibility', 'published').is('parent_id', null).order('created_at', { ascending: false }).limit(5)) as unknown as ReaderComment[];

// ===== Yedek / dışa aktarma =====
export async function manuscriptText(bookId: string): Promise<string> {
  const { buildManuscript } = await import('./manuscript');
  const b = ok(await supabase.from('books').select('title, description').eq('id', bookId).single()) as { title: string; description: string | null };
  const ch = ok(await supabase.from('book_chapters').select('position, title, content, status').eq('book_id', bookId).order('position')) as { position: number; title: string; content: string; status: string }[];
  return buildManuscript(b, ch, true);
}

// ===== Çöp kutusu (m24) =====
export type TrashItem = { id: string; kind: 'chapter' | 'book'; title: string; book_id: string | null; book_title: string; deleted_at: string; payload: unknown };
export const trashList = async () => ok(await supabase.rpc('trash_list')) as TrashItem[];
export const trashRestore = async (id: string) => ok(await supabase.rpc('trash_restore', { p_id: id })) as string;
export async function trashPurge(id: string) { const r = await supabase.from('trash_items').delete().eq('id', id); if (r.error) throw new Error(r.error.message); }
/** Çöpte kalan gün sayısı (30 günlük saklama) */
export const trashDaysLeft = (deletedAt: string, now = Date.now()) => Math.max(0, 30 - Math.floor((now - Date.parse(deletedAt)) / 864e5));

// ===== Yazma hedefleri ve günlük yazılan kelime (m24) =====
export type WritingOverview = {
  today: number; week: number; month: number; total: number; streak: number;
  daily_goal: number; weekly_goal: number; monthly_goal: number;
  days: { day: string; words: number }[];
  chapters_total: number; chapters_published: number; books_ongoing: number; books_completed: number;
};
export const writingOverview = async () => ok(await supabase.rpc('writing_overview')) as WritingOverview;
export async function logWriting(words: number) { if (words > 0) await supabase.rpc('log_writing', { p_words: Math.round(words) }); }
export async function saveWritingGoals(userId: string, g: { daily_words: number; weekly_words: number; monthly_words: number }) {
  const r = await supabase.from('writing_goals').upsert({ user_id: userId, ...g, updated_at: new Date().toISOString() });
  if (r.error) throw new Error(r.error.message);
}

// ===== Zaman çizelgesi (m25) =====
export type TimelineRow = { id: string; book_id: string; title: string; story_date: string; day_index: number; start_min: number | null; end_min: number | null; place: string; character_ids: string[]; description: string; after_id: string | null; chapter_id: string | null };
export const timelineEvents = async (bookId: string) => ok(await supabase.from('timeline_events').select('*').eq('book_id', bookId).order('day_index').order('start_min', { nullsFirst: true })) as TimelineRow[];
export async function saveTimelineEvent(bookId: string, e: Partial<TimelineRow>) {
  const row = { book_id: bookId, title: (e.title ?? '').trim(), story_date: (e.story_date ?? '').trim(), day_index: e.day_index ?? 0, start_min: e.start_min ?? null, end_min: e.end_min ?? null, place: (e.place ?? '').trim(), character_ids: e.character_ids ?? [], description: (e.description ?? '').trim(), after_id: e.after_id ?? null };
  if (!row.title) throw new Error('Olay adı gerekli.');
  const r = e.id ? await supabase.from('timeline_events').update(row).eq('id', e.id) : await supabase.from('timeline_events').insert(row);
  if (r.error) throw new Error(r.error.message);
}
export async function deleteTimelineEvent(id: string) { const r = await supabase.from('timeline_events').delete().eq('id', id); if (r.error) throw new Error(r.error.message); }
