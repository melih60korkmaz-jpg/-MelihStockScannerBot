// Yaprak 2.0 veri katmanı (migration 8-11). Tüm veriler gerçek Supabase'den gelir.
import { supabase } from './supabase';

type R<T> = { data: T | null; error: { message: string } | null };
function ok<T>(r: R<T>): T { if (r.error) throw new Error(r.error.message); return r.data as T; }
const rpc = async <T>(fn: string, args?: Record<string, unknown>) => ok(await supabase.rpc(fn, args)) as T;

// ===== Okuma hedefleri / seri =====
export type Overview = { streak: number; longest_streak: number; today_seconds: number; week_seconds: number; month_seconds: number; month_books: number; total_seconds: number;
  books_completed: number; chapters_read: number; daily_goal: number; weekly_goal: number; monthly_goal: number; notify_goals: boolean; garden_public: boolean };
export const readerOverview = () => rpc<Overview>('reader_overview');
export const readingCalendar = (from: string, to: string) => rpc<{ day: string; seconds: number }[]>('reading_calendar', { p_from: from, p_to: to });
export async function updateGoals(userId: string, patch: Partial<{ daily_goal_minutes: number; weekly_goal_minutes: number; monthly_book_goal: number; notify_goals: boolean; garden_public: boolean }>) {
  const r = await supabase.from('profiles').update(patch).eq('id', userId); if (r.error) throw new Error(r.error.message);
}
export type Summary = { year: number; books_completed: number; books_started: number; chapters: number; seconds: number; longest_streak: number;
  top_category: { name: string; chapters: number } | null; top_author: { username: string; chapters: number } | null; top_book: { id: string; title: string; chapters: number } | null;
  favorite_book: { id: string; title: string } | null; monthly: { m: number; seconds: number }[] };
export const annualSummary = (year: number) => rpc<Summary>('annual_summary', { p_year: year });

// ===== Alıntılar =====
export type QuoteStyle = { bg?: string; font?: 'serif' | 'sans' | 'italic'; align?: 'left' | 'center' | 'right'; color?: string; tpl?: string };
export type Quote = { id: string; user_id: string; book_id: string; chapter_id: string; body: string; style: QuoteStyle; is_public: boolean; created_at: string;
  books?: { title: string; profiles?: { username: string } | null } | null; profiles?: { username: string } | null };
const QSEL = 'id, user_id, book_id, chapter_id, body, style, is_public, created_at, books(title, profiles!books_author_id_fkey(username)), profiles(username)';
export async function createQuote(userId: string, bookId: string, chapterId: string, body: string, style: QuoteStyle, isPublic: boolean): Promise<string> {
  const r = await supabase.from('quotes').insert({ user_id: userId, book_id: bookId, chapter_id: chapterId, body: body.trim(), style, is_public: isPublic }).select('id').single();
  if (r.error) throw new Error(r.error.message); return (r.data as { id: string }).id;
}
export const myQuotes = async (userId: string) => ok(await supabase.from('quotes').select(QSEL).eq('user_id', userId).order('created_at', { ascending: false }).limit(100)) as unknown as Quote[];
export const bookQuotes = async (bookId: string) => ok(await supabase.from('quotes').select(QSEL).eq('book_id', bookId).eq('is_public', true).order('created_at', { ascending: false }).limit(20)) as unknown as Quote[];
export const deleteQuote = async (id: string) => { const r = await supabase.from('quotes').delete().eq('id', id); if (r.error) throw new Error(r.error.message); };

// ===== Akademi =====
export type Lesson = { id: string; slug: string; title: string; summary: string; body: string; exercise: string | null; minutes: number; sort: number };
export const lessons = async () => ok(await supabase.from('academy_lessons').select('id, slug, title, summary, body, exercise, minutes, sort').eq('published', true).order('sort')) as Lesson[];
export const lessonProgress = async (userId: string) => (ok(await supabase.from('academy_progress').select('lesson_id').eq('user_id', userId)) as { lesson_id: string }[]).map((x) => x.lesson_id);
export async function setLessonDone(userId: string, lessonId: string, done: boolean) {
  const r = done ? await supabase.from('academy_progress').upsert({ user_id: userId, lesson_id: lessonId }) : await supabase.from('academy_progress').delete().match({ user_id: userId, lesson_id: lessonId });
  if (r.error) throw new Error(r.error.message);
}

