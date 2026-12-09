import { RichText } from '../../src/components/RichText';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Share, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Button, ErrorState, Loading } from '../../src/components/ui';
import { LikeButton } from '../../src/components/Motion';
import { ImageGallery } from '../../src/components/PostCard';
import { Icon } from '../../src/components/Icon';
import { BottomSheet, toast } from '../../src/components/kit';
import * as chat from '../../src/lib/chat';
import { createStory } from '../../src/lib/stories';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import * as cm from '../../src/lib/community';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth(); const router = useRouter();
  const { width } = useWindowDimensions(); const cw = Math.min(width, 780) - 32;
  const p = useAsync(() => v2.getPost(id), [id]);
  const liked = useAsync(() => v2.isPostLiked(id, userId!), [id, userId]);
  const media = useAsync(() => cm.postMedia(id), [id]);
  const savedQ = useAsync(() => cm.isPostSaved(id, userId!), [id, userId]);
  const [sort, setSort] = useState<cm.CommentSort>('old');
  const thread = useAsync(() => cm.postThread(id, sort), [id, sort]);
  const [text, setText] = useState(''); const [busy, run] = useBusy();
  const [replyTo, setReplyTo] = useState<cm.ThreadComment | null>(null);
  const [dmOpen, setDmOpen] = useState(false);
  const inboxQ = useAsync(() => (dmOpen ? chat.inbox() : Promise.resolve([] as chat.InboxRow[])), [dmOpen]);
  const [editing, setEditing] = useState(false); const [editText, setEditText] = useState('');
  const [saved, setSaved] = useState<boolean | null>(null);
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (p.loading && !p.data) return <Loading />;
  if (p.error || !p.data) return <ErrorState message={p.error ?? 'Gönderi bulunamadı'} onRetry={p.reload} />;
  const x = p.data; const mine = x.author_id === userId;
  const isSaved = saved ?? !!savedQ.data;
  const toggleSave = async () => { const next = !isSaved; setSaved(next); try { await cm.setPostSaved(id, userId!, next); } catch (e) { setSaved(!next); Alert.alert('Kaydedilemedi', friendly(e)); } };
  const reload = () => Promise.all([thread.reload(), p.reload()]);
  const comments = cm.nestComments(thread.data ?? []).map((c) => ({ ...c, replies: [...c.replies].sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at)) }));
  const opt = (patch: Parameters<typeof cm.updatePostOptions>[1]) => guard(async () => { await cm.updatePostOptions(id, patch); await p.reload(); });
  const commentRow = (c: cm.ThreadComment, reply: boolean) => (
    <View key={c.id} style={{ borderBottomWidth: reply ? 0 : 1, borderColor: colors.line, paddingVertical: 8, marginLeft: reply ? 20 : 0, paddingLeft: reply ? 10 : 0, borderLeftWidth: reply ? 2 : 0, borderLeftColor: colors.lavender }}>
      <Text style={{ color: colors.sub, fontSize: 12 }}>@{c.profiles?.username} · {dateTR(c.created_at)}</Text>
      <RichText text={c.body} style={{ color: colors.ink }} />
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Pressable onPress={() => guard(async () => { await cm.setCommentLike(c.id, userId!, !c.liked); await thread.reload(); })} hitSlop={8} accessibilityRole="button" accessibilityState={{ selected: !!c.liked }} accessibilityLabel={c.liked ? 'Yorum beğenisini geri al' : 'Yorumu beğen'} style={{ minHeight: 32, justifyContent: 'center' }}><Text style={{ color: c.liked ? colors.brand : colors.sub, fontSize: 12 }}>{c.liked ? '♥' : '♡'} {c.like_count ?? 0}</Text></Pressable>
        {!reply && <Pressable onPress={() => setReplyTo(c)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`@${c.profiles?.username} kullanıcısına cevap ver`} style={{ minHeight: 32, justifyContent: 'center' }}><Text style={{ color: colors.brand, fontSize: 12, fontWeight: '600' }}>Cevapla</Text></Pressable>}
        {c.user_id !== userId && <Pressable onPress={() => Alert.alert('Yorumu bildir', 'Yorum moderatörlere iletilir.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Bildir', style: 'destructive', onPress: () => guard(async () => { await api.report(userId!, 'post_comment', c.id, 'Uygunsuz yorum'); Alert.alert('Teşekkürler', 'Bildiriminiz iletildi.'); }) }])} hitSlop={8} accessibilityRole="button" accessibilityLabel="Yorumu bildir" style={{ minHeight: 32, justifyContent: 'center' }}><Text style={{ color: colors.sub, fontSize: 12 }}>Bildir</Text></Pressable>}
        {(c.user_id === userId || mine) && <Pressable onPress={() => guard(async () => { await v2.deletePostComment(c.id); await reload(); })} hitSlop={8} style={{ minHeight: 32, justifyContent: 'center' }}><Text style={{ color: colors.sub, fontSize: 12 }}>Sil</Text></Pressable>}
      </View>
    </View>);
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Pressable onPress={() => router.push(`/user/${x.author_id}`)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Avatar url={x.profiles?.avatar_url} name={x.profiles?.username ?? '?'} size={40} />
        <View><Text style={{ color: colors.ink, fontWeight: '700' }}>@{x.profiles?.username}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>{cm.KIND_LABEL[x.kind] ?? x.kind} · {dateTR(x.created_at)}{x.edited_at ? ' · düzenlendi' : ''}</Text></View>
      </Pressable>
      {!!x.books?.title && <Pressable onPress={() => router.push(`/book/${x.book_id}`)} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="book" size={16} color={colors.brand} /><Text style={{ color: colors.brand }}>{x.books.title}</Text></Pressable>}
      {!!x.event_at && <Text style={{ color: colors.ink, fontWeight: '600' }}>{new Date(x.event_at).toLocaleString('tr-TR')}</Text>}
      {editing ? <>
        <TextInput value={editText} onChangeText={setEditText} multiline maxLength={1500} style={{ backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink, minHeight: 100, textAlignVertical: 'top' }} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Kaydet" disabled={!editText.trim() || busy} onPress={() => run(() => guard(async () => { await cm.editPostBody(id, editText); setEditing(false); await p.reload(); }))} />
          <Button kind="ghost" title="Vazgeç" onPress={() => setEditing(false)} />
        </View></>
        : <RichText text={x.body} style={{ color: colors.ink, lineHeight: 22, fontSize: 16 }} />}
      {!!media.data?.length && <ImageGallery urls={media.data} width={cw} />}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <LikeButton liked={!!liked.data} count={x.like_count} onPress={async () => { await v2.setPostLike(id, userId!, !liked.data); await Promise.all([liked.reload(), p.reload()]); }} />
        <Pressable onPress={toggleSave} accessibilityRole="button" accessibilityState={{ selected: isSaved }} accessibilityLabel={isSaved ? 'Kaydedilenlerden çıkar' : 'Kaydet'} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="bookmark" size={20} color={isSaved ? colors.blush : colors.brand} fill={isSaved} /></Pressable>
        <Pressable onPress={() => guard(() => Share.share({ message: `@${x.profiles?.username} Sayfiye’de paylaştı:\n\n“${x.body.slice(0, 300)}”` }))} accessibilityRole="button" accessibilityLabel="Paylaş" style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="share" size={20} color={colors.brand} /></Pressable>
        <Button kind="ghost" title="Hikâyemde paylaş" onPress={() => Alert.alert('Hikâyende paylaşılsın mı?', 'Takipçilerin 24 saat boyunca görür.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Paylaş', onPress: () => guard(async () => { await createStory({ kind: 'post', body: x.body.slice(0, 120), ref: id, audience: 'followers' }); toast('Hikâyende paylaşıldı'); }) }])} />
        <Button kind="ghost" title="Mesajla gönder" onPress={() => setDmOpen(true)} />
        {mine ? <>
          {x.kind !== 'quote' && <Button kind="ghost" title="Düzenle" onPress={() => { setEditText(x.body); setEditing(true); }} />}
          <Button kind="ghost" title="Sil" onPress={() => Alert.alert('Gönderi silinsin mi?', 'Bu işlem geri alınamaz.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: () => guard(async () => { await v2.deletePost(id); router.back(); }) }])} /></>
          : <Button kind="ghost" title="Bildir" onPress={() => guard(async () => { await api.report(userId!, 'post', id, 'Uygunsuz gönderi'); Alert.alert('Teşekkürler', 'Bildiriminiz moderatörlere iletildi.'); })} />}
      </View>
      {mine && <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {x.status === 'draft' && <Button title="Yayımla" onPress={() => guard(async () => { await cm.updatePostOptions(id, { status: 'published' }); Alert.alert('Yayımlandı'); await p.reload(); })} />}
        <Button kind="ghost" title={x.pinned_at ? 'Sabitlemeyi kaldır' : 'Profilde sabitle'} onPress={() => opt({ pinned_at: x.pinned_at ? null : new Date().toISOString() })} />
        <Button kind="ghost" title={x.comments_off ? 'Yorumları aç' : 'Yorumları kapat'} onPress={() => opt({ comments_off: !x.comments_off })} />
        <Button kind="ghost" title={x.visibility === 'followers' ? 'Herkese aç' : 'Yalnızca takipçiler'} onPress={() => opt({ visibility: x.visibility === 'followers' ? 'everyone' : 'followers' })} />
      </View>}
      {x.status === 'draft' && <Text style={{ color: colors.sub }}>Bu bir taslak; yalnızca sen görürsün.</Text>}
      {!!x.place && <Text style={{ color: colors.sub }}>📍 {x.place}</Text>}
      {x.visibility === 'followers' && <Text style={{ color: colors.sub, fontSize: 12 }}>Yalnızca takipçiler görebilir.</Text>}
      <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 8 }}>Yorumlar ({x.comment_count})</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>{([['old', 'Eskiden yeniye'], ['new', 'Yeniler'], ['top', 'En beğenilen']] as const).map(([k, l]) => <Pressable key={k} onPress={() => setSort(k)} accessibilityRole="button" accessibilityState={{ selected: sort === k }} style={{ paddingVertical: 5, paddingHorizontal: 12, borderRadius: 14, backgroundColor: sort === k ? colors.brand : colors.lavenderTint }}><Text style={{ color: sort === k ? colors.onBrand : colors.ink, fontSize: 12 }}>{l}</Text></Pressable>)}</View>
      {replyTo && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.lavenderTint, borderRadius: 10, padding: 8 }}>
        <Text style={{ color: colors.ink, flex: 1 }} numberOfLines={1}>@{replyTo.profiles?.username} kullanıcısına cevap yazıyorsun</Text>
        <Pressable onPress={() => setReplyTo(null)} accessibilityRole="button" accessibilityLabel="Cevabı iptal et" hitSlop={10}><Icon name="close" size={18} color={colors.brand} /></Pressable>
      </View>}
      {x.comments_off ? <Text style={{ color: colors.sub }}>Bu gönderide yorumlar kapalı.</Text> : <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={text} onChangeText={setText} multiline maxLength={800} placeholder={replyTo ? 'Cevap yaz…' : 'Yorum yaz…'} placeholderTextColor={colors.sub}
          style={{ flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink, maxHeight: 100 }} />
        <Button title="Gönder" disabled={!text.trim() || busy} onPress={() => run(() => guard(async () => { await cm.addReply(id, userId!, text, replyTo?.id); setText(''); setReplyTo(null); await reload(); }))} />
      </View>}
      {comments.map((c) => <View key={c.id}>{commentRow(c, false)}{c.replies.map((r) => commentRow(r, true))}</View>)}
          <BottomSheet visible={dmOpen} onClose={() => setDmOpen(false)} title="Mesajla gönder">
        {(inboxQ.data ?? []).filter((r) => r.status === 'accepted').length === 0
          ? <Text style={{ color: colors.sub, padding: 12 }}>Gönderebileceğin bir sohbet yok. Önce biriyle mesajlaşmaya başla.</Text>
          : (inboxQ.data ?? []).filter((r) => r.status === 'accepted').map((r) => (
            <Pressable key={r.other_id} onPress={() => guard(async () => { await chat.sendMessage(userId!, r.other_id, '', { kind: 'post', ref: id }); setDmOpen(false); toast('Gönderildi'); })}
              accessibilityRole="button" accessibilityLabel={`@${r.username} kişisine gönder`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12 }}>
              <Avatar name={r.display_name ?? r.username} url={r.avatar_url} size={32} />
              <Text style={{ color: colors.ink, fontWeight: '600' }}>@{r.username}</Text>
            </Pressable>))}
      </BottomSheet>
</ScrollView>
  );
}
