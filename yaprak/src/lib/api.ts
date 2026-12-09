import { supabase } from './supabase';
import type { Profile } from './types';
import { safeTerm } from './format';
import type { Book, Category, Chapter, Comment } from './types';

const BOOK_SEL = '*, profiles!books_author_id_fkey(username, display_name), book_categories!books_category_id_fkey(name), sub:book_categories!books_subcategory_id_fkey(name)';
export const PAGE = 20;

function ok<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export const AGE_RATINGS = [{ v: 'all', label: 'Genel' }, { v: '13', label: '13+' }, { v: '16', label: '16+' }, { v: '18', label: '18+' }] as const;
export const CONTENT_TAGS: Record<string, string> = { siddet: 'Şiddet', cinsel_icerik: 'Cinsel içerik', kufur: 'Küfür / ağır dil', madde_kullanimi: 'Madde kullanımı', intihar_kendine_zarar: 'İntihar / kendine zarar', istismar: 'İstismar', korku_unsurlari: 'Korku unsurları', savas_travma: 'Savaş / travma' };
export type BookSort = 'popular' | 'new' | 'liked' | 'rated';
export type BookFilter = { sort?: BookSort; status?: 'ongoing' | 'completed'; categoryId?: number; q?: string; authorId?: string; page?: number; ids?: string[]; free?: boolean; minChapters?: number };

export async function listBooks(f: BookFilter = {}): Promise<Book[]> {
  const term = f.q ? safeTerm(f.q) : '';
  // Arama varken sonuçlar benzerlik sırasıyla gelir (yazım hatası toleranslı, RPC); sayfa başına PAGE sonuç
  let q = term
    ? supabase.rpc('search_books', { q: term, p_limit: PAGE, p_offset: (f.page ?? 0) * PAGE }).select(BOOK_SEL)
    : supabase.from('books').select(BOOK_SEL).eq('visibility', 'published');
  if (f.status) q = q.eq('status', f.status);
  if (f.categoryId) q = q.or(`category_id.eq.${f.categoryId},subcategory_id.eq.${f.categoryId}`);
  if (f.authorId) q = q.eq('author_id', f.authorId);
  if (f.ids) q = q.in('id', f.ids.length ? f.ids : ['00000000-0000-0000-0000-000000000000']);
  if (f.free !== undefined) q = q.eq('is_free', f.free);
  if (f.minChapters) q = q.gte('chapter_count', f.minChapters);
  if (term) return ok(await q) as unknown as Book[];
  const sort = f.sort ?? 'new';
  if (sort === 'rated') q = q.gte('rating_count', 3).order('rating_avg', { ascending: false, nullsFirst: false }).order('rating_count', { ascending: false });
  else
  q = sort === 'popular' ? q.order('read_count', { ascending: false })
    : sort === 'liked' ? q.order('like_count', { ascending: false })
    : q.order('published_at', { ascending: false, nullsFirst: false });
  const from = (f.page ?? 0) * PAGE;
  return ok(await q.range(from, from + PAGE - 1)) as unknown as Book[];
}

export async function trendingBooks(): Promise<Book[]> {
  const ids = (ok(await supabase.rpc('trending_books', { p_days: 7, p_limit: 20 })) as { id: string }[]).map((b) => b.id);
  if (!ids.length) return [];
  const books = await listBooks({ ids });
  return ids.map((id) => books.find((b) => b.id === id)).filter((b): b is Book => !!b);
}
export async function editorPicks(): Promise<Book[]> {
  const picks = ok(await supabase.from('editor_picks').select('book_id').order('position')) as { book_id: string }[];
  if (!picks.length) return [];
  const books = await listBooks({ ids: picks.map((p) => p.book_id) });
  return picks.map((p) => books.find((b) => b.id === p.book_id)).filter((b): b is Book => !!b);
}
export type AuthorLite = { id: string; username: string; display_name: string | null; avatar_url: string | null; book_count?: number };
export async function newAuthors(): Promise<AuthorLite[]> {
  return ok(await supabase.rpc('new_authors', { p_limit: 12 })) as AuthorLite[];
}
export async function popularTags(): Promise<{ tag: string; uses: number }[]> {
  return ok(await supabase.rpc('popular_tags', { p_limit: 12 })) as { tag: string; uses: number }[];
}
/** Devam eden (son 7 gün) ve yarım bırakılan (7 günden eski, bitmemiş) okumalar. */
export async function readingLists(): Promise<{ current: { book: Book; p: Progress }[]; dropped: { book: Book; p: Progress }[] }> {
  const prog = (await myProgress()).filter((p) => !p.completed);
  if (!prog.length) return { current: [], dropped: [] };
  const books = await listBooks({ ids: prog.map((p) => p.book_id) });
  const rows = prog.map((p) => ({ book: books.find((b) => b.id === p.book_id)!, p })).filter((r) => !!r.book);
  const cut = Date.now() - 7 * 864e5;
  return { current: rows.filter((r) => +new Date(r.p.updated_at) >= cut), dropped: rows.filter((r) => +new Date(r.p.updated_at) < cut) };
}