// ===== Ortak yazarlık =====
export type Collab = { book_id: string; user_id: string; status: 'invited' | 'accepted' | 'declined'; scope: 'all' | 'assigned'; profiles?: { username: string } | null; books?: { title: string; author_id: string } | null };
export const bookCollaborators = async (bookId: string) => ok(await supabase.from('book_collaborators').select('book_id, user_id, status, scope, profiles!book_collaborators_user_id_fkey(username)').eq('book_id', bookId)) as unknown as Collab[];
export const myCollabs = async (userId: string) => ok(await supabase.from('book_collaborators').select('book_id, user_id, status, scope, books(title, author_id)').eq('user_id', userId).neq('status', 'declined')) as unknown as Collab[];
export async function inviteCollaborator(bookId: string, me: string, username: string) {
  const u = ok(await supabase.from('profiles').select('id').eq('username', username.trim().toLowerCase().replace(/^@/, '')).maybeSingle()) as { id: string } | null;
  if (!u) throw new Error('Bu kullanıcı adıyla biri bulunamadı.');
  if (u.id === me) throw new Error('Kendini davet edemezsin.');
  const r = await supabase.from('book_collaborators').insert({ book_id: bookId, user_id: u.id, invited_by: me }); if (r.error) throw new Error(r.error.message.includes('duplicate') ? 'Bu kullanıcı zaten davetli.' : r.error.message);
}
export const answerInvite = async (bookId: string, me: string, accept: boolean) => { const r = await supabase.from('book_collaborators').update({ status: accept ? 'accepted' : 'declined' }).match({ book_id: bookId, user_id: me }); if (r.error) throw new Error(r.error.message); };
export const setCollabScope = async (bookId: string, userId: string, scope: 'all' | 'assigned') => { const r = await supabase.from('book_collaborators').update({ scope }).match({ book_id: bookId, user_id: userId }); if (r.error) throw new Error(r.error.message); };
export const removeCollab = async (bookId: string, userId: string) => { const r = await supabase.from('book_collaborators').delete().match({ book_id: bookId, user_id: userId }); if (r.error) throw new Error(r.error.message); };
export const chapterAssignees = async (bookId: string) => ok(await supabase.from('chapter_assignees').select('chapter_id, user_id, book_chapters!inner(book_id)').eq('book_chapters.book_id', bookId)) as unknown as { chapter_id: string; user_id: string }[];
export async function setAssignee(chapterId: string, userId: string, on: boolean) {
  const r = on ? await supabase.from('chapter_assignees').upsert({ chapter_id: chapterId, user_id: userId }) : await supabase.from('chapter_assignees').delete().match({ chapter_id: chapterId, user_id: userId });
  if (r.error) throw new Error(r.error.message);
}
export type Contribution = { user_id: string; username: string; chapters_edited: number; versions: number };
export const bookContributions = (bookId: string) => rpc<Contribution[]>('book_contributions', { p_book: bookId });
export const coAuthoredBookIds = async (userId: string) => (ok(await supabase.from('book_collaborators').select('book_id').eq('user_id', userId).eq('status', 'accepted')) as { book_id: string }[]).map((x) => x.book_id);
export type Version = { id: string; title: string; content: string; created_at: string; editor_id: string | null; profiles?: { username: string } | null };
export const chapterVersions = async (chapterId: string) => ok(await supabase.from('chapter_versions').select('id, title, content, created_at, editor_id, profiles:editor_id(username)').eq('chapter_id', chapterId).order('created_at', { ascending: false }).limit(30)) as unknown as Version[];

// ===== Yarışmalar =====
export type Contest = { id: string; kind: string; title: string; description: string; rules: string; category_id: number | null; min_chapters: number; editor_weight: number;
  starts_at: string; entries_close_at: string; voting_ends_at: string; announced: boolean };
