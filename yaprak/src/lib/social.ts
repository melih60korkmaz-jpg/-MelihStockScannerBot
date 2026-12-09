import { supabase } from './supabase';

function ok<T>(r: { data: T | null; error: { message: string } | null }): T { if (r.error) throw new Error(r.error.message); return r.data as T; }

export type FollowState = 'none' | 'following' | 'requested' | 'incoming';
export type PersonRow = { user_id: string; username: string; display_name: string | null; avatar_url: string | null };
export type FollowRequest = PersonRow & { at: string };

export async function followState(other: string): Promise<FollowState> { return ok(await supabase.rpc('follow_state', { p_other: other })) as FollowState; }
/** Açık hesapta anında takip, gizli hesapta istek gönderir; sonucu döndürür. */
export async function followUser(target: string): Promise<'following' | 'requested'> { return ok(await supabase.rpc('follow_user', { p_target: target })) as 'following' | 'requested'; }
export async function unfollowUser(target: string) { ok(await supabase.rpc('unfollow_user', { p_target: target })); }
export async function myFollowRequests(): Promise<FollowRequest[]> { return ok(await supabase.rpc('my_follow_requests')) as FollowRequest[]; }
export async function pendingFollowRequests(): Promise<number> { return ok(await supabase.rpc('pending_follow_requests')) as number; }
export async function respondFollow(requester: string, accept: boolean) { ok(await supabase.rpc('respond_follow_request', { p_requester: requester, p_accept: accept })); }
export async function removeFollower(follower: string) { ok(await supabase.rpc('remove_follower', { p_follower: follower })); }
export async function muteUser(target: string) { ok(await supabase.rpc('mute_user', { p_target: target })); }
export async function unmuteUser(target: string) { ok(await supabase.rpc('unmute_user', { p_target: target })); }
export async function myMuted(): Promise<PersonRow[]> { return ok(await supabase.rpc('my_muted')) as PersonRow[]; }