export async function getBook(id: string): Promise<Book> {
  return ok(await supabase.from('books').select(BOOK_SEL).eq('id', id).single()) as unknown as Book;
}
export async function getTags(bookId: string): Promise<string[]> {
  return (ok(await supabase.from('book_tags').select('tag').eq('book_id', bookId)) as { tag: string }[]).map((t) => t.tag);
}
export async function listCategories(): Promise<Category[]> {
  return ok(await supabase.from('book_categories').select('*').order('sort')) as Category[];
}
export async function listChapters(bookId: string, publishedOnly = true): Promise<Chapter[]> {
  let q = supabase.from('book_chapters').select('id, book_id, position, title, word_count, status, published_at, read_count, updated_at').eq('book_id', bookId);
  if (publishedOnly) q = q.eq('status', 'published');
  return ok(await q.order('position')) as unknown as Chapter[];
}
export async function getChapter(id: string): Promise<Chapter> {
  return ok(await supabase.from('book_chapters').select('*').eq('id', id).single()) as Chapter;
}
export async function latestChapters(): Promise<(Chapter & { books: { title: string } })[]> {
  return ok(await supabase.from('book_chapters').select('id, book_id, position, title, published_at, books!inner(title, visibility)')
    .eq('status', 'published').eq('books.visibility', 'published').order('published_at', { ascending: false, nullsFirst: false }).limit(10)) as never;
}

export async function searchUsers(term: string): Promise<AuthorLite[]> {
  const t = safeTerm(term);
  if (!t) return [];
  return ok(await supabase.rpc('search_profiles', { q: t, p_limit: 10 })) as AuthorLite[];
}
export type FullProfile = Profile & { is_private: boolean; followers: number; following: number; weekly_goal_minutes: number | null; cover_url?: string | null; accent?: string | null; total_reads?: number };
export async function getProfile(id: string): Promise<FullProfile> {
  const rows = ok(await supabase.rpc('get_profile', { p_id: id })) as FullProfile[];
  if (!rows?.length) throw new Error('Kullanıcı bulunamadı');
  return rows[0];
}
export async function followCounts(id: string) {
  const p = await getProfile(id);
  return { followers: Number(p.followers), following: Number(p.following) };
}
export async function followList(id: string, kind: 'followers' | 'following'): Promise<AuthorLite[]> {
  const col = kind === 'followers' ? 'followee_id' : 'follower_id';
  const other = kind === 'followers' ? 'follower' : 'followee';
  const rows = ok(await supabase.from('follows').select(`u:profiles!follows_${other}_id_fkey(id, username, display_name, avatar_url)`).eq(col, id).order('created_at', { ascending: false }).limit(100)) as unknown as { u: AuthorLite }[];
  return rows.map((r) => r.u);
}
export async function isFollowing(me: string, other: string): Promise<boolean> {
  const r = await supabase.from('follows').select('follower_id').eq('follower_id', me).eq('followee_id', other).maybeSingle();
  return !!r.data;
}
/** Açık hesapta takip eder/bırakır; gizli hesapta takip isteği gönderir. Sunucu RPC'leriyle çalışır. */
export async function setFollow(_me: string, other: string, on: boolean): Promise<'following' | 'requested' | 'none'> {
  if (on) { const r = await supabase.rpc('follow_user', { p_target: other }); if (r.error) throw new Error(r.error.message); return r.data as 'following' | 'requested'; }
  const r = await supabase.rpc('unfollow_user', { p_target: other }); if (r.error) throw new Error(r.error.message); return 'none';
}
export async function followedAuthorIds(me: string): Promise<string[]> {
  return (ok(await supabase.from('follows').select('followee_id').eq('follower_id', me)) as { followee_id: string }[]).map((x) => x.followee_id);
}

