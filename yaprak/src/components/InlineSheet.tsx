import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as api from '../lib/api';
import { type Anchor } from '../lib/anchor';
import { type InlineComment, addInline, setCommentLike } from '../lib/inline';
import { friendly } from '../lib/useAsync';
import { useAuth } from '../lib/auth';
import { useBusy } from '../lib/useBusy';
import { colors } from '../lib/theme';
import { dateTR } from '../lib/format';
import { CheckRow } from './kit';

type Th = { bg: string; fg: string };
export type InlineState = { mode: 'new'; anchor: Anchor } | { mode: 'thread'; ids: string[] };
type Reply = { id: string; user_id: string; body: string; created_at: string; parent_id: string; profiles?: { username: string } | null };

/** Satır içi yorum: yeni yorum yazma (seçili metinle) veya bir paragrafın yorum akışı (beğeni, yanıt, sil, bildir). */
export function InlineSheet({ state, items, bookId, chapterId, bookAuthorId, th, orphan, onClose, onChanged }: {
  state: InlineState | null; items: InlineComment[]; bookId: string; chapterId: string; bookAuthorId?: string; th: Th; orphan: Set<string>; onClose: () => void; onChanged: () => Promise<void> | void;
}) {
  const { userId } = useAuth(); const insets = useSafeAreaInsets();
  const [text, setText] = useState(''); const [spoil, setSpoil] = useState(false); const [sending, lock] = useBusy();
  const [replies, setReplies] = useState<Reply[]>([]); const [loading, setLoading] = useState(false);
  const [reply, setReply] = useState<Record<string, string>>({}); const [shown, setShown] = useState<Record<string, boolean>>({});
  const ids = state?.mode === 'thread' ? state.ids : [];
  const idKey = ids.join(',');
  const loadReplies = useCallback(async () => {
    if (!ids.length) { setReplies([]); return; }
    setLoading(true);
    try { setReplies((await api.listReplies(bookId, ids)) as unknown as Reply[]); } catch { /* yanıtlar yüklenemedi: ana yorumlar yine görünür */ } finally { setLoading(false); }
  }, [idKey, bookId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setText(''); setSpoil(false); setReply({}); setShown({}); void loadReplies(); }, [loadReplies, state?.mode]);
  const ctl = (fn: () => Promise<unknown>, title: string) => lock(async () => { try { await fn(); await onChanged(); await loadReplies(); } catch (e) { Alert.alert(title, friendly(e)); } });
  const create = () => state?.mode === 'new' && ctl(async () => { await addInline(bookId, userId!, chapterId, text, state.anchor, spoil); setText(''); onClose(); }, 'Yorum gönderilemedi');
  const sendReply = (pid: string) => ctl(async () => { await api.addComment(bookId, userId!, reply[pid] ?? '', chapterId, pid); setReply((r) => ({ ...r, [pid]: '' })); }, 'Yanıt gönderilemedi');
  const remove = (id: string) => Alert.alert('Yorumu sil', 'Bu yorum silinsin mi?', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: () => ctl(() => api.deleteComment(id), 'Silinemedi') }]);
  const rep = (id: string) => Alert.alert('Yorumu bildir', 'Bu yorum topluluk kurallarını ihlal ediyor mu?', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Bildir', onPress: () => ctl(async () => { await api.report(userId!, 'comment', id, 'Satır içi yorum bildirimi'); Alert.alert('Teşekkürler', 'Bildirimin moderasyona iletildi.'); }, 'Bildirilemedi') }]);
  const small = { color: th.fg + 'AA', fontSize: 12 } as const;
  const thread = items.filter((c) => ids.includes(c.id));
  return (
    <Modal visible={!!state} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: '#0006', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: th.bg, padding: 16, paddingBottom: insets.bottom + 12, borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: '85%' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
            <Text style={{ color: th.fg, fontWeight: '800', fontSize: 17 }}>{state?.mode === 'new' ? 'Satıra yorum yap' : 'Metne bağlı yorumlar'}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Kapat" hitSlop={10}><Text style={{ color: th.fg }}>Kapat</Text></Pressable>
          </View>
          {state?.mode === 'new' && <>
            <Text style={{ color: th.fg, fontStyle: 'italic', borderLeftWidth: 3, borderLeftColor: colors.brand, paddingLeft: 10, marginBottom: 10 }}>“{state.anchor.q}”</Text>
            <Text style={{ ...small, marginBottom: 8 }}>Bu yorum bu bölümü okuyan herkese görünür. Yorumunu spoiler içeriyorsa işaretle.</Text>
            <TextInput value={text} onChangeText={setText} placeholder="Yorumunu yaz…" placeholderTextColor={th.fg + '88'} maxLength={2000} multiline autoFocus style={{ color: th.fg, borderWidth: 1, borderColor: th.fg + '33', borderRadius: 10, padding: 10, minHeight: 80, maxHeight: 140, textAlignVertical: 'top' }} />
            <Pressable onPress={() => setSpoil(!spoil)} accessibilityRole="checkbox" accessibilityState={{ checked: spoil }} style={{ marginTop: 6 }}><CheckRow on={spoil} color={th.fg} label="Spoiler içeriyor" onPress={() => setSpoil(!spoil)} /></Pressable>
            <Pressable onPress={create} disabled={!text.trim() || sending} accessibilityRole="button" style={{ marginTop: 10, alignItems: 'center', paddingVertical: 12, borderRadius: 10, backgroundColor: colors.brand, opacity: text.trim() && !sending ? 1 : 0.5 }}><Text style={{ color: colors.onBrand, fontWeight: '700' }}>Gönder</Text></Pressable>
          </>}
          {state?.mode === 'thread' && <ScrollView keyboardShouldPersistTaps="handled">
            {!thread.length && <Text style={small}>Bu paragraf için yorum bulunamadı.</Text>}
            {thread.map((c) => {
              const mine = c.user_id === userId; const canDel = mine || bookAuthorId === userId;
              const hidden = c.locked || (c.is_spoiler && !mine && !shown[c.id]);
              return (
                <View key={c.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: th.fg + '22' }}>
                  <Text style={{ color: th.fg, fontStyle: 'italic', borderLeftWidth: 3, borderLeftColor: orphan.has(c.id) ? th.fg + '44' : colors.brand, paddingLeft: 8, marginBottom: 4 }} numberOfLines={3}>“{c.anchor.q}”{orphan.has(c.id) ? '  (metin değişti)' : ''}</Text>
                  <Text style={small}>@{c.username} · {dateTR(c.created_at)}</Text>
                  {c.locked ? <Text style={{ color: th.fg + 'AA', fontStyle: 'italic', marginTop: 2 }}>Bu bölümü henüz okumadığın için yorum gizli.</Text>
                    : hidden ? <Pressable onPress={() => setShown((x) => ({ ...x, [c.id]: true }))} accessibilityRole="button"><Text style={{ color: th.fg + 'AA', fontStyle: 'italic', marginTop: 2 }}>Spoiler içerebilir. Göstermek için dokun.</Text></Pressable>
                      : <Text style={{ color: th.fg, marginTop: 2 }}>{c.is_spoiler ? 'Spoiler: ' : ''}{c.body}</Text>}
                  <View style={{ flexDirection: 'row', gap: 16, marginTop: 6 }}>
                    <Pressable onPress={() => ctl(() => setCommentLike(c.id, userId!, !c.liked), 'Beğenilemedi')} accessibilityRole="button" accessibilityState={{ selected: c.liked }} hitSlop={8}><Text style={{ color: c.liked ? colors.brand : th.fg + 'AA', fontWeight: c.liked ? '700' : '400', fontSize: 13 }}>{c.liked ? '♥' : '♡'} {c.like_count}</Text></Pressable>
                    {canDel && <Pressable onPress={() => remove(c.id)} accessibilityRole="button" hitSlop={8}><Text style={{ color: colors.danger, fontSize: 13 }}>Sil</Text></Pressable>}
                    {!mine && <Pressable onPress={() => rep(c.id)} accessibilityRole="button" hitSlop={8}><Text style={{ color: th.fg + 'AA', fontSize: 13 }}>Bildir</Text></Pressable>}
                  </View>
                  {replies.filter((r) => r.parent_id === c.id).map((r) => (
                    <View key={r.id} style={{ marginTop: 8, marginLeft: 14, paddingLeft: 10, borderLeftWidth: 1, borderColor: th.fg + '33' }}>
                      <Text style={small}>@{r.profiles?.username} · {dateTR(r.created_at)}</Text>
                      <Text style={{ color: th.fg }}>{r.body}</Text>
                      <View style={{ flexDirection: 'row', gap: 16, marginTop: 2 }}>
                        {(r.user_id === userId || bookAuthorId === userId) && <Pressable onPress={() => remove(r.id)} hitSlop={8}><Text style={{ color: colors.danger, fontSize: 12 }}>Sil</Text></Pressable>}
                        {r.user_id !== userId && <Pressable onPress={() => rep(r.id)} hitSlop={8}><Text style={{ ...small }}>Bildir</Text></Pressable>}
                      </View>
                    </View>))}
                  {!c.locked && <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <TextInput value={reply[c.id] ?? ''} onChangeText={(v) => setReply((r) => ({ ...r, [c.id]: v }))} placeholder="Yanıtla…" placeholderTextColor={th.fg + '88'} maxLength={2000} style={{ flex: 1, color: th.fg, borderWidth: 1, borderColor: th.fg + '33', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 }} />
                    <Pressable onPress={() => sendReply(c.id)} disabled={!(reply[c.id] ?? '').trim() || sending} accessibilityRole="button" style={{ justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.brand, opacity: (reply[c.id] ?? '').trim() && !sending ? 1 : 0.5 }}><Text style={{ color: colors.onBrand }}>Gönder</Text></Pressable>
                  </View>}
                </View>);
            })}
            {loading && <ActivityIndicator style={{ margin: 8 }} />}
          </ScrollView>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
