// Saf mantık (React Native/Supabase bağımlılığı yok; birim test edilebilir)
export type ThreadComment = { id: string; user_id: string; body: string; created_at: string; parent_id: string | null; profiles?: { username: string } | null; like_count?: number; liked?: boolean };
/** Yorum listesini üst yorum + cevaplar biçiminde düzenler. */
export function nestComments(list: ThreadComment[]): (ThreadComment & { replies: ThreadComment[] })[] {
  const top = list.filter((c) => !c.parent_id).map((c) => ({ ...c, replies: [] as ThreadComment[] }));
  const byId = new Map(top.map((c) => [c.id, c]));
  for (const c of list) if (c.parent_id) byId.get(c.parent_id)?.replies.push(c);
  return top;
}