export const CONTEST_KINDS: Record<string, string> = { author_of_month: 'Ayın yazarı', book_of_week: 'Haftanın kitabı', best_new_author: 'En iyi yeni yazar', best_fantasy: 'En iyi fantastik hikâye',
  best_romance: 'En iyi aşk hikâyesi', best_crime: 'En iyi polisiye', readers_choice: 'Okuyucu favorisi' };
export function contestPhase(c: Contest, now = Date.now()): 'upcoming' | 'entries' | 'voting' | 'ended' {
  if (now < Date.parse(c.starts_at)) return 'upcoming'; if (now < Date.parse(c.entries_close_at)) return 'entries'; if (now < Date.parse(c.voting_ends_at)) return 'voting'; return 'ended';
}
export const contests = async () => ok(await supabase.from('contests').select('*').order('starts_at', { ascending: false }).limit(50)) as Contest[];
export const getContest = async (id: string) => ok(await supabase.from('contests').select('*').eq('id', id).single()) as Contest;
export type Entry = { entry_id: string; book_id: string; title: string; author: string; author_id: string; statement: string | null; votes: number | null; editor_score: number | null; editor_note: string | null; final_score: number | null; rank: number | null };
export const contestResults = (id: string) => rpc<Entry[]>('contest_results', { p_contest: id });
export const myVote = (id: string) => rpc<string | null>('my_vote', { p_contest: id });
export const castVote = (entryId: string) => rpc<void>('cast_vote', { p_entry: entryId });
export const enterContest = async (contestId: string, bookId: string, me: string, statement: string) => { const r = await supabase.from('contest_entries').insert({ contest_id: contestId, book_id: bookId, author_id: me, statement: statement.trim() || null }); if (r.error) throw new Error(r.error.message.includes('duplicate') ? 'Bu yarışmaya zaten başvurdun.' : r.error.message); };
export const withdrawEntry = async (entryId: string) => { const r = await supabase.from('contest_entries').delete().eq('id', entryId); if (r.error) throw new Error(r.error.message); };
export const myEntry = async (contestId: string, me: string) => ok(await supabase.from('contest_entries').select('id, book_id').eq('contest_id', contestId).eq('author_id', me).maybeSingle()) as { id: string; book_id: string } | null;
export const createContest = async (me: string, c: Omit<Contest, 'id' | 'announced'>) => { const r = await supabase.from('contests').insert({ ...c, created_by: me }); if (r.error) throw new Error(r.error.message); };
export const scoreEntry = async (entryId: string, score: number, note: string) => { const r = await supabase.from('contest_entries').update({ editor_score: score, editor_note: note || null }).eq('id', entryId); if (r.error) throw new Error(r.error.message); };
export const announceContest = (id: string) => rpc<void>('contest_announce', { p_contest: id });

// ===== Bahçe =====
export type Tree = { book_id: string; title: string; cover_url: string | null; category: string | null; completed: boolean; read: number; total: number; stage: 1 | 2 | 3 | 4; favorite: boolean; updated_at: string };
export type AuthorTree = { book_id: string; title: string; cover_url: string | null; reads: number; stage: 1 | 2 | 3 | 4 };
export type Garden = { hidden: boolean; owner: boolean; username: string; display_name?: string | null; avatar_url: string | null; theme: string; streak: number; completed: number; hours: number;
  trees: Tree[]; author_trees: AuthorTree[]; visits: number | null; recent_visitors: { username: string; day: string }[] | null };
export const getGarden = (userId: string) => rpc<Garden>('garden', { p_user: userId });
export const visitGarden = (userId: string) => rpc<void>('visit_garden', { p_user: userId });

