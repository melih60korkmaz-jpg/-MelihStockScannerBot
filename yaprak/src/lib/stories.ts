import { supabase } from './supabase';
import * as ImagePicker from 'expo-image-picker';

function ok<T>(r: { data: T | null; error: { message: string } | null }): T { if (r.error) throw new Error(r.error.message); return r.data as T; }

export const STORY_BG = { plum: ['#382820', '#79533D'], forest: ['#1F4D3A', '#3F8A63'], sea: ['#15506E', '#3B8FB5'], sunset: ['#B4472F', '#E8A24B'], night: ['#211914', '#3B2B21'], sand: ['#C99A6B', '#EDE0D0'] } as const;
export type StoryBg = keyof typeof STORY_BG;
export const BG_KEYS = Object.keys(STORY_BG) as StoryBg[];
export const REACTIONS = ['❤️', '😂', '😮', '😢', '👏', '🔥'] as const;
export type Audience = 'everyone' | 'followers' | 'friends' | 'close_friends' | 'selected';
export const AUDIENCES: { v: Audience; label: string; hint: string }[] = [
  { v: 'everyone', label: 'Herkes', hint: 'Giriş yapmış herkes görebilir' },
  { v: 'followers', label: 'Takipçiler', hint: 'Seni takip edenler ve arkadaşların' },
  { v: 'friends', label: 'Arkadaşlar', hint: 'Yalnızca arkadaşların' },
  { v: 'close_friends', label: 'Yakın arkadaşlarım', hint: 'Yalnızca yakın arkadaş listendekiler' },
  { v: 'selected', label: 'Seçtiğim kişiler', hint: 'Yalnızca seçtiğin kişiler (en fazla 50)' },
];
export type Overlay = { t: string; x: number; y: number; s: number; c: string };
export type StoryTag = { type: 'user' | 'book'; id: string; label: string };
export const OVERLAY_COLORS = ['#FFFFFF', '#111111', '#FFD54A', '#FF6B6B', '#6BD6FF', '#9BE564', '#E0A3FF'] as const;
export type Story = { id: string; kind: 'image' | 'text' | 'book' | 'quote' | 'post'; body: string; bg: StoryBg | null; media_path: string | null; ref_id: string | null; place: string | null; audience: Audience; created_at: string; expires_at: string; seen: boolean; my_reaction: string | null; views: number | null; reactions: number | null; overlays: Overlay[]; tags: StoryTag[] };
export type TrayRow = { author_id: string; username: string; display_name: string | null; avatar_url: string | null; total: number; unseen: number; latest_at: string; is_me: boolean };
export type ArchiveRow = { id: string; kind: Story['kind']; body: string; bg: StoryBg | null; media_path: string | null; created_at: string; expires_at: string; views: number };
export type Viewer = { user_id: string; username: string; display_name: string | null; avatar_url: string | null; viewed_at: string; emoji: string | null };
export type HighlightRow = { id: string; title: string; cover_story: string; cover_path: string | null; cover_kind: string; cover_bg: StoryBg | null; total: number };
export type HlStory = Pick<Story, 'id' | 'kind' | 'body' | 'bg' | 'media_path' | 'ref_id' | 'place' | 'created_at' | 'overlays' | 'tags'>;

