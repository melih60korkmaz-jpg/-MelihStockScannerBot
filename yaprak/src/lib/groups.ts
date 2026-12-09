import { supabase } from './supabase';
import { Kind } from './chat';

function ok<T>(r: { data: T | null; error: { message: string } | null }): T { if (r.error) throw new Error(r.error.message); return r.data as T; }

export type GKind = 'public' | 'approval' | 'private';
export type Role = 'owner' | 'admin' | 'moderator' | 'member';
export type MyGroup = { id: string; name: string; avatar_url: string | null; kind: GKind; role: Role; status: 'active' | 'closed'; member_count: number; notif_muted: boolean; last_body: string | null; last_kind: GMsgKind | null; last_at: string | null; unread: number };
export type GMsgKind = Kind | 'announcement';
export type GroupInfo = { id: string; owner_id: string; name: string; description: string; category: string; rules: string; avatar_url: string | null; kind: GKind; status: 'active' | 'closed'; member_count: number };
export type Disc = { id: string; name: string; description: string; category: string; kind: GKind; member_count: number; avatar_url: string | null; joined: boolean; requested: boolean };
export type GMsg = { id: string; group_id: string; sender_id: string; body: string; kind: GMsgKind; reply_to: string | null; ref_id: string | null; image_path: string | null; pinned: boolean; created_at: string };
export type Member = { user_id: string; username: string; display_name: string | null; avatar_url: string | null; role: Role; muted_until: string | null };
export type Invite = { group_id: string; name: string; member_count: number; inviter_name: string; at: string };
export type JoinReq = { user_id: string; username: string; display_name: string | null; avatar_url: string | null; at: string };

export const KIND_LABEL: Record<GKind, string> = { public: 'Herkese açık', approval: 'Onaylı', private: 'Davetli' };
export const ROLE_LABEL: Record<Role, string> = { owner: 'Kurucu', admin: 'Yönetici', moderator: 'Moderatör', member: 'Üye' };
export const CATEGORIES = ['Kitap Odaları', 'Genel Sohbet', 'Kitap Severler', 'Roman Dünyası', 'Aşk Romanları', 'Fantastik Dünya', 'Bilim Kurgu', 'Polisiye ve Gizem', 'Korku ve Gerilim', 'Şiir ve Edebiyat', 'Kitap Önerileri', 'Yazarlar Kulübü', 'Yeni Yazarlar', 'Okuma Arkadaşları', 'Gece Okurları'];
export const preview = (k: GMsgKind | null, b: string | null) => !k ? 'Henüz mesaj yok' : k === 'image' ? '📷 Fotoğraf' : k === 'book' ? '📖 Kitap' : k === 'quote' ? '❝ Alıntı' : k === 'post' ? '📝 Gönderi' : k === 'announcement' ? `📢 ${b}` : (b ?? '');

export async function myGroups(): Promise<MyGroup[]> { return (ok(await supabase.rpc('my_chat_groups')) as MyGroup[]).map((g) => ({ ...g, unread: Number(g.unread) })); }
export async function groupInfo(id: string): Promise<GroupInfo | null> { return (ok(await supabase.from('chat_groups').select('id, owner_id, name, description, category, rules, avatar_url, kind, status, member_count').eq('id', id).maybeSingle()) as GroupInfo | null); }
export async function discover(q: string | null, category: string | null): Promise<Disc[]> { return ok(await supabase.rpc('discover_chat_groups', { p_q: q?.trim() || null, p_category: category, p_limit: 40 })) as Disc[]; }
export async function createGroup(g: { name: string; description: string; category: string; rules: string; kind: GKind }): Promise<string> {
  return ok(await supabase.rpc('create_chat_group', { p_name: g.name, p_desc: g.description, p_category: g.category, p_rules: g.rules, p_kind: g.kind })) as string;
}
export async function updateGroup(id: string, g: { name: string; description: string; category: string; rules: string; kind: GKind }) {
  ok(await supabase.rpc('update_chat_group', { p_id: id, p_name: g.name, p_desc: g.description, p_category: g.category, p_rules: g.rules, p_kind: g.kind }));
}
export async function closeGroup(id: string) { ok(await supabase.rpc('close_chat_group', { p_id: id })); }
export async function joinGroup(id: string): Promise<'member' | 'requested'> { return ok(await supabase.rpc('join_chat_group', { p_id: id })) as 'member' | 'requested'; }
export async function joinRequests(id: string): Promise<JoinReq[]> { return ok(await supabase.rpc('group_requests', { p_id: id })) as JoinReq[]; }
export async function respondJoin(id: string, user: string, accept: boolean) { ok(await supabase.rpc('respond_join_request', { p_id: id, p_user: user, p_accept: accept })); }
export async function createLink(id: string, hours: number, uses: number): Promise<string> { return ok(await supabase.rpc('create_group_link', { p_id: id, p_hours: hours, p_uses: uses })) as string; }
export async function joinByLink(code: string): Promise<string> { return ok(await supabase.rpc('join_by_link', { p_code: code.trim() })) as string; }
export async function inviteUser(id: string, user: string) { ok(await supabase.rpc('invite_to_chat_group', { p_id: id, p_user: user })); }
export async function myInvites(): Promise<Invite[]> { return ok(await supabase.rpc('my_group_invites')) as Invite[]; }
export async function respondInvite(id: string, accept: boolean) { ok(await supabase.rpc('respond_group_invite', { p_id: id, p_accept: accept })); }
export async function leaveGroup(id: string) { ok(await supabase.rpc('leave_chat_group', { p_id: id })); }
export async function removeMember(id: string, user: string) { ok(await supabase.rpc('remove_chat_member', { p_id: id, p_user: user })); }
export async function setRole(id: string, user: string, role: Role) { ok(await supabase.rpc('set_chat_member_role', { p_id: id, p_user: user, p_role: role })); }
export async function muteMember(id: string, user: string, minutes: number) { ok(await supabase.rpc('mute_chat_member', { p_id: id, p_user: user, p_minutes: minutes })); }
export async function members(id: string): Promise<Member[]> { return ok(await supabase.rpc('chat_group_members_list', { p_id: id })) as Member[]; }
export async function messages(id: string): Promise<GMsg[]> {
  const rows = ok(await supabase.from('chat_group_messages').select('id, group_id, sender_id, body, kind, reply_to, ref_id, image_path, pinned, created_at').eq('group_id', id).order('created_at', { ascending: false }).limit(100)) as GMsg[];
  return rows.reverse();
}
export async function send(id: string, body: string, o: { kind?: GMsgKind; replyTo?: string | null; ref?: string | null; image?: string | null } = {}) {
  ok(await supabase.rpc('send_group_message', { p_id: id, p_body: body, p_kind: o.kind ?? 'text', p_reply_to: o.replyTo ?? null, p_ref: o.ref ?? null, p_image: o.image ?? null }));
}
export async function deleteMsg(id: string) { ok(await supabase.rpc('delete_group_message', { p_id: id })); }
export async function pin(id: string, pinned: boolean) { ok(await supabase.rpc('pin_group_message', { p_id: id, p_pinned: pinned })); }
export async function setState(id: string, s: { muted?: boolean; read?: boolean }) { ok(await supabase.rpc('set_chat_group_state', { p_id: id, p_muted: s.muted ?? null, p_read: s.read ?? false })); }
export async function reportGroup(me: string, type: 'chat_group' | 'group_message' | 'group_admin', target: string, reason: string, evidence?: string) {
  ok(await supabase.from('reports').insert({ reporter_id: me, target_type: type, target_id: target, reason, evidence: evidence?.slice(0, 1000) ?? null }));
}

