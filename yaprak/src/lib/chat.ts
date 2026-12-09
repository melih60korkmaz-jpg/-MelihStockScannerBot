import { supabase } from './supabase';
import * as ImagePicker from 'expo-image-picker';

function ok<T>(r: { data: T | null; error: { message: string } | null }): T { if (r.error) throw new Error(r.error.message); return r.data as T; }

export type InboxRow = {
  other_id: string; username: string; display_name: string | null; avatar_url: string | null;
  last_body: string; last_kind: Kind; last_sender: string; last_at: string; unread: number;
  status: 'pending' | 'accepted' | 'declined'; i_started: boolean; muted: boolean; archived: boolean;
};
export type Kind = 'text' | 'image' | 'book' | 'quote' | 'post';
export type Msg = { id: string; sender_id: string; recipient_id: string; body: string; created_at: string; kind: Kind; reply_to: string | null; ref_id: string | null; image_path: string | null; pinned_at: string | null };
export type RequestRow = { other_id: string; username: string; display_name: string | null; avatar_url: string | null; first_body: string; first_kind: Kind; at: string };
export type ThreadInfo = { status: 'pending' | 'accepted' | 'declined' | null; i_started: boolean | null; muted: boolean | null; archived: boolean | null; other_read_upto: string | null; other_online: boolean | null; other_last_seen: string | null };
export type ChatPrefs = { who_can_message: 'everyone' | 'following' | 'friends' | 'nobody'; who_can_invite: 'everyone' | 'friends' | 'nobody'; show_online: boolean; show_last_seen: boolean; read_receipts: boolean; friend_requests: boolean };
export type BlockedRow = { user_id: string; username: string; display_name: string | null; avatar_url: string | null; at: string };

export const kindPreview = (k: Kind, body: string) => k === 'image' ? '📷 Fotoğraf' : k === 'book' ? '📖 Kitap paylaştı' : k === 'quote' ? '❝ Alıntı paylaştı' : k === 'post' ? '📝 Gönderi paylaştı' : body;

export async function inbox(archived = false): Promise<InboxRow[]> { return (ok(await supabase.rpc('inbox2', { p_archived: archived })) as InboxRow[]).map((r) => ({ ...r, unread: Number(r.unread) })); }
export async function unreadMessages(): Promise<number> { const r = await supabase.rpc('unread_messages'); return r.error ? 0 : Number(r.data ?? 0); }
export async function pendingRequests(): Promise<number> { const r = await supabase.rpc('pending_requests'); return r.error ? 0 : Number(r.data ?? 0); }
export async function messageRequests(): Promise<RequestRow[]> { return ok(await supabase.rpc('message_requests')) as RequestRow[]; }
export async function thread(me: string, other: string): Promise<Msg[]> {
  const rows = ok(await supabase.from('messages').select('id, sender_id, recipient_id, body, created_at, kind, reply_to, ref_id, image_path, pinned_at')
    .or(`and(sender_id.eq.${me},recipient_id.eq.${other}),and(sender_id.eq.${other},recipient_id.eq.${me})`).order('created_at', { ascending: false }).limit(100)) as Msg[];
  return rows.reverse();
}
export async function sendMessage(_me: string, other: string, body: string, opts: { kind?: Kind; replyTo?: string | null; ref?: string | null; image?: string | null } = {}) {
  ok(await supabase.rpc('send_dm', { p_to: other, p_body: body.trim(), p_kind: opts.kind ?? 'text', p_reply_to: opts.replyTo ?? null, p_ref: opts.ref ?? null, p_image: opts.image ?? null }));
}
export async function markThreadRead(other: string) { await supabase.rpc('mark_thread_read', { p_other: other }); }
export async function acceptRequest(other: string) { ok(await supabase.rpc('accept_dm', { p_other: other })); }
export async function declineRequest(other: string) { ok(await supabase.rpc('decline_dm', { p_other: other })); }
export async function setThreadState(other: string, s: { archived?: boolean; muted?: boolean }) { ok(await supabase.rpc('set_dm_state', { p_other: other, p_archived: s.archived ?? null, p_muted: s.muted ?? null })); }
export async function threadInfo(other: string): Promise<ThreadInfo | null> { const r = ok(await supabase.rpc('dm_thread_info', { p_other: other })) as ThreadInfo[]; return r[0] ?? null; }
export async function touchPresence() { await supabase.rpc('touch_presence'); }
export async function myChatPrefs(): Promise<ChatPrefs> { return (ok(await supabase.rpc('my_chat_prefs')) as ChatPrefs[])[0]; }
export async function saveChatPrefs(p: ChatPrefs) { ok(await supabase.rpc('set_chat_prefs', { p_msg: p.who_can_message, p_invite: p.who_can_invite, p_online: p.show_online, p_seen: p.show_last_seen, p_receipts: p.read_receipts, p_friend: p.friend_requests })); }
export async function myBlocked(): Promise<BlockedRow[]> { return ok(await supabase.rpc('my_blocked')) as BlockedRow[]; }
export async function unblock(me: string, other: string) { ok(await supabase.from('blocked_users').delete().eq('blocker_id', me).eq('blocked_id', other)); }
export async function pinMessage(id: string, pinned: boolean) { ok(await supabase.rpc('pin_dm_message', { p_id: id, p_pinned: pinned })); }
export async function deleteMessage(id: string) { ok(await supabase.from('messages').delete().eq('id', id)); }