export async function isLiked(me: string, bookId: string) {
  return !!(await supabase.from('book_likes').select('book_id').eq('book_id', bookId).eq('user_id', me).maybeSingle()).data;
}
export async function setLike(me: string, bookId: string, on: boolean) {
  const r = on ? await supabase.from('book_likes').insert({ book_id: bookId, user_id: me })
    : await supabase.from('book_likes').delete().eq('book_id', bookId).eq('user_id', me);
  if (r.error) throw new Error(r.error.message);
}

// Raflar
export type Shelf = { id: string; name: string; system_key: string | null };
export async function myShelves(): Promise<Shelf[]> {
  return ok(await supabase.from('reading_shelves').select('id, name, system_key').order('created_at')) as Shelf[];
}
export async function shelfBookIds(shelfId: string): Promise<string[]> {
  return (ok(await supabase.from('shelf_books').select('book_id').eq('shelf_id', shelfId).order('position', { ascending: true, nullsFirst: false }).order('added_at', { ascending: false })) as { book_id: string }[]).map((x) => x.book_id);
}
export async function shelvesContaining(bookId: string): Promise<string[]> {
  return (ok(await supabase.from('shelf_books').select('shelf_id').eq('book_id', bookId)) as { shelf_id: string }[]).map((x) => x.shelf_id);
}
export async function toggleShelf(shelfId: string, bookId: string, on: boolean) {
  const r = on ? await supabase.from('shelf_books').insert({ shelf_id: shelfId, book_id: bookId })
    : await supabase.from('shelf_books').delete().eq('shelf_id', shelfId).eq('book_id', bookId);
  if (r.error) throw new Error(r.error.message);
}
export async function renameShelf(shelfId: string, name: string) {
  const r = await supabase.from('reading_shelves').update({ name: name.trim() }).eq('id', shelfId);
  if (r.error) throw new Error(r.error.message);
}
export async function deleteShelf(shelfId: string) {
  const r = await supabase.from('reading_shelves').delete().eq('id', shelfId);
  if (r.error) throw new Error(r.error.message);
}
export async function reorderShelf(shelfId: string, bookIds: string[]) {
  const r = await supabase.rpc('reorder_shelf', { p_shelf: shelfId, p_books: bookIds });
  if (r.error) throw new Error(r.error.message);
}
export async function createShelf(userId: string, name: string) {
  const r = await supabase.from('reading_shelves').insert({ user_id: userId, name: name.trim() });
  if (r.error) throw new Error(r.error.message);
}

// Okuma ilerlemesi
export type Progress = { book_id: string; chapter_id: string | null; scroll_offset: number; percent: number; completed: boolean; updated_at: string };
export async function getProgress(bookId: string): Promise<Progress | null> {
  return (await supabase.from('reading_progress').select('*').eq('book_id', bookId).maybeSingle()).data as Progress | null;
}
export async function myProgress(): Promise<Progress[]> {
  return ok(await supabase.from('reading_progress').select('*').order('updated_at', { ascending: false }).limit(50)) as Progress[];
}
export async function recordRead(chapterId: string, percent: number, offset: number) {
  const r = await supabase.rpc('record_read', { p_chapter: chapterId, p_percent: percent, p_offset: offset });
  if (r.error) throw new Error(r.error.message);
}