export async function storyTray(): Promise<TrayRow[]> { return ok(await supabase.rpc('story_tray')) as TrayRow[]; }
export async function authorStories(author: string): Promise<Story[]> { return ok(await supabase.rpc('author_stories', { p_author: author })) as Story[]; }
export async function myStoryArchive(): Promise<ArchiveRow[]> { return ok(await supabase.rpc('my_story_archive')) as ArchiveRow[]; }
export async function storyViewers(id: string): Promise<Viewer[]> { return ok(await supabase.rpc('story_viewers', { p_story: id })) as Viewer[]; }
export async function markViewed(id: string) { await supabase.rpc('story_mark_viewed', { p_story: id }); }
export async function reactStory(id: string, emoji: string | null) { ok(await supabase.rpc('story_react', { p_story: id, p_emoji: emoji })); }
export async function deleteStory(id: string) { ok(await supabase.from('stories').delete().eq('id', id)); }
export async function createStory(a: { kind: 'text' | 'image' | 'book' | 'post'; body: string; bg?: StoryBg; media?: string; ref?: string; place?: string; audience: Audience; overlays?: Overlay[]; tags?: StoryTag[]; selected?: string[] }): Promise<string> {
  return ok(await supabase.rpc('create_story', { p_kind: a.kind, p_body: a.body, p_bg: a.bg ?? null, p_media: a.media ?? null, p_ref: a.ref ?? null, p_place: a.place ?? null, p_audience: a.audience,
    p_overlays: a.overlays ?? [], p_tags: a.tags ?? [], p_selected: a.selected ?? [] })) as string;
}
export type Person = { user_id: string; username: string; display_name: string | null; avatar_url: string | null };
export async function myCloseFriends(): Promise<Person[]> { return ok(await supabase.rpc('my_close_friends')) as Person[]; }
export async function setCloseFriend(id: string, on: boolean) { ok(await supabase.rpc('set_close_friend', { p_friend: id, p_on: on })); }
export async function myStoryHidden(): Promise<Person[]> { return ok(await supabase.rpc('my_story_hidden')) as Person[]; }
export async function hideStoriesFrom(id: string, on: boolean) { ok(await supabase.rpc('hide_stories_from', { p_user: id, p_on: on })); }
export async function reportStory(me: string, id: string, reason: string) { ok(await supabase.from('reports').insert({ reporter_id: me, target_type: 'story', target_id: id, reason })); }
export async function authorHighlights(author: string): Promise<HighlightRow[]> { return ok(await supabase.rpc('author_highlights', { p_author: author })) as HighlightRow[]; }
export async function highlightStories(id: string): Promise<HlStory[]> { return ok(await supabase.rpc('highlight_stories', { p_highlight: id })) as HlStory[]; }
export async function createHighlight(title: string, ids: string[]): Promise<string> { return ok(await supabase.rpc('create_highlight', { p_title: title, p_stories: ids })) as string; }
export async function deleteHighlight(id: string) { ok(await supabase.rpc('delete_highlight', { p_highlight: id })); }

export async function takeStoryPhoto(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Kamera izni verilmedi. Ayarlar > Sayfiye bölümünden açabilirsin.');
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: true, aspect: [9, 16] });
  return r.canceled ? null : r.assets[0].uri;
}
export async function pickStoryImage(): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: true, aspect: [9, 16] });
  return r.canceled ? null : r.assets[0].uri;
}
export async function uploadStoryImage(me: string, uri: string): Promise<string> {
  const buf = await (await fetch(uri)).arrayBuffer();
  if (buf.byteLength > 5 * 1048576) throw new Error('Görsel çok büyük (en fazla 5 MB).');
  const low = uri.toLowerCase(); const ext = low.includes('.png') ? 'png' : low.includes('.webp') ? 'webp' : 'jpg';
  const path = `${me}/${Date.now()}.${ext}`;
  const up = await supabase.storage.from('story-media').upload(path, buf, { contentType: ext === 'jpg' ? 'image/jpeg' : `image/${ext}` });
  if (up.error) throw new Error(up.error.message);
  return path;
}
const cache = new Map<string, { url: string; exp: number }>();
export async function storyImageUrl(path: string): Promise<string | null> {
  const c = cache.get(path); if (c && c.exp > Date.now()) return c.url;
  const r = await supabase.storage.from('story-media').createSignedUrl(path, 3600);
  if (r.error || !r.data) return null;
  cache.set(path, { url: r.data.signedUrl, exp: Date.now() + 3300_000 });
  return r.data.signedUrl;
}
/** Kalan süreyi "5 sa" gibi gösterir. */
export function timeLeft(expires: string): string {
  const m = Math.max(0, Math.round((new Date(expires).getTime() - Date.now()) / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} sa` : `${m} dk`;
}
