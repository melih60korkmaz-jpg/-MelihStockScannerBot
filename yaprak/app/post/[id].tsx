import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Button, ErrorState, Loading } from '../../src/components/ui';
import { LikeButton } from '../../src/components/Motion';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

const KIND: Record<string, string> = { post: 'Gönderi', announcement: '📣 Duyuru', discussion: '💬 Tartışma', quote: '❝ Alıntı', event: '📅 Etkinlik', recommendation: '⭐ Kitap önerisi' };

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth(); const router = useRouter();
  const p = useAsync(() => v2.getPost(id), [id]);
  const liked = useAsync(() => v2.isPostLiked(id, userId!), [id, userId]);
  const cm = useAsync(() => v2.postComments(id), [id]);
  const [text, setText] = useState(''); const [busy, run] = useBusy();
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (p.loading && !p.data) return <Loading />;
  if (p.error || !p.data) return <ErrorState message={p.error ?? 'Gönderi bulunamadı'} onRetry={p.reload} />;
  const x = p.data; const mine = x.author_id === userId;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Pressable onPress={() => router.push(`/user/${x.author_id}`)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Avatar url={x.profiles?.avatar_url} name={x.profiles?.username ?? '?'} size={40} />
        <View><Text style={{ color: colors.ink, fontWeight: '700' }}>@{x.profiles?.username}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>{KIND[x.kind] ?? x.kind} · {dateTR(x.created_at)}</Text></View>
      </Pressable>
      {!!x.books?.title && <Pressable onPress={() => router.push(`/book/${x.book_id}`)}><Text style={{ color: colors.brand }}>📖 {x.books.title}</Text></Pressable>}
      {!!x.event_at && <Text style={{ color: colors.ink, fontWeight: '600' }}>📅 {new Date(x.event_at).toLocaleString('tr-TR')}</Text>}
      <Text style={{ color: colors.ink, lineHeight: 22, fontSize: 16 }}>{x.body}</Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <LikeButton liked={!!liked.data} count={x.like_count} onPress={() => guard(async () => { await v2.setPostLike(id, userId!, !liked.data); await Promise.all([liked.reload(), p.reload()]); })} />
        {mine ? <Button kind="ghost" title="Sil" onPress={() => Alert.alert('Gönderi silinsin mi?', '', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: () => guard(async () => { await v2.deletePost(id); router.back(); }) }])} />
          : <Button kind="ghost" title="Bildir" onPress={() => guard(async () => { await api.report(userId!, 'post', id, 'Uygunsuz gönderi'); Alert.alert('Teşekkürler', 'Bildiriminiz moderatörlere iletildi.'); })} />}
      </View>
      <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 8 }}>Yorumlar ({x.comment_count})</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={text} onChangeText={setText} multiline maxLength={800} placeholder="Yorum yaz…" placeholderTextColor={colors.sub}
          style={{ flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink, maxHeight: 100 }} />
        <Button title="Gönder" disabled={!text.trim() || busy} onPress={() => run(() => guard(async () => { await v2.addPostComment(id, userId!, text); setText(''); await Promise.all([cm.reload(), p.reload()]); }))} />
      </View>
      {(cm.data ?? []).map((c) => (
        <View key={c.id} style={{ borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 8 }}>
          <Text style={{ color: colors.sub, fontSize: 12 }}>@{c.profiles?.username} · {dateTR(c.created_at)}</Text>
          <Text style={{ color: colors.ink }}>{c.body}</Text>
          {(c.user_id === userId || mine) && <Pressable onPress={() => guard(async () => { await v2.deletePostComment(c.id); await Promise.all([cm.reload(), p.reload()]); })}><Text style={{ color: colors.sub, fontSize: 12 }}>Sil</Text></Pressable>}
        </View>))}
    </ScrollView>
  );
}