// ===== Seçimli hikâyeler =====
export type Choice = { id: string; book_id: string; from_chapter_id: string; to_chapter_id: string; label: string; sort: number };
export const bookChoices = async (bookId: string) => ok(await supabase.from('story_choices').select('id, book_id, from_chapter_id, to_chapter_id, label, sort').eq('book_id', bookId).order('sort')) as Choice[];
export const chapterChoices = async (chapterId: string) => ok(await supabase.from('story_choices').select('id, book_id, from_chapter_id, to_chapter_id, label, sort').eq('from_chapter_id', chapterId).order('sort')) as Choice[];
export const addChoice = async (bookId: string, from: string, to: string, label: string, sort = 0) => { const r = await supabase.from('story_choices').insert({ book_id: bookId, from_chapter_id: from, to_chapter_id: to, label: label.trim(), sort }); if (r.error) throw new Error(r.error.message); };
export const deleteChoice = async (id: string) => { const r = await supabase.from('story_choices').delete().eq('id', id); if (r.error) throw new Error(r.error.message); };
export const pickChoice = async (me: string, choice: Choice) => { const r = await supabase.from('reader_choices').upsert({ user_id: me, choice_id: choice.id, book_id: choice.book_id }, { onConflict: 'user_id,choice_id', ignoreDuplicates: true }); if (r.error) throw new Error(r.error.message); };
export const setInteractive = async (bookId: string, on: boolean) => { const r = await supabase.from('books').update({ interactive: on }).eq('id', bookId); if (r.error) throw new Error(r.error.message); };
export const setEnding = async (chapterId: string, on: boolean) => { const r = await supabase.from('book_chapters').update({ is_ending: on }).eq('id', chapterId); if (r.error) throw new Error(r.error.message); };
export type ChoiceStat = { choice_id: string; label: string; from_title: string; to_title: string; picks: number };
export const choiceStats = (bookId: string) => rpc<ChoiceStat[]>('choice_stats', { p_book: bookId });
export const storyChapters = async (bookId: string) => ok(await supabase.from('book_chapters').select('id, title, position, status, is_ending').eq('book_id', bookId).order('position')) as { id: string; title: string; position: number; status: string; is_ending: boolean }[];
export const bookIsInteractive = async (bookId: string) => !!(ok(await supabase.from('books').select('interactive').eq('id', bookId).single()) as { interactive: boolean }).interactive;

// ===== Karakterler =====
export type Character = { id: string; book_id: string; name: string; image_url: string | null; age: string | null; traits: string | null; backstory: string | null; role: string | null; reveal_position: number | null; sort: number; appearance?: string | null; personality?: string | null; goals?: string | null };
export type Relation = { id: string; book_id: string; a_id: string; b_id: string; label: string };
export const characters = async (bookId: string) => ok(await supabase.from('book_characters').select('*').eq('book_id', bookId).order('sort').order('created_at')) as Character[];
export const relations = async (bookId: string) => ok(await supabase.from('character_relations').select('*').eq('book_id', bookId)) as Relation[];
export const saveCharacter = async (bookId: string, c: Partial<Character>) => {
  const row = { book_id: bookId, name: (c.name ?? '').trim(), image_url: c.image_url ?? null, age: c.age || null, traits: c.traits || null, backstory: c.backstory || null, role: c.role || null, reveal_position: c.reveal_position ?? null };
  const r = c.id ? await supabase.from('book_characters').update(row).eq('id', c.id) : await supabase.from('book_characters').insert(row); if (r.error) throw new Error(r.error.message);
};
export const deleteCharacter = async (id: string) => { const r = await supabase.from('book_characters').delete().eq('id', id); if (r.error) throw new Error(r.error.message); };
export const addRelation = async (bookId: string, a: string, b: string, label: string) => { const r = await supabase.from('character_relations').insert({ book_id: bookId, a_id: a, b_id: b, label: label.trim() }); if (r.error) throw new Error(r.error.message); };
export const deleteRelation = async (id: string) => { const r = await supabase.from('character_relations').delete().eq('id', id); if (r.error) throw new Error(r.error.message); };

// ===== Kulüpler =====
export type PlanItem = { id: string; group_id: string; week_start: string; title: string; chapter_from: number | null; chapter_to: number | null; note: string | null };
export const clubPlan = async (groupId: string) => ok(await supabase.from('group_plan').select('id, group_id, week_start, title, chapter_from, chapter_to, note').eq('group_id', groupId).order('week_start', { ascending: false }).limit(12)) as PlanItem[];
export const addPlan = async (groupId: string, me: string, p: { week_start: string; title: string; chapter_from: number | null; chapter_to: number | null; note: string }) => { const r = await supabase.from('group_plan').insert({ group_id: groupId, created_by: me, ...p, note: p.note || null }); if (r.error) throw new Error(r.error.message); };
export const clubProgress = (groupId: string) => rpc<{ user_id: string; username: string; avatar_url: string | null; chapters_read: number; chapters_total: number; completed: boolean }[]>('club_progress', { p_group: groupId });

