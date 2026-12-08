import { supabase } from './supabase';
import { safeTerm } from './format';
import type { Book, Category, Chapter, Comment, Profile } from './types';

const BOOK_SEL = '*, profiles!books_author_id_fkey(username, display_name), book_categories!books_category_id_fkey(name)';
export const PAGE = 20;

function ok<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export type BookSort = 'popular' | 'new' | 'liked';
export type BookFilter = { sort?: BookSort; status?: 'ongoing' | 'completed'; categoryId?: number; q?: string; authorId?: string; page?: number; ids?: string[]; free?: boolean; minChapters?: number };

export async function listBooks(f: BookFilter = {}): Promise<Book[]> {
  const term = f.q ? safeTerm(f.q) : '';
  // Arama varken sonuçlar benzerlik sırasıyla gelir (yazım hatası toleranslı, RPC); sayfalama yok (en çok 50)
  let q = term
    ? supabase.rpc('search_books', { q: term, p_limit: 50 }).select(BOOK_SEL)
    : supabase.from('books').select(BOOK_SEL).eq('visibility', 'published');
  if (f.status) q = q.eq('status', f.status);
  if (f.categoryId) q = q.or(`category_id.eq.${f.categoryId},subcategory_id.eq.${f.categoryId}`);
  if (f.authorId) q = q.eq('author_id', f.authorId);
  if (f.ids) q = q.in('id', f.ids.length ? f.ids : ['00000000-0000-0000-0000-000000000000']);
  if (f.free !== undefined) q = q.eq('is_free', f.free);
  if (f.minChapters) q = q.gte('chapter_count', f.minChapters);
  if (term) return ok(await q) as unknown as Book[];
  const sort = f.sort ?? 'new';
  q = sort === 'popular' ? q.order('read_count', { ascending: false })
    : sort === 'liked' ? q.order('like_count', { ascending: false })
    : q.order('published_at', { ascending: false });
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
    .eq('status', 'published').eq('books.visibility', 'published').order('published_at', { ascending: false }).limit(10)) as never;
}