// Özel kovaya görsel yükle; yol döner (herkese açık adres yok).
export async function uploadChatImage(me: string, uri: string): Promise<string> {
  const buf = await (await fetch(uri)).arrayBuffer();
  if (buf.byteLength > 5 * 1048576) throw new Error('Görsel çok büyük (en fazla 5 MB).');
  const low = uri.toLowerCase(); const ext = low.includes('.png') ? 'png' : low.includes('.webp') ? 'webp' : 'jpg';
  const path = `${me}/${Date.now()}.${ext}`;
  const up = await supabase.storage.from('chat-images').upload(path, buf, { contentType: ext === 'jpg' ? 'image/jpeg' : `image/${ext}` });
  if (up.error) throw new Error(up.error.message);
  return path;
}
export async function pickChatImage(): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
  return r.canceled ? null : r.assets[0].uri;
}
const urlCache = new Map<string, { url: string; exp: number }>();
export async function chatImageUrl(path: string): Promise<string | null> {
  const c = urlCache.get(path); if (c && c.exp > Date.now()) return c.url;
  const r = await supabase.storage.from('chat-images').createSignedUrl(path, 3600);
  if (r.error || !r.data) return null;
  urlCache.set(path, { url: r.data.signedUrl, exp: Date.now() + 3300_000 });
  return r.data.signedUrl;
}
/** Üst çubuktaki mesaj simgesi rozeti: okunmamış mesajlar + bekleyen istekler + grup davetleri. */
export async function chatBadge(): Promise<number> { const [a, b, c] = await Promise.all([unreadMessages(), pendingRequests(), supabase.rpc('my_group_invites')]); return a + b + (Array.isArray(c.data) ? c.data.length : 0); }

// Arkadaşlık
export type FriendState = 'none' | 'friends' | 'outgoing' | 'incoming' | 'declined';
export type FriendRow = { user_id: string; username: string; display_name: string | null; avatar_url: string | null; at: string };
export async function friendState(other: string): Promise<FriendState> { return ok(await supabase.rpc('friend_state', { p_other: other })) as FriendState; }
export async function sendFriendRequest(to: string) { ok(await supabase.rpc('send_friend_request', { p_to: to })); }
export async function respondFriend(other: string, accept: boolean) { ok(await supabase.rpc('respond_friend_request', { p_other: other, p_accept: accept })); }
export async function removeFriend(other: string) { ok(await supabase.rpc('remove_friend', { p_other: other })); }
export async function myFriends(kind: 'friends' | 'incoming' | 'outgoing'): Promise<FriendRow[]> { return ok(await supabase.rpc('my_friends', { p_kind: kind })) as FriendRow[]; }

// Bildirim tercihleri ve Rahatsız Etme (sunucuda uygulanır)
export type NotifPrefs = { push_enabled: boolean; t_follows: boolean; t_likes: boolean; t_comments: boolean; t_chapters: boolean; t_messages: boolean; t_friends: boolean; t_groups: boolean; t_reading: boolean;
  dnd_enabled: boolean; dnd_start: string; dnd_end: string; dnd_days: number[]; dnd_level: 'all' | 'important'; snooze_until: string | null; tz: string; in_dnd: boolean };
export async function myNotifPrefs(): Promise<NotifPrefs> { return (ok(await supabase.rpc('my_notif_prefs')) as NotifPrefs[])[0]; }
export async function setNotifPrefs(patch: Partial<Omit<NotifPrefs, 'snooze_until' | 'in_dnd'>> & { snooze_minutes?: number }) { ok(await supabase.rpc('set_notif_prefs', { p: patch })); }
export const deviceTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul'; } catch { return 'Europe/Istanbul'; } };

// Şikâyet (delil kopyasını sunucu alır) ve yaptırımlar
export const REPORT_REASONS = ['Hakaret veya taciz', 'Spam veya reklam', 'Uygunsuz içerik', 'Tehdit'] as const;
export async function reportDmMessage(me: string, msgId: string, reason: string) { ok(await supabase.from('reports').insert({ reporter_id: me, target_type: 'dm_message', target_id: msgId, reason })); }
export type Sanction = { id: string; kind: 'warning' | 'mute' | 'ban'; reason: string; expires_at: string | null; status: 'active' | 'lifted'; active: boolean; created_at: string; appeal_status: 'open' | 'accepted' | 'rejected' | null; appeal_note: string | null };
export async function mySanctions(): Promise<Sanction[]> { return ok(await supabase.rpc('my_sanctions')) as Sanction[]; }
export async function createChatAppeal(sanction: string, message: string) { ok(await supabase.rpc('create_chat_appeal', { p_sanction: sanction, p_message: message })); }
export type AdminSanction = { id: string; user_id: string; username: string; kind: string; reason: string; expires_at: string | null; status: string; created_at: string; by_name: string | null };
export type AdminChatAppeal = { id: string; sanction_id: string; user_id: string; username: string; kind: string; reason: string; message: string; status: string; created_at: string };
export async function adminSanction(user: string, kind: 'warning' | 'mute' | 'ban', hours: number | null, reason: string, report?: string) { return ok(await supabase.rpc('admin_sanction', { p_user: user, p_kind: kind, p_hours: hours, p_reason: reason, p_report: report ?? null })) as string; }
export async function adminLiftSanction(id: string, note?: string) { ok(await supabase.rpc('admin_lift_sanction', { p_id: id, p_note: note ?? null })); }
export async function adminChatSanctions(): Promise<AdminSanction[]> { return ok(await supabase.rpc('admin_chat_sanctions', { p_active: true })) as AdminSanction[]; }
export async function adminChatAppeals(): Promise<AdminChatAppeal[]> { return ok(await supabase.rpc('admin_chat_appeals', { p_status: 'open' })) as AdminChatAppeal[]; }
export async function adminResolveChatAppeal(id: string, accept: boolean, note?: string) { ok(await supabase.rpc('admin_resolve_chat_appeal', { p_id: id, p_accept: accept, p_note: note ?? null })); }