// Topluluk odaları
export type Room = { id: string; name: string; description: string; category: string; member_count: number; official: boolean; joined: boolean; book_id: string | null };
export async function discoverRooms(q: string | null, category: string | null): Promise<Room[]> { return ok(await supabase.rpc('discover_rooms', { p_q: q?.trim() || null, p_category: category })) as Room[]; }
export async function createRoom(r: { name: string; description: string; category: string; rules: string }): Promise<string> { return ok(await supabase.rpc('create_chat_room', { p_name: r.name, p_desc: r.description, p_category: r.category, p_rules: r.rules })) as string; }
export async function adminSetRoomStatus(id: string, closed: boolean, note?: string) { ok(await supabase.rpc('admin_set_room_status', { p_id: id, p_closed: closed, p_note: note ?? null })); }
export async function groupIsRoom(id: string): Promise<{ is_room: boolean; official: boolean } | null> { return ok(await supabase.from('chat_groups').select('is_room, official').eq('id', id).maybeSingle()) as { is_room: boolean; official: boolean } | null; }

// Yöneticiyle iletişim
export type Support = { id: string; subject: string; body: string; status: 'open' | 'answered' | 'closed'; admin_reply: string | null; created_at: string; replied_at: string | null };
export type AdminSupport = { id: string; user_id: string; username: string; subject: string; body: string; ref_type: string | null; ref_id: string | null; status: string; admin_reply: string | null; created_at: string };
export async function createSupport(subject: string, body: string, refType?: string, ref?: string): Promise<void> { ok(await supabase.rpc('create_support_request', { p_subject: subject, p_body: body, p_ref_type: refType ?? null, p_ref: ref ?? null })); }
export async function mySupport(): Promise<Support[]> { return ok(await supabase.from('support_requests').select('id, subject, body, status, admin_reply, created_at, replied_at').order('created_at', { ascending: false }).limit(30)) as Support[]; }
export async function adminSupport(status: 'open' | 'answered' | 'closed' | 'all'): Promise<AdminSupport[]> { return ok(await supabase.rpc('admin_support', { p_status: status })) as AdminSupport[]; }
export async function adminReplySupport(id: string, reply: string, close: boolean) { ok(await supabase.rpc('admin_reply_support', { p_id: id, p_reply: reply, p_close: close })); }

export async function chatCreationEnabled(): Promise<boolean> { const r = await supabase.rpc('chat_flags'); return !r.error && !!(r.data as { user_creation: boolean }[])?.[0]?.user_creation; }
export type AdminRoom = { id: string; name: string; description: string; category: string; rules: string; status: 'active' | 'closed'; official: boolean; member_count: number; messages: number; book_id: string | null; owner_name: string | null };
export async function adminRooms(): Promise<AdminRoom[]> { return (ok(await supabase.rpc('admin_rooms')) as AdminRoom[]).map((r) => ({ ...r, messages: Number(r.messages) })); }
export async function adminCreateRoom(r: { name: string; description: string; category: string; rules: string }): Promise<string> { return ok(await supabase.rpc('admin_create_room', { p_name: r.name, p_desc: r.description, p_category: r.category, p_rules: r.rules })) as string; }
export async function adminUpdateRoom(id: string, r: { name: string; description: string; category: string; rules: string }) { ok(await supabase.rpc('admin_update_room', { p_id: id, p_name: r.name, p_desc: r.description, p_category: r.category, p_rules: r.rules })); }
export async function adminToggleRoom(id: string, closed: boolean) { ok(await supabase.rpc('admin_toggle_room', { p_id: id, p_closed: closed })); }
export async function adminSetCreation(on: boolean) { ok(await supabase.rpc('admin_set_chat_creation', { p_on: on })); }