// ===== Ses =====
export type AudioRow = { chapter_id: string; book_id: string; narrator_id: string; url: string; duration_seconds: number; size_bytes: number | null };
export const chapterAudio = async (chapterId: string) => ok(await supabase.from('chapter_audio').select('chapter_id, book_id, narrator_id, url, duration_seconds, size_bytes').eq('chapter_id', chapterId).maybeSingle()) as AudioRow | null;
export const bookAudio = async (bookId: string) => ok(await supabase.from('chapter_audio').select('chapter_id, book_id, narrator_id, url, duration_seconds, size_bytes').eq('book_id', bookId)) as AudioRow[];
export type Audiobook = { book_id: string; title: string; cover_url: string | null; author: string; author_id: string; chapters: number; seconds: number };
export const audiobooks = () => rpc<Audiobook[]>('audiobooks', { p_limit: 40 });
export async function uploadAudio(userId: string, uri: string): Promise<{ url: string; size: number }> {
  const buf = await (await fetch(uri)).arrayBuffer();
  if (buf.byteLength > 30 * 1048576) throw new Error('Ses dosyası 30 MB sınırını aşıyor. Daha kısa bir kayıt dene.');
  if (buf.byteLength < 2000) throw new Error('Kayıt çok kısa görünüyor.');
  const low = uri.toLowerCase(); const ext = low.includes('.mp3') ? 'mp3' : low.includes('.wav') ? 'wav' : low.includes('.aac') ? 'aac' : 'm4a';
  const type = ext === 'mp3' ? 'audio/mpeg' : ext === 'wav' ? 'audio/wav' : ext === 'aac' ? 'audio/aac' : 'audio/mp4';
  const path = `${userId}/${Date.now()}.${ext}`;
  const up = await supabase.storage.from('chapter-audio').upload(path, buf, { contentType: type }); if (up.error) throw new Error(up.error.message);
  return { url: supabase.storage.from('chapter-audio').getPublicUrl(path).data.publicUrl, size: buf.byteLength };
}
export async function saveChapterAudio(userId: string, chapterId: string, bookId: string, url: string, seconds: number, size: number) {
  const r = await supabase.from('chapter_audio').upsert({ chapter_id: chapterId, book_id: bookId, narrator_id: userId, url, duration_seconds: Math.max(1, Math.round(seconds)), size_bytes: size }); if (r.error) throw new Error(r.error.message);
}
export const removeChapterAudio = async (chapterId: string) => { const r = await supabase.from('chapter_audio').delete().eq('chapter_id', chapterId); if (r.error) throw new Error(r.error.message); };
export const getAudioProgress = async (chapterId: string) => ok(await supabase.from('audio_progress').select('position_seconds, completed').eq('chapter_id', chapterId).maybeSingle()) as { position_seconds: number; completed: boolean } | null;
export const saveAudioProgress = async (me: string, chapterId: string, pos: number, completed: boolean) => { await supabase.from('audio_progress').upsert({ user_id: me, chapter_id: chapterId, position_seconds: pos, completed, updated_at: new Date().toISOString() }); };

// ===== Topluluk =====
export type FeedItem = { type: 'post' | 'chapter'; id: string; created_at: string; author_id: string; username: string; avatar_url: string | null; kind: string | null; body: string | null;
  book_id: string | null; book_title: string | null; chapter_id: string | null; chapter_title: string | null; quote_id: string | null; event_at: string | null; like_count: number; comment_count: number; liked: boolean };