// Yorumlar
export async function listComments(bookId: string, chapterId?: string): Promise<Comment[]> {
  let q = supabase.from('comments').select('id, user_id, body, is_spoiler, pinned, created_at, profiles(username)').eq('book_id', bookId).is('parent_id', null);
  q = chapterId ? q.eq('chapter_id', chapterId).is('anchor', null) : q.is('chapter_id', null); // metne bağlı yorumlar ayrı listelenir
  return ok(await q.order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(50)) as unknown as Comment[];
}
export async function listReplies(bookId: string, parentIds: string[]): Promise<(Comment & { parent_id: string })[]> {
  if (!parentIds.length) return [];
  const r = await supabase.from('comments').select('id, user_id, body, pinned, created_at, parent_id, profiles(username)').eq('book_id', bookId).in('parent_id', parentIds).order('created_at', { ascending: true }).limit(200);
  return ok(r) as unknown as (Comment & { parent_id: string })[];
}
export async function addComment(bookId: string, userId: string, body: string, chapterId?: string, parentId?: string, isSpoiler = false) {
  const r = await supabase.from('comments').insert({ book_id: bookId, user_id: userId, body: body.trim(), chapter_id: chapterId ?? null, parent_id: parentId ?? null, is_spoiler: isSpoiler });
  if (r.error) throw new Error(r.error.message);
}
export async function deleteComment(id: string) {
  const r = await supabase.from('comments').delete().eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
export async function blockUser(me: string, other: string) {
  const r = await supabase.from('blocked_users').insert({ blocker_id: me, blocked_id: other });
  if (r.error) throw new Error(r.error.message);
}
export async function setPinned(id: string, pinned: boolean) {
  const r = await supabase.from('comments').update({ pinned }).eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
export async function report(userId: string, type: 'book' | 'chapter' | 'comment' | 'user' | 'post' | 'quote' | 'post_comment', targetId: string, reason: string) {
  const r = await supabase.from('reports').insert({ reporter_id: userId, target_type: type, target_id: targetId, reason });
  if (r.error) throw new Error(r.error.message);
}

// Bildirimler
export type Notif = { id: string; type: string; read: boolean; created_at: string; book_id: string | null; chapter_id?: string | null; ref_id?: string | null; actor: { id?: string; username: string } | null; badge_key?: string | null; books: { title: string } | null };
export async function listNotifications(): Promise<Notif[]> {
  return ok(await supabase.from('notifications').select('id, type, read, created_at, book_id, chapter_id, ref_id, badge_key, actor:profiles!notifications_actor_id_fkey(id, username), books(title)')
    .order('created_at', { ascending: false }).limit(50)) as unknown as Notif[];
}
export async function unreadCount(): Promise<number> {
  return (await supabase.from('notifications').select('*', { count: 'exact', head: true }).eq('read', false)).count ?? 0;
}
export async function markAllRead() {
  const r = await supabase.from('notifications').update({ read: true }).eq('read', false);
  if (r.error) throw new Error(r.error.message);
}

// Yazar stüdyosu
export async function myBooks(userId: string): Promise<Book[]> {
  return ok(await supabase.from('books').select(BOOK_SEL).eq('author_id', userId).order('updated_at', { ascending: false })) as unknown as Book[];
}
export type BookInput = { title: string; description: string; category_id: number | null; subcategory_id: number | null; status: 'ongoing' | 'completed'; visibility: 'draft' | 'published'; mature: boolean; age_rating?: 'all' | '13' | '16' | '18'; content_tags?: string[]; content_warning?: string | null; cover_url: string | null; long_description?: string; language?: string; series_id?: string | null; series_order?: number | null };
export async function saveBook(userId: string, id: string | null, raw: BookInput, tags: string[]): Promise<string> {
  const rating = raw.age_rating ?? (raw.mature ? '18' : 'all');
  const input = { ...raw, age_rating: rating, mature: rating === '18', content_tags: raw.content_tags ?? [], content_warning: raw.content_warning?.trim() || null };
  let bookId = id;
  if (id) {
    const r = await supabase.from('books').update(input).eq('id', id);
    if (r.error) throw new Error(r.error.message);
  } else {
    const r = await supabase.from('books').insert({ ...input, author_id: userId }).select('id').single();
    bookId = ok(r).id;
  }
  await supabase.from('book_tags').delete().eq('book_id', bookId!);
  const clean = [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 10);
  if (clean.length) {
    const r = await supabase.from('book_tags').insert(clean.map((tag) => ({ book_id: bookId!, tag })));
    if (r.error) throw new Error(r.error.message);
  }
  return bookId!;
}
export async function deleteBook(id: string) {
  const r = await supabase.from('books').delete().eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
export async function createChapter(bookId: string, position: number): Promise<string> {
  return (ok(await supabase.from("book_chapters").insert({ book_id: bookId, position, title: `Bölüm ${position}` }).select("id").single()) as { id: string }).id;
}
export class ConflictError extends Error { constructor() { super('Bu bölüm başka bir yerden değiştirilmiş.'); this.name = 'ConflictError'; } }
/** Bölümü kaydeder. `base` verilirse yalnızca o sürümün üzerine yazar (eşzamanlı düzenleme çakışmasını yakalar); yeni updated_at döner. */
export async function saveChapter(id: string, patch: { title?: string; content?: string; summary?: string; writing_seconds?: number; status?: 'draft' | 'published' | 'scheduled'; scheduled_at?: string | null }, base?: string): Promise<string> {
  let q = supabase.from('book_chapters').update(patch).eq('id', id);
  if (base) q = q.eq('updated_at', base);
  const r = await q.select('updated_at');
  if (r.error) throw new Error(r.error.message);
  if (!r.data?.length) { if (base) throw new ConflictError(); throw new Error('Kaydedilemedi'); }
  return r.data[0].updated_at as string;
}
export async function deleteChapter(id: string) {
  const r = await supabase.from('book_chapters').delete().eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
export async function listVersions(chapterId: string) {
  return ok(await supabase.from('chapter_versions').select('id, title, content, created_at').eq('chapter_id', chapterId).order('created_at', { ascending: false }).limit(20)) as { id: string; title: string; content: string; created_at: string }[];
}

// Yazar paneli — gerçek kayıtlardan, sunucu tarafında hesaplanır
export type AuthorStats = {
  reads_in_range: number; reads_today: number; reads_week: number; reads_month: number;
  daily_reads: { day: string; n: number }[]; daily_followers: { day: string; n: number }[];
  followers: number; likes: number; comments: number; shelf_adds: number;
  top_book: { id: string; title: string; reads: number } | null;
  top_chapters: { id: string; title: string; book: string; reads: number }[];
  completion: { id: string; title: string; readers: number; completed: number }[];
};
export async function authorStats(days: number): Promise<AuthorStats> {
  return ok(await supabase.rpc('author_stats', { p_days: days })) as AuthorStats;
}
export type ReaderStats = { total_seconds: number; books_completed: number; chapters_read: number; week_seconds: number; streak: number; daily: { day: string; seconds: number }[] };
export async function readerStats(): Promise<ReaderStats> { return ok(await supabase.rpc('reader_stats')) as ReaderStats; }
export async function logReading(seconds: number) { await supabase.rpc('log_reading', { p_seconds: Math.round(seconds) }); }
export async function publishDue() { await supabase.rpc('publish_due'); }
export async function moveChapter(id: string, dir: -1 | 1) {
  const r = await supabase.rpc('move_chapter', { p_chapter: id, p_dir: dir });
  if (r.error) throw new Error(r.error.message);
}

// Rozetler
export type BadgeRow = { key: string; kind: 'reader' | 'writer'; name: string; description: string };
export async function allBadges(): Promise<BadgeRow[]> { return ok(await supabase.from('badges').select('*').order('sort')) as BadgeRow[]; }
export async function earnedBadges(userId: string): Promise<string[]> {
  return (ok(await supabase.from('user_badges').select('badge_key').eq('user_id', userId)) as { badge_key: string }[]).map((x) => x.badge_key);
}
export async function awardBadges(): Promise<string[]> { const r = await supabase.rpc('award_badges'); return r.error ? [] : ((r.data ?? []) as string[]); }

// Yer imi / vurgu / not
export type Highlight = { id: string; para_index: number; quote: string; note: string | null; start_char: number | null; end_char: number | null };
export type BookmarkRow = { id: string; para_index: number; chapter_id: string; quote: string | null };
export async function chapterMarks(chapterId: string) {
  const [h, b] = await Promise.all([
    supabase.from('highlights').select('id, para_index, quote, note, start_char, end_char').eq('chapter_id', chapterId).order('created_at'),
    supabase.from('bookmarks').select('id, para_index, chapter_id, quote').eq('chapter_id', chapterId)]);
  return { highlights: (h.data ?? []) as Highlight[], bookmarks: (b.data ?? []) as BookmarkRow[] };
}
export async function toggleBookmark(userId: string, bookId: string, chapterId: string, para: number, on: boolean, quote?: string) {
  const r = on ? await supabase.from('bookmarks').insert({ user_id: userId, book_id: bookId, chapter_id: chapterId, para_index: para, quote: quote ? quote.slice(0, 200) : null })
    : await supabase.from('bookmarks').delete().eq('user_id', userId).eq('chapter_id', chapterId).eq('para_index', para);
  if (r.error) throw new Error(r.error.message);
}
export async function saveHighlight(userId: string, bookId: string, chapterId: string, para: number, quote: string, note: string | null, range?: { start: number; end: number }) {
  const del = supabase.from('highlights').delete().eq('user_id', userId).eq('chapter_id', chapterId).eq('para_index', para);
  const d = range ? await del.eq('start_char', range.start).eq('end_char', range.end) : await del.is('start_char', null);
  if (d.error) throw new Error(d.error.message);
  const r = await supabase.from('highlights').insert({ user_id: userId, book_id: bookId, chapter_id: chapterId, para_index: para, quote: quote.slice(0, 2000), note, start_char: range?.start ?? null, end_char: range?.end ?? null });
  if (r.error) throw new Error(r.error.message);
}
export async function removeParagraphHighlights(userId: string, chapterId: string, para: number) {
  const r = await supabase.from('highlights').delete().eq('user_id', userId).eq('chapter_id', chapterId).eq('para_index', para);
  if (r.error) throw new Error(r.error.message);
}
export async function removeHighlight(id: string) {
  const r = await supabase.from('highlights').delete().eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
export async function myNotes() {
  return ok(await supabase.from('highlights').select('id, quote, note, created_at, book_id, chapter_id, books(title)').order('created_at', { ascending: false }).limit(100)) as unknown as
    { id: string; quote: string; note: string | null; created_at: string; book_id: string; chapter_id: string; books: { title: string } | null }[];
}

// Editör seçkisi (yalnızca moderatör/yönetici; RLS uygular)
export async function myRole(userId: string): Promise<string> {
  return ((await supabase.from('profiles').select('role').eq('id', userId).single()).data as { role: string } | null)?.role ?? 'user';
}
export async function isPicked(bookId: string) { return !!(await supabase.from('editor_picks').select('book_id').eq('book_id', bookId).maybeSingle()).data; }
export async function setPick(bookId: string, on: boolean) {
  const r = on ? await supabase.from('editor_picks').insert({ book_id: bookId }) : await supabase.from('editor_picks').delete().eq('book_id', bookId);
  if (r.error) throw new Error(r.error.message);
}

// Okuma kulüpleri
export type Club = { id: string; owner_id: string; name: string; description: string; is_public: boolean; kind?: 'public' | 'invite' | 'private'; book_id: string | null; weekly_goal: string | null; member_count: number; created_at: string };
export async function listClubs(): Promise<Club[]> { return ok(await supabase.from('reading_groups').select('id, owner_id, name, description, is_public, kind, book_id, weekly_goal, member_count, created_at').order('member_count', { ascending: false }).limit(50)) as Club[]; }
export async function myClubIds(userId: string): Promise<string[]> {
  return (ok(await supabase.from('group_members').select('group_id').eq('user_id', userId)) as { group_id: string }[]).map((x) => x.group_id);
}
export async function createClub(userId: string, c: { name: string; description: string; is_public: boolean; kind?: 'public' | 'invite' | 'private'; weekly_goal: string | null }): Promise<string> {
  return (ok(await supabase.from('reading_groups').insert({ ...c, owner_id: userId }).select('id').single()) as { id: string }).id;
}
export async function clubMembers(id: string) {
  return ok(await supabase.from('group_members').select('role, user_id, profiles(username)').eq('group_id', id).order('joined_at')) as unknown as { role: string; user_id: string; profiles: { username: string } | null }[];
}
export async function clubPosts(id: string) {
  return ok(await supabase.from('group_posts').select('id, user_id, body, kind, created_at, profiles(username)').eq('group_id', id).order('created_at', { ascending: false }).limit(50)) as unknown as { id: string; user_id: string; body: string; created_at: string; profiles: { username: string } | null }[];
}
export async function clubEvents(id: string) {
  return ok(await supabase.from('group_events').select('id, title, description, starts_at').eq('group_id', id).order('starts_at')) as { id: string; title: string; description: string | null; starts_at: string }[];
}
export async function rpcVoid(fn: string, args: Record<string, unknown>) { const r = await supabase.rpc(fn, args); if (r.error) throw new Error(r.error.message); return r.data; }
export async function insertRow(table: string, row: Record<string, unknown>) { const r = await supabase.from(table).insert(row); if (r.error) throw new Error(r.error.message); }
export async function deleteRow(table: string, match: Record<string, unknown>) { const r = await supabase.from(table).delete().match(match); if (r.error) throw new Error(r.error.message); }
export async function updateRow(table: string, id: string, patch: Record<string, unknown>) { const r = await supabase.from(table).update(patch).eq('id', id); if (r.error) throw new Error(r.error.message); }

// Profil / yükleme
export async function updateProfile(id: string, patch: Partial<Pick<Profile, 'display_name' | 'bio' | 'avatar_url'> & { is_private: boolean; weekly_goal_minutes: number; cover_url: string | null; accent: string | null }>) {
  const r = await supabase.from('profiles').update(patch).eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
export async function uploadImage(bucket: 'covers' | 'avatars' | 'chapter-images' | 'post-images', userId: string, uri: string): Promise<string> {
  const res = await fetch(uri);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > (bucket === 'avatars' ? 2 : 5) * 1048576) throw new Error('Görsel çok büyük (kapak en fazla 5 MB, profil 2 MB).');
  const ext = uri.toLowerCase().includes('.png') ? 'png' : uri.toLowerCase().includes('.webp') ? 'webp' : 'jpg';
  const rnd = Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 8)).join('');
  const path = `${userId}/${Date.now()}-${rnd}.${ext}`;
  const up = await supabase.storage.from(bucket).upload(path, buf, { contentType: ext === 'jpg' ? 'image/jpeg' : `image/${ext}` });
  if (up.error) throw new Error(up.error.message);
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

// Öneriler (nedenli)
export async function recommendations(userId: string): Promise<{ book: Book; reason: string }[]> {
  const { rank } = await import('./recommend');
  const [prog, follows, likes] = await Promise.all([myProgress(), followedAuthorIds(userId), ok(await supabase.from('book_likes').select('book_id').eq('user_id', userId)) as { book_id: string }[]]);
  const seenIds = prog.map((p) => p.book_id); const sigIds = [...new Set([...seenIds, ...likes.map((l) => l.book_id)])].slice(0, 30);
  if (!sigIds.length && !follows.length) return [];
  const [sigBooks, sigTags, pool] = await Promise.all([
    sigIds.length ? listBooks({ ids: sigIds }) : Promise.resolve([] as Book[]),
    sigIds.length ? (ok(await supabase.from('book_tags').select('tag').in('book_id', sigIds)) as { tag: string }[]) : Promise.resolve([] as { tag: string }[]),
    Promise.all([listBooks({ sort: 'popular' }), listBooks({ sort: 'new' }), listBooks({ sort: 'liked' })]).then((a) => a.flat()),
  ]);
  const uniq = [...new Map(pool.map((b) => [b.id, b])).values()];
  const ctags = uniq.length ? (ok(await supabase.from('book_tags').select('book_id, tag').in('book_id', uniq.map((b) => b.id))) as { book_id: string; tag: string }[]) : [];
  const categories: Record<number, number> = {}; for (const b of sigBooks) if (b.category_id !== null) categories[b.category_id] = (categories[b.category_id] ?? 0) + 1;
  const tags: Record<string, number> = {}; for (const t of sigTags) tags[t.tag] = (tags[t.tag] ?? 0) + 1;
  const ranked = rank(uniq.map((b) => ({ id: b.id, authorId: b.author_id, categoryId: b.category_id, categoryName: b.book_categories?.name, tags: ctags.filter((t) => t.book_id === b.id).map((t) => t.tag), popularity: b.read_count })),
    { categories, tags, followedAuthors: new Set(follows), seen: new Set(seenIds), me: userId });
  return ranked.map((r) => ({ book: uniq.find((b) => b.id === r.id)!, reason: r.reason }));
}

// Özel mesajlaşma: ayrıntılar src/lib/chat.ts içinde
export { inbox, unreadMessages, thread, sendMessage, markThreadRead } from './chat';
export type { InboxRow, Msg } from './chat';
export async function userComments(userId: string): Promise<{ id: string; body: string; created_at: string; book_id: string; books: { title: string } | null }[]> {
  return ok(await supabase.from('comments').select('id, body, created_at, book_id, books(title)').eq('user_id', userId).order('created_at', { ascending: false }).limit(10)) as unknown as { id: string; body: string; created_at: string; book_id: string; books: { title: string } | null }[];
}

// Yönetim paneli (yalnızca moderatör/yönetici; yetki sunucuda denetlenir)
export type AdminOverview = { users: number; suspended: number; books: number; removed_books: number; chapters: number; comments: number; open_reports: number; picks: number };
export async function adminOverview(): Promise<AdminOverview> { return ok(await supabase.rpc('admin_overview')) as AdminOverview; }
export type AdminReport = { id: string; target_type: 'book' | 'chapter' | 'comment' | 'user' | 'post' | 'quote' | 'chat_group' | 'group_message' | 'dm_message' | 'group_admin'; target_id: string; reason: string; status: string; created_at: string; reporter: string; summary: string | null; book_id: string | null; owner_id: string | null; owner_name: string | null; same_target: number; evidence: string | null; subject_count: number };
export async function adminReports(status: 'open' | 'resolved' | 'dismissed' | 'all'): Promise<AdminReport[]> { return (ok(await supabase.rpc('admin_reports', { p_status: status })) as AdminReport[]).map((r) => ({ ...r, same_target: Number(r.same_target), subject_count: Number(r.subject_count ?? 0) })); }
export async function adminAct(report: string, action: 'dismiss' | 'resolve' | 'remove', note?: string) { await rpcVoid('admin_act', { p_report: report, p_action: action, p_note: note ?? null }); }
export async function adminRemovedBooks() { return ok(await supabase.rpc('admin_removed_books')) as { id: string; title: string; author: string }[]; }
export async function adminRestoreBook(id: string) { await rpcVoid('admin_restore_book', { p_book: id }); }
export type AdminUser = { id: string; username: string; display_name: string | null; role: string; suspended: boolean; created_at: string; books: number };
export async function adminFindUser(q: string): Promise<AdminUser[]> { return (ok(await supabase.rpc('admin_find_user', { p_q: q })) as AdminUser[]).map((u) => ({ ...u, books: Number(u.books) })); }
export async function adminSetSuspended(id: string, on: boolean, note?: string) { await rpcVoid('admin_set_suspended', { p_user: id, p_on: on, p_note: note ?? null }); }
export async function adminSetRole(id: string, role: 'user' | 'moderator' | 'admin') { await rpcVoid('admin_set_role', { p_user: id, p_role: role }); }
export async function adminLog() { return ok(await supabase.rpc('admin_log')) as { id: string; actor: string | null; action: string; target_type: string | null; target_id: string | null; note: string | null; created_at: string }[]; }
export async function pickedBooks(): Promise<Book[]> { return editorPicks(); }

/** Hesabı kalıcı siler: önce kullanıcının depolama dosyaları, sonra delete_my_account() RPC (tüm veri zincirleme silinir). */
export async function deleteAccount(userId: string): Promise<void> {
  for (const bucket of ['covers', 'avatars', 'chapter-images', 'post-images'] as const) {
    const { data, error } = await supabase.storage.from(bucket).list(userId, { limit: 1000 });
    if (error) throw new Error(error.message);
    if (data?.length) {
      const rm = await supabase.storage.from(bucket).remove(data.map((f) => `${userId}/${f.name}`));
      if (rm.error) throw new Error(rm.error.message);
    }
  }
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw new Error(error.message);
}

// Yaş kapısı: doğum tarihi yalnızca bir kez beyan edilir; sunucu geri vermez, yalnızca durum bilgisi döner.
export async function myAgeStatus(): Promise<{ has_birth_date: boolean; adult: boolean }> { return ok(await supabase.rpc('my_age_status')) as { has_birth_date: boolean; adult: boolean }; }
export async function setBirthDate(d: string): Promise<void> { const r = await supabase.rpc('set_birth_date', { p_date: d }); if (r.error) throw new Error(r.error.message); }

// Puanlama (migration 15)
export async function myRating(me: string, bookId: string): Promise<number | null> {
  const r = await supabase.from('book_ratings').select('stars').eq('book_id', bookId).eq('user_id', me).maybeSingle();
  if (r.error) return null; // tablo henüz yoksa puan alanı gizli kalır
  return r.data?.stars ?? null;
}
export async function rateBook(bookId: string, stars: number) {
  const r = await supabase.rpc('rate_book', { p_book: bookId, p_stars: stars });
  if (r.error) throw new Error(r.error.message);
}
export async function clearRating(me: string, bookId: string) {
  const r = await supabase.from('book_ratings').delete().eq('book_id', bookId).eq('user_id', me);
  if (r.error) throw new Error(r.error.message);
}

/** KVKK: kullanıcının kendi verilerinin tamamı (JSON metin). Yalnızca çağıranın kendi kayıtlarını içerir. */
export async function exportMyData(): Promise<string> {
  const r = await supabase.rpc('export_my_data');
  if (r.error) throw new Error(r.error.message);
  return JSON.stringify(r.data, null, 2);
}

/** Bölüm düzenlenince kayan vurgu/yer imi konumunu (yalnızca kendi kaydı) yeni yerine taşır. */
export async function moveHighlight(id: string, para: number, start: number | null, end: number | null) {
  const r = await supabase.from('highlights').update({ para_index: para, start_char: start, end_char: end }).eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
export async function moveBookmark(id: string, para: number) {
  const r = await supabase.from('bookmarks').update({ para_index: para }).eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