export async function searchUsers(term: string): Promise<AuthorLite[]> {
  const t = safeTerm(term);
  if (!t) return [];
  return ok(await supabase.rpc('search_profiles', { q: t, p_limit: 10 })) as AuthorLite[];
}
export async function getProfile(id: string): Promise<Profile> {
  return ok(await supabase.from('profiles').select('id, username, display_name, bio, avatar_url').eq('id', id).single()) as Profile;
}
export async function followCounts(id: string) {
  const [a, b] = await Promise.all([
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('followee_id', id),
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', id),
  ]);
  return { followers: a.count ?? 0, following: b.count ?? 0 };
}
export async function isFollowing(me: string, other: string): Promise<boolean> {
  const r = await supabase.from('follows').select('follower_id').eq('follower_id', me).eq('followee_id', other).maybeSingle();
  return !!r.data;
}
export async function setFollow(me: string, other: string, on: boolean) {
  const r = on ? await supabase.from('follows').insert({ follower_id: me, followee_id: other })
    : await supabase.from('follows').delete().eq('follower_id', me).eq('followee_id', other);
  if (r.error) throw new Error(r.error.message);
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
  return (ok(await supabase.from('shelf_books').select('book_id').eq('shelf_id', shelfId).order('added_at', { ascending: false })) as { book_id: string }[]).map((x) => x.book_id);
}
export async function shelvesContaining(bookId: string): Promise<string[]> {
  return (ok(await supabase.from('shelf_books').select('shelf_id').eq('book_id', bookId)) as { shelf_id: string }[]).map((x) => x.shelf_id);
}
export async function toggleShelf(shelfId: string, bookId: string, on: boolean) {
  const r = on ? await supabase.from('shelf_books').insert({ shelf_id: shelfId, book_id: bookId })
    : await supabase.from('shelf_books').delete().eq('shelf_id', shelfId).eq('book_id', bookId);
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
export async function listComments(bookId: string): Promise<Comment[]> {
  return ok(await supabase.from('comments').select('id, user_id, body, pinned, created_at, profiles(username)').eq('book_id', bookId)
    .is('parent_id', null).order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(50)) as unknown as Comment[];
}
export async function addComment(bookId: string, userId: string, body: string) {
  const r = await supabase.from('comments').insert({ book_id: bookId, user_id: userId, body: body.trim() });
  if (r.error) throw new Error(r.error.message);
}
export async function setPinned(id: string, pinned: boolean) {
  const r = await supabase.from('comments').update({ pinned }).eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
export async function report(userId: string, type: 'book' | 'chapter' | 'comment' | 'user', targetId: string, reason: string) {
  const r = await supabase.from('reports').insert({ reporter_id: userId, target_type: type, target_id: targetId, reason });
  if (r.error) throw new Error(r.error.message);
}

// Bildirimler
export type Notif = { id: string; type: string; read: boolean; created_at: string; book_id: string | null; actor: { username: string } | null; books: { title: string } | null };
export async function listNotifications(): Promise<Notif[]> {
  return ok(await supabase.from('notifications').select('id, type, read, created_at, book_id, actor:profiles!notifications_actor_id_fkey(username), books(title)')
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
export type BookInput = { title: string; description: string; category_id: number | null; subcategory_id: number | null; status: 'ongoing' | 'completed'; visibility: 'draft' | 'published'; mature: boolean; cover_url: string | null };
export async function saveBook(userId: string, id: string | null, input: BookInput, tags: string[]): Promise<string> {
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
export async function saveChapter(id: string, patch: { title?: string; content?: string; status?: 'draft' | 'published' }) {
  const r = await supabase.from('book_chapters').update(patch).eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
export async function deleteChapter(id: string) {
  const r = await supabase.from('book_chapters').delete().eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
export async function listVersions(chapterId: string) {
  return ok(await supabase.from('chapter_versions').select('id, title, content, created_at').eq('chapter_id', chapterId).order('created_at', { ascending: false }).limit(20)) as { id: string; title: string; content: string; created_at: string }[];
}

// Yazar paneli — gerçek kayıtlardan hesaplanır
export async function authorStats(userId: string, sinceDays: number) {
  const since = new Date(Date.now() - sinceDays * 864e5).toISOString();
  const books = await myBooks(userId);
  const ids = books.map((b) => b.id);
  const none = '00000000-0000-0000-0000-000000000000';
  const [reads, followers, shelf] = await Promise.all([
    supabase.from('chapter_reads').select('*', { count: 'exact', head: true }).in('book_id', ids.length ? ids : [none]).gte('first_read_at', since),
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('followee_id', userId),
    supabase.from('shelf_books').select('*', { count: 'exact', head: true }).in('book_id', ids.length ? ids : [none]),
  ]);
  const sum = (k: 'read_count' | 'like_count' | 'comment_count') => books.reduce((s, b) => s + b[k], 0);
  const top = [...books].sort((a, b) => b.read_count - a.read_count)[0] ?? null;
  return { books, totalReads: sum('read_count'), likes: sum('like_count'), comments: sum('comment_count'),
    readsInRange: reads.count ?? 0, followers: followers.count ?? 0, shelfAdds: shelf.count ?? 0, top };
}

// Profil / yükleme
export async function updateProfile(id: string, patch: Partial<Pick<Profile, 'display_name' | 'bio' | 'avatar_url'>>) {
  const r = await supabase.from('profiles').update(patch).eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
export async function uploadImage(bucket: 'covers' | 'avatars', userId: string, uri: string): Promise<string> {
  const res = await fetch(uri);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > (bucket === 'covers' ? 5 : 2) * 1048576) throw new Error('Görsel çok büyük (kapak en fazla 5 MB, profil 2 MB).');
  const ext = uri.toLowerCase().includes('.png') ? 'png' : uri.toLowerCase().includes('.webp') ? 'webp' : 'jpg';
  const path = `${userId}/${Date.now()}.${ext}`;
  const up = await supabase.storage.from(bucket).upload(path, buf, { contentType: ext === 'jpg' ? 'image/jpeg' : `image/${ext}` });
  if (up.error) throw new Error(up.error.message);
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
