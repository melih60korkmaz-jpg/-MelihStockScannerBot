// Sayfiye yazar ekosistemi veri katmanı (migration 19-20): seriler, hikâye planı, dünya, karakter özel alanları, keşif, analitik.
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

// ===== Araştırma defteri (m26) =====
export type ResearchNote = { id: string; book_id: string; category: string; title: string; body: string; source_url: string | null; image_url: string | null; character_ids: string[]; world_ids: string[]; chapter_ids: string[]; created_at: string };
export const researchNotes = async (bookId: string) => ok(await supabase.from('research_notes').select('*').eq('book_id', bookId).order('created_at', { ascending: false })) as ResearchNote[];
export async function saveResearchNote(bookId: string, n: Partial<ResearchNote>) {
  const url = (n.source_url ?? '').trim();
  if (!(n.title ?? '').trim()) throw new Error('Başlık gerekli.');
  if (url && !/^https?:\/\//i.test(url)) throw new Error('Kaynak bağlantısı http:// veya https:// ile başlamalı.');
  const row = { book_id: bookId, category: (n.category ?? '').trim() || 'Genel', title: n.title!.trim(), body: n.body ?? '', source_url: url || null, image_url: n.image_url ?? null, character_ids: n.character_ids ?? [], world_ids: n.world_ids ?? [], chapter_ids: n.chapter_ids ?? [], updated_at: new Date().toISOString() };
  const r = n.id ? await supabase.from('research_notes').update(row).eq('id', n.id) : await supabase.from('research_notes').insert(row);
  if (r.error) throw new Error(r.error.message);
}
export async function deleteResearchNote(id: string) { const r = await supabase.from('research_notes').delete().eq('id', id); if (r.error) throw new Error(r.error.message); }

// ===== Alternatif içerik / bonus (m26) =====
export const ALT_KINDS = [['alt_chapter', 'Alternatif bölüm'], ['alt_ending', 'Alternatif final'], ['deleted_scene', 'Silinmiş sahne'], ['extra_chapter', 'Ek bölüm'], ['author_note', 'Yazar notu']] as const;
export type AltKind = (typeof ALT_KINDS)[number][0];
export type AltContent = { id: string; book_id: string; kind: AltKind; title: string; content: string; related_chapter_id: string | null; is_bonus: boolean; published_at: string | null; created_at: string };
export const altContents = async (bookId: string) => ok(await supabase.from('alt_content').select('*').eq('book_id', bookId).order('created_at', { ascending: false })) as AltContent[];
export const bonusContents = async (bookId: string) => ok(await supabase.from('alt_content').select('id, book_id, kind, title, published_at').eq('book_id', bookId).eq('is_bonus', true).order('published_at', { ascending: false })) as Pick<AltContent, 'id' | 'book_id' | 'kind' | 'title' | 'published_at'>[];
export const getAlt = async (id: string) => ok(await supabase.from('alt_content').select('*').eq('id', id).maybeSingle()) as AltContent | null;
export async function saveAlt(bookId: string, a: Partial<AltContent>) {
  if (!(a.title ?? '').trim()) throw new Error('Başlık gerekli.');
  const row = { book_id: bookId, kind: a.kind ?? 'alt_chapter', title: a.title!.trim(), content: a.content ?? '', related_chapter_id: a.related_chapter_id ?? null, is_bonus: !!a.is_bonus };
  const r = a.id ? await supabase.from('alt_content').update(row).eq('id', a.id) : await supabase.from('alt_content').insert(row);
  if (r.error) throw new Error(r.error.message);
}
export async function deleteAlt(id: string) { const r = await supabase.from('alt_content').delete().eq('id', id); if (r.error) throw new Error(r.error.message); }

// ===== Beta okuyucu (m26) =====
export type BetaInvite = { id: string; book_id: string; reader_id: string; scope: 'all' | 'chapters'; chapter_ids: string[]; can_comment: boolean; status: 'invited' | 'accepted' | 'declined' | 'revoked'; expires_at: string; created_at: string; profiles?: { username: string } | null };
export const betaInvites = async (bookId: string) => ok(await supabase.from('beta_invites').select('*, profiles:profiles!beta_invites_reader_id_fkey(username)').eq('book_id', bookId).order('created_at', { ascending: false })) as BetaInvite[];
export async function betaInvite(bookId: string, username: string, o: { scope: 'all' | 'chapters'; chapter_ids: string[]; days: number; can_comment: boolean }) {
  const u = ok(await supabase.from('profiles').select('id').eq('username', username.trim().toLowerCase().replace(/^@/, '')).maybeSingle()) as { id: string } | null;
  if (!u) throw new Error('Bu kullanıcı adıyla biri bulunamadı.');
  if (o.scope === 'chapters' && !o.chapter_ids.length) throw new Error('En az bir bölüm seç.');
  const days = Math.max(1, Math.min(180, Math.round(o.days)));
  const r = await supabase.from('beta_invites').insert({ book_id: bookId, reader_id: u.id, scope: o.scope, chapter_ids: o.scope === 'chapters' ? o.chapter_ids : [], can_comment: o.can_comment, expires_at: new Date(Date.now() + days * 864e5).toISOString() });
  if (r.error) throw new Error(r.error.message.includes('duplicate') ? 'Bu kişi zaten davetli (iptal edip yeniden davet edebilirsin).' : r.error.message);
}
export async function betaRevoke(id: string) { const r = await supabase.from('beta_invites').update({ status: 'revoked' }).eq('id', id); if (r.error) throw new Error(r.error.message); }
export async function betaRemove(id: string) { const r = await supabase.from('beta_invites').delete().eq('id', id); if (r.error) throw new Error(r.error.message); }
export type BetaNote = { id: string; book_id: string; chapter_id: string; reader_id: string; kind: 'comment' | 'suggestion'; para_index: number | null; quote: string; body: string; suggested_text: string | null; status: 'open' | 'accepted' | 'rejected'; created_at: string; profiles?: { username: string } | null };
export const betaNotes = async (bookId: string) => ok(await supabase.from('beta_notes').select('*, profiles:profiles!beta_notes_reader_id_fkey(username)').eq('book_id', bookId).order('created_at', { ascending: false })) as BetaNote[];
export const betaMyNotes = async (chapterId: string) => ok(await supabase.from('beta_notes').select('*').eq('chapter_id', chapterId).order('created_at')) as BetaNote[];
export async function betaResolve(noteId: string, status: 'open' | 'accepted' | 'rejected') { const r = await supabase.rpc('beta_resolve', { p_note: noteId, p_status: status }); if (r.error) throw new Error(r.error.message); }
export type MyBetaInvite = { id: string; book_id: string; book_title: string; cover_url: string | null; author: string; scope: string; can_comment: boolean; status: 'invited' | 'accepted'; expires_at: string };
export const betaMyInvites = async () => ok(await supabase.rpc('beta_my_invites')) as MyBetaInvite[];
export async function betaAnswer(id: string, accept: boolean) { const r = await supabase.rpc('beta_answer', { p_invite: id, p_accept: accept }); if (r.error) throw new Error(r.error.message); }
export const betaChapters = async (bookId: string) => ok(await supabase.rpc('beta_chapters', { p_book: bookId })) as { id: string; pos: number; title: string; word_count: number }[];
export async function betaChapter(id: string) { const rows = ok(await supabase.rpc('beta_chapter', { p_chapter: id })) as { id: string; book_id: string; book_title: string; pos: number; title: string; content: string; can_comment: boolean }[]; if (!rows?.[0]) throw new Error('Bu bölüme erişimin yok.'); return rows[0]; }
export async function betaAddNote(chapterId: string, n: { kind: 'comment' | 'suggestion'; para: number | null; quote: string; body: string; suggested: string }) {
  const r = await supabase.rpc('beta_add_note', { p_chapter: chapterId, p_kind: n.kind, p_para: n.para, p_quote: n.quote, p_body: n.body, p_suggested: n.suggested || null });
  if (r.error) throw new Error(r.error.message);
}

// ===== Spoiler kontrollü bölüm yorumları ve portfolyo (m27) =====
export type ChapterComment = { id: string; chapter_id: string; pos: number; chapter_title: string; user_id: string; username: string; body: string | null; is_spoiler: boolean; created_at: string; locked: boolean };
export const chapterComments = async (bookId: string, all = false) => ok(await supabase.rpc('book_chapter_comments', { p_book: bookId, p_all: all })) as ChapterComment[];
export const featuredQuotes = async (userId: string) => (ok(await supabase.from('profiles').select('featured_quotes').eq('id', userId).maybeSingle()) as { featured_quotes: string[] } | null)?.featured_quotes ?? [];
export async function saveFeaturedQuotes(userId: string, q: string[]) {
  const clean = q.map((x) => x.trim()).filter(Boolean).slice(0, 3);
  if (clean.join('').length > 900) throw new Error('Alıntılar toplamda en fazla 900 karakter olabilir.');
  const r = await supabase.from('profiles').update({ featured_quotes: clean }).eq('id', userId); if (r.error) throw new Error(r.error.message);
}

// ===== Dışa aktarma verisi (EPUB / PDF / DOCX) =====
import type { ExportBook } from './export/common';
export async function loadExportBook(bookId: string, includeDrafts: boolean): Promise<ExportBook> {
  const { sniffImage } = await import('./export/common');
  const b = ok(await supabase.from('books').select('id, title, description, long_description, language, cover_url, profiles!books_author_id_fkey(username, display_name)').eq('id', bookId).single()) as unknown as { id: string; title: string; description: string | null; long_description: string | null; language: string | null; cover_url: string | null; profiles: { username: string; display_name: string | null } | null };
  let q = supabase.from('book_chapters').select('position, title, content, status').eq('book_id', bookId).order('position');
  if (!includeDrafts) q = q.eq('status', 'published');
  const ch = ok(await q) as { position: number; title: string; content: string; status: string }[];
  if (!ch.length) throw new Error(includeDrafts ? 'Kitapta hiç bölüm yok.' : 'Yayımlanmış bölüm yok. Taslak bölümleri de dahil etmeyi dene.');
  let cover = null;
  if (b.cover_url) { try { const r = await fetch(b.cover_url); if (r.ok) cover = sniffImage(new Uint8Array(await r.arrayBuffer())); } catch { /* kapak alınamazsa kapaksız devam edilir */ } }
  return { id: b.id, title: b.title, author: b.profiles?.display_name || b.profiles?.username || '', description: (b.description ?? b.long_description ?? '').slice(0, 2000), language: b.language ?? 'tr', cover, date: new Date(),
    chapters: ch.map((c) => ({ title: c.status === 'published' ? c.title : `${c.title} (taslak)`, content: c.content })) };
}

// ===== Yayın takvimi (mevcut tablolardan) =====
export type CalendarItem = { id: string; book_id: string; title: string; status: 'scheduled' | 'published'; at: string; book_title: string };
export async function publishCalendar(userId: string): Promise<CalendarItem[]> {
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [sch, pub] = await Promise.all([
    supabase.from('book_chapters').select('id, book_id, title, scheduled_at, books!inner(title, author_id)').eq('status', 'scheduled').eq('books.author_id', userId).order('scheduled_at').limit(100),
    supabase.from('book_chapters').select('id, book_id, title, published_at, books!inner(title, author_id)').eq('status', 'published').eq('books.author_id', userId).gte('published_at', since).order('published_at', { ascending: false }).limit(100)]);
  type Row = { id: string; book_id: string; title: string; scheduled_at?: string; published_at?: string; books: { title: string } };
  const a = ok(sch) as unknown as Row[], b = ok(pub) as unknown as Row[];
  return [...a.map((r) => ({ id: r.id, book_id: r.book_id, title: r.title, status: 'scheduled' as const, at: r.scheduled_at!, book_title: r.books.title })),
          ...b.map((r) => ({ id: r.id, book_id: r.book_id, title: r.title, status: 'published' as const, at: r.published_at!, book_title: r.books.title }))];
}

// ---- İtiraz süreci (m32) ----
export type Appeal = { id: string; book_id: string; message: string; status: 'open' | 'accepted' | 'rejected'; admin_note: string | null; created_at: string };
export type AdminAppeal = Appeal & { title: string; author: string };
export const myAppeals = async (bookId: string) => ok(await supabase.from('appeals').select('id, book_id, message, status, admin_note, created_at').eq('book_id', bookId).order('created_at', { ascending: false })) as Appeal[];
export async function createAppeal(bookId: string, message: string) { const r = await supabase.rpc('create_appeal', { p_book: bookId, p_message: message }); if (r.error) throw new Error(r.error.message); }
export const adminAppeals = async (status: 'open' | 'accepted' | 'rejected' | 'all') => ok(await supabase.rpc('admin_appeals', { p_status: status })) as AdminAppeal[];
export async function adminResolveAppeal(id: string, accept: boolean, note?: string) { const r = await supabase.rpc('admin_resolve_appeal', { p_appeal: id, p_accept: accept, p_note: note ?? null }); if (r.error) throw new Error(r.error.message); }
