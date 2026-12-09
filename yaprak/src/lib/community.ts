import { supabase } from './supabase';
import { uploadImage } from './api';
import type { ThreadComment } from './thread.ts';
export { nestComments } from './thread.ts';
export type { ThreadComment } from './thread.ts';

export type FeedFilter = 'all' | 'following' | 'books' | 'quotes' | 'authors';
export const FEED_FILTERS: [FeedFilter, string][] = [['following', 'Takip Edilenler'], ['all', 'Keşfet'], ['books', 'Kitap paylaşımları'], ['quotes', 'Alıntılar'], ['authors', 'Yazar günlükleri']];
export const KIND_LABEL: Record<string, string> = { post: 'Gönderi', announcement: 'Yazar duyurusu', discussion: 'Tartışma', quote: 'Alıntı', event: 'Etkinlik', recommendation: 'Kitap önerisi' };
export const MAX_IMAGES = 6;

export type CommunityPost = {
  id: string; created_at: string; rank: number; author_id: string; username: string; avatar_url: string | null; kind: string; body: string; edited_at: string | null;
  book_id: string | null; book_title: string | null; book_cover: string | null; quote_id: string | null; tagged_author_id: string | null; tagged_username: string | null;
  like_count: number; comment_count: number; liked: boolean; saved: boolean; followed: boolean; media: string[];
  pinned?: boolean; comments_off?: boolean; visibility?: 'everyone' | 'followers'; place?: string | null;
};
export const FEED_PAGE = 20;

export async function communityFeed(filter: FeedFilter, beforeRank?: number | null): Promise<CommunityPost[]> {
  const r = await supabase.rpc('community_feed', { p_filter: filter, p_limit: FEED_PAGE, p_before_rank: beforeRank ?? null });
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []) as CommunityPost[];
}

/** Görselleri yükler, sonra gönderiyi ve görselleri sunucuda tek işlemde oluşturur. Yarıda kalırsa yüklenen görseller silinir. */
export async function createPostWithImages(me: string, p: { kind: 'post' | 'announcement' | 'recommendation' | 'discussion'; body: string; book_id?: string | null; tagged_author_id?: string | null; uris: string[]; status?: 'published' | 'draft'; visibility?: 'everyone' | 'followers'; comments_off?: boolean; place?: string | null }): Promise<string> {
  const urls: string[] = [];
  try {
    for (const u of p.uris.slice(0, MAX_IMAGES)) urls.push(await uploadImage('post-images', me, u));
    const r = await supabase.rpc('create_post_media', { p_kind: p.kind, p_body: p.body.trim(), p_book: p.book_id ?? null, p_tagged: p.tagged_author_id ?? null, p_urls: urls, p_status: p.status ?? 'published', p_visibility: p.visibility ?? 'everyone', p_comments_off: p.comments_off ?? false, p_place: p.place ?? null });
    if (r.error) throw new Error(r.error.message);
    return r.data as string;
  } catch (e) {
    const paths = urls.map((u) => u.split('/post-images/')[1]).filter(Boolean);
    if (paths.length) await supabase.storage.from('post-images').remove(paths).catch(() => {});
    throw e;
  }
}

export async function setPostSaved(postId: string, me: string, on: boolean) {
  const r = on ? await supabase.from('post_saves').insert({ post_id: postId, user_id: me }) : await supabase.from('post_saves').delete().match({ post_id: postId, user_id: me });
  if (r.error && !/duplicate/i.test(r.error.message)) throw new Error(r.error.message);
}
export const isPostSaved = async (postId: string, me: string) => { const r = await supabase.from('post_saves').select('post_id').match({ post_id: postId, user_id: me }).maybeSingle(); if (r.error) throw new Error(r.error.message); return !!r.data; };
export async function editPostBody(postId: string, body: string) {
  const r = await supabase.from('posts').update({ body: body.trim() }).eq('id', postId);
  if (r.error) throw new Error(r.error.message);
}
export async function postMedia(postId: string): Promise<string[]> {
  const r = await supabase.from('post_media').select('url').eq('post_id', postId).order('position');
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []).map((m) => m.url as string);
}
export type CommentSort = 'new' | 'old' | 'top';
export async function postThread(postId: string, sort: CommentSort = 'old'): Promise<ThreadComment[]> {
  const r = await supabase.rpc('post_comments_list', { p_post: postId, p_sort: sort });
  if (r.error) throw new Error(r.error.message);
  return ((r.data ?? []) as { id: string; user_id: string; username: string; body: string; created_at: string; parent_id: string | null; like_count: number; liked: boolean }[])
    .map((c) => ({ id: c.id, user_id: c.user_id, body: c.body, created_at: c.created_at, parent_id: c.parent_id, profiles: { username: c.username }, like_count: c.like_count, liked: c.liked }));
}
export async function setCommentLike(commentId: string, me: string, on: boolean) {
  const r = on ? await supabase.from('comment_likes').insert({ comment_id: commentId, user_id: me }) : await supabase.from('comment_likes').delete().eq('comment_id', commentId).eq('user_id', me);
  if (r.error && !/duplicate/i.test(r.error.message)) throw new Error(r.error.message);
}
export async function updatePostOptions(id: string, patch: { pinned_at?: string | null; comments_off?: boolean; visibility?: 'everyone' | 'followers'; status?: 'published' | 'draft' }) {
  const r = await supabase.from('posts').update(patch).eq('id', id);
  if (r.error) throw new Error(r.error.message);
}
export async function addReply(postId: string, me: string, body: string, parentId?: string | null) {
  const r = await supabase.from('post_comments').insert({ post_id: postId, user_id: me, body: body.trim(), parent_id: parentId ?? null });
  if (r.error) throw new Error(r.error.message);
}
export async function findUserByUsername(name: string): Promise<{ id: string; username: string } | null> {
  const u = name.trim().replace(/^@/, '').toLowerCase();
  if (!u) return null;
  const r = await supabase.from('profiles').select('id, username').eq('username', u).maybeSingle();
  if (r.error) throw new Error(r.error.message);
  return r.data as { id: string; username: string } | null;
}

export type PostScope = 'tag' | 'search' | 'popular' | 'new' | 'photos' | 'author' | 'tagged' | 'drafts' | 'foryou';
export async function postsList(scope: PostScope, arg: string | null, beforeRank?: number | null): Promise<CommunityPost[]> {
  const r = await supabase.rpc('posts_list', { p_scope: scope, p_arg: arg, p_limit: FEED_PAGE, p_before: beforeRank ?? null });
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []) as CommunityPost[];
}
export type TagRow = { tag: string; n: number };
export async function trendingTags(): Promise<TagRow[]> { const r = await supabase.rpc('trending_hashtags', { p_limit: 12 }); if (r.error) throw new Error(r.error.message); return (r.data ?? []) as TagRow[]; }
export async function searchTags(q: string): Promise<TagRow[]> { const r = await supabase.rpc('search_hashtags', { p_q: q }); if (r.error) throw new Error(r.error.message); return (r.data ?? []) as TagRow[]; }
export type SuggestedUser = { id: string; username: string; display_name: string | null; avatar_url: string | null; followers: number; posts: number };
export async function suggestedUsers(): Promise<SuggestedUser[]> { const r = await supabase.rpc('suggested_users', { p_limit: 10 }); if (r.error) throw new Error(r.error.message); return (r.data ?? []) as SuggestedUser[]; }
export async function profilePostCount(id: string): Promise<number> { const r = await supabase.rpc('profile_post_count', { p_user: id }); if (r.error) throw new Error(r.error.message); return r.data as number; }