export const homeFeed = (before?: string) => rpc<FeedItem[]>('home_feed', { p_limit: 30, p_before: before ?? null });
export async function createPost(me: string, p: { kind: 'post' | 'announcement' | 'discussion' | 'quote' | 'event' | 'recommendation'; body: string; book_id?: string | null; quote_id?: string | null; event_at?: string | null }) {
  const r = await supabase.from('posts').insert({ author_id: me, kind: p.kind, body: p.body.trim(), book_id: p.book_id ?? null, quote_id: p.quote_id ?? null, event_at: p.event_at ?? null }); if (r.error) throw new Error(r.error.message);
}
export type Post = { status?: 'published' | 'draft'; visibility?: 'everyone' | 'followers'; comments_off?: boolean; pinned_at?: string | null; place?: string | null; id: string; author_id: string; kind: string; body: string; book_id: string | null; quote_id: string | null; event_at: string | null; like_count: number; comment_count: number; created_at: string; edited_at?: string | null; profiles?: { username: string; avatar_url: string | null } | null; books?: { title: string } | null; quotes?: { body: string; style: QuoteStyle } | null };
const PSEL = 'id, author_id, kind, body, book_id, quote_id, event_at, like_count, comment_count, created_at, edited_at, status, visibility, comments_off, pinned_at, place, profiles!posts_author_id_fkey(username, avatar_url), books(title), quotes(body, style)';
export const getPost = async (id: string) => ok(await supabase.from('posts').select(PSEL).eq('id', id).single()) as unknown as Post;
export const bookDiscussions = async (bookId: string) => ok(await supabase.from('posts').select(PSEL).eq('book_id', bookId).eq('kind', 'discussion').order('created_at', { ascending: false }).limit(20)) as unknown as Post[];
export const bookRecommendations = async (bookId: string) => ok(await supabase.from('posts').select(PSEL).eq('book_id', bookId).eq('kind', 'recommendation').order('created_at', { ascending: false }).limit(10)) as unknown as Post[];
export const userPosts = async (userId: string) => ok(await supabase.from('posts').select(PSEL).eq('author_id', userId).order('created_at', { ascending: false }).limit(30)) as unknown as Post[];
export const isPostLiked = async (postId: string, me: string) => !!(ok(await supabase.from('post_likes').select('post_id').match({ post_id: postId, user_id: me }).maybeSingle()));
export const setPostLike = async (postId: string, me: string, on: boolean) => { const r = on ? await supabase.from('post_likes').insert({ post_id: postId, user_id: me }) : await supabase.from('post_likes').delete().match({ post_id: postId, user_id: me }); if (r.error && !/duplicate/.test(r.error.message)) throw new Error(r.error.message); };
export const postComments = async (postId: string) => ok(await supabase.from('post_comments').select('id, user_id, body, created_at, profiles(username)').eq('post_id', postId).order('created_at').limit(100)) as unknown as { id: string; user_id: string; body: string; created_at: string; profiles?: { username: string } | null }[];
export const addPostComment = async (postId: string, me: string, body: string) => { const r = await supabase.from('post_comments').insert({ post_id: postId, user_id: me, body: body.trim() }); if (r.error) throw new Error(r.error.message); };
export const deletePost = async (id: string) => { const r = await supabase.from('posts').delete().eq('id', id); if (r.error) throw new Error(r.error.message); };
export const deletePostComment = async (id: string) => { const r = await supabase.from('post_comments').delete().eq('id', id); if (r.error) throw new Error(r.error.message); };
export const hasPublishedBook = async (me: string) => ((ok(await supabase.from('books').select('id').eq('author_id', me).eq('visibility', 'published').limit(1)) as { id: string }[]).length > 0);
export async function uploadCoverImage(userId: string, uri: string): Promise<string> {
  const buf = await (await fetch(uri)).arrayBuffer();
  if (buf.byteLength > 5 * 1048576) throw new Error('Görsel 5 MB sınırını aşıyor.');
  const path = `${userId}/${Date.now()}.png`;
  const up = await supabase.storage.from('covers').upload(path, buf, { contentType: 'image/png' }); if (up.error) throw new Error(up.error.message);
  return supabase.storage.from('covers').getPublicUrl(path).data.publicUrl;
}
export async function setBookCover(bookId: string, url: string) { const r = await supabase.from('books').update({ cover_url: url }).eq('id', bookId); if (r.error) throw new Error(r.error.message); }
