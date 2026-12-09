import { supabase } from './supabase';
import { type Anchor, parseAnchor } from './anchor';

export type InlineComment = { id: string; user_id: string; username: string; body: string | null; anchor: Anchor; is_spoiler: boolean; like_count: number; liked: boolean; reply_count: number; created_at: string; locked: boolean };

export async function listInline(chapterId: string): Promise<InlineComment[]> {
  const r = await supabase.rpc('chapter_inline_comments', { p_chapter: chapterId });
  if (r.error) throw new Error(r.error.message);
  const out: InlineComment[] = [];
  for (const x of (r.data ?? []) as (Omit<InlineComment, 'anchor'> & { anchor: unknown; reply_count: number | string })[]) {
    const anchor = parseAnchor(x.anchor); if (!anchor) continue;
    out.push({ ...x, anchor, reply_count: Number(x.reply_count) });
  }
  return out;
}
export async function addInline(bookId: string, userId: string, chapterId: string, body: string, anchor: Anchor, isSpoiler: boolean) {
  const r = await supabase.from('comments').insert({ book_id: bookId, user_id: userId, chapter_id: chapterId, body: body.trim(), anchor, is_spoiler: isSpoiler });
  if (r.error) throw new Error(r.error.message);
}
export async function setCommentLike(commentId: string, userId: string, on: boolean) {
  const r = on ? await supabase.from('book_comment_likes').insert({ comment_id: commentId, user_id: userId })
    : await supabase.from('book_comment_likes').delete().eq('comment_id', commentId).eq('user_id', userId);
  if (r.error && r.error.code !== '23505') throw new Error(r.error.message);
}
