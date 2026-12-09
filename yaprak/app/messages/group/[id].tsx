import React, { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorState, Loading } from '../../../src/components/ui';
import { IconButton, toast } from '../../../src/components/kit';
import * as chat from '../../../src/lib/chat';
import * as g from '../../../src/lib/groups';
import { useBusy } from '../../../src/lib/useBusy';
import { useRealtimeReload } from '../../../src/lib/useRealtime';
import { useAsync, friendly } from '../../../src/lib/useAsync';
import { useAuth } from '../../../src/lib/auth';
import { colors } from '../../../src/lib/theme';

function GImage({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let on = true; chat.chatImageUrl(path).then((u) => on && setUrl(u)); return () => { on = false; }; }, [path]);
  return url ? <Image source={{ uri: url }} style={{ width: 220, height: 220, borderRadius: 10, backgroundColor: colors.line }} contentFit="cover" accessibilityLabel="Gönderilen fotoğraf" /> : <View style={{ width: 220, height: 220, borderRadius: 10, backgroundColor: colors.line }} />;
}

export default function GroupChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const router = useRouter();
  const info = useAsync(() => g.groupInfo(id), [id]);
  const mem = useAsync(() => g.members(id), [id]);
  const msgs = useAsync(() => g.messages(id), [id]);
  const [text, setText] = useState(''); const [busy, lock] = useBusy();
  const [replyTo, setReplyTo] = useState<g.GMsg | null>(null);
  const list = useRef<FlatList>(null);
  useRealtimeReload(`gc-${id}`, 'chat_group_messages', `group_id=eq.${id}`, () => msgs.reload(), 6000);
  useEffect(() => { g.setState(id, { read: true }); list.current?.scrollToEnd({ animated: false }); }, [msgs.data]); // eslint-disable-line
  const names = new Map((mem.data ?? []).map((m) => [m.user_id, m]));
  const me = names.get(userId ?? '');
  const staff = me?.role === 'owner' || me?.role === 'admin' || me?.role === 'moderator';
  const isAdmin = me?.role === 'owner' || me?.role === 'admin';
  const closed = info.data?.status === 'closed';
  const muted = !!me?.muted_until && new Date(me.muted_until) > new Date();
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  const doSend = (kind: g.GMsgKind = 'text') => lock(async () => { try { await g.send(id, text, { kind, replyTo: replyTo?.id }); setText(''); setReplyTo(null); await msgs.reload(); } catch (e) { Alert.alert('Gönderilemedi', friendly(e)); } });
  const sendPhoto = () => lock(async () => { try { const uri = await chat.pickChatImage(); if (!uri) return; const path = await chat.uploadChatImage(userId!, uri); await g.send(id, '', { kind: 'image', image: path, replyTo: replyTo?.id }); setReplyTo(null); await msgs.reload(); } catch (e) { Alert.alert('Fotoğraf gönderilemedi', friendly(e)); } });
  function msgMenu(m: g.GMsg) {
    const mine = m.sender_id === userId;
    const o: { text: string; onPress: () => void; style?: 'destructive' }[] = [{ text: 'Yanıtla', onPress: () => setReplyTo(m) }];
    if (m.kind === 'text' || m.kind === 'announcement') o.push({ text: 'Kopyala', onPress: () => { Clipboard.setStringAsync(m.body); toast('Kopyalandı'); } });
    if (staff) o.push({ text: m.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle', onPress: () => guard(async () => { await g.pin(m.id, !m.pinned); msgs.reload(); }) });
    if (mine || staff) o.push({ text: 'Sil', style: 'destructive', onPress: () => guard(async () => { await g.deleteMsg(m.id); msgs.reload(); }) });
    if (!mine) o.push({ text: 'Şikâyet et', style: 'destructive', onPress: () => Alert.alert('Şikâyet sebebi', 'Mesajın bir kopyası yöneticiye iletilir.', [...chat.REPORT_REASONS.map((r) => ({ text: r, onPress: () => guard(async () => { await g.reportGroup(userId!, 'group_message', m.id, r); toast('Şikâyetin alındı'); }) })), { text: 'Vazgeç', style: 'cancel' as const }]) });
    Alert.alert('Mesaj', undefined, [...o, { text: 'Vazgeç', style: 'cancel' }]);
  }
  if (msgs.error) return <ErrorState message={msgs.error} onRetry={msgs.reload} />;
  if (!msgs.data || !info.data) return <Loading />;
  const byId = new Map(msgs.data.map((m) => [m.id, m]));
  const pinned = msgs.data.filter((m) => m.pinned);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: info.data.name, headerRight: () => <IconButton icon="users" label="Grup bilgisi" onPress={() => router.push(`/messages/group-info/${id}`)} /> }} />
      {pinned.map((m) => <Text key={m.id} numberOfLines={2} style={{ padding: 8, paddingHorizontal: 12, backgroundColor: colors.lavenderTint, color: colors.ink, fontSize: 13 }}>📌 {m.body || g.preview(m.kind, m.body)}</Text>)}
      <FlatList ref={list} data={msgs.data} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 12, gap: 6 }}
        ListEmptyComponent={<Text style={{ color: colors.sub, textAlign: 'center', marginTop: 40 }}>Henüz mesaj yok. İlk mesajı sen yaz.</Text>}
        renderItem={({ item: m }) => { const mine = m.sender_id === userId; const re = m.reply_to ? byId.get(m.reply_to) : null; const who = names.get(m.sender_id);
          if (m.kind === 'announcement') return (
            <Pressable onLongPress={() => msgMenu(m)} style={{ backgroundColor: colors.lavenderTint, borderRadius: 12, padding: 10 }}>
              <Text style={{ color: colors.sub, fontSize: 11 }}>📢 Duyuru · @{who?.username ?? '…'}</Text><Text style={{ color: colors.ink }}>{m.body}</Text></Pressable>);
          return (
          <Pressable onLongPress={() => msgMenu(m)} delayLongPress={300} accessibilityRole="button" accessibilityHint="Seçenekler için uzun bas"
            style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', backgroundColor: mine ? colors.brand : colors.card, borderRadius: 14, padding: 10, borderWidth: mine ? 0 : 1, borderColor: colors.line, gap: 4 }}>
            {!mine && <Text style={{ color: colors.brand, fontSize: 12, fontWeight: '700' }}>@{who?.username ?? 'eski üye'}</Text>}
            {!!m.reply_to && <Text numberOfLines={2} style={{ color: mine ? colors.onBrand : colors.sub, fontSize: 12, borderLeftWidth: 2, borderColor: mine ? colors.onBrand : colors.brand, paddingLeft: 6, opacity: 0.85 }}>{re ? g.preview(re.kind, re.body) : 'Silinmiş mesaj'}</Text>}
            {m.kind === 'image' && !!m.image_path && <GImage path={m.image_path} />}
            {m.kind === 'book' && <Pressable onPress={() => router.push(`/book/${m.ref_id}`)}><Text style={{ color: mine ? colors.onBrand : colors.brand, fontWeight: '700' }}>📖 Kitabı aç</Text></Pressable>}
            {m.kind === 'post' && <Pressable onPress={() => router.push(`/post/${m.ref_id}`)}><Text style={{ color: mine ? colors.onBrand : colors.brand, fontWeight: '700' }}>📝 Gönderiyi aç</Text></Pressable>}
            {m.kind === 'quote' && <Text style={{ color: mine ? colors.onBrand : colors.ink, fontWeight: '700' }}>❝ Alıntı paylaşıldı</Text>}
            {!!m.body && <Text style={{ color: mine ? colors.onBrand : colors.ink }}>{m.body}</Text>}
          </Pressable>); }} />
      {!!replyTo && <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.lavenderTint, gap: 8 }}>
        <Text numberOfLines={1} style={{ flex: 1, color: colors.sub }}>Yanıt: {g.preview(replyTo.kind, replyTo.body)}</Text><IconButton icon="close" label="Yanıtı kaldır" onPress={() => setReplyTo(null)} /></View>}
      {closed ? <Text style={{ padding: 12, textAlign: 'center', color: colors.sub }}>Bu grup kapatıldı.</Text>
        : muted ? <Text style={{ padding: 12, textAlign: 'center', color: colors.sub }}>Bu grupta geçici olarak susturuldun.</Text>
        : <View style={{ flexDirection: 'row', gap: 8, padding: 10, borderTopWidth: 1, borderColor: colors.line, alignItems: 'flex-end' }}>
          <IconButton icon="image" label="Fotoğraf gönder" onPress={sendPhoto} />
          <TextInput value={text} onChangeText={setText} placeholder="Mesaj yaz…" placeholderTextColor={colors.sub} maxLength={2000} multiline
            style={{ flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, maxHeight: 100, color: colors.ink }} />
          {isAdmin && !!text.trim() && <Button kind="soft" title="Duyuru" disabled={busy} onPress={() => doSend('announcement')} />}
          <Button title="Gönder" disabled={!text.trim() || busy} onPress={() => doSend()} />
        </View>}
    </KeyboardAvoidingView>
  );
}
