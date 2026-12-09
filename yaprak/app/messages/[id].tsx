import React, { useEffect, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorState, Loading } from '../../src/components/ui';
import { FadeIn } from '../../src/components/Motion';
import { IconButton, toast } from '../../src/components/kit';
import * as api from '../../src/lib/api';
import * as chat from '../../src/lib/chat';
import { useBusy } from '../../src/lib/useBusy';
import { useRealtimeReload } from '../../src/lib/useRealtime';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

function ChatImage({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let on = true; chat.chatImageUrl(path).then((u) => on && setUrl(u)); return () => { on = false; }; }, [path]);
  return url ? <Image source={{ uri: url }} style={{ width: 220, height: 220, borderRadius: 10, backgroundColor: colors.line }} contentFit="cover" accessibilityLabel="Gönderilen fotoğraf" />
    : <View style={{ width: 220, height: 220, borderRadius: 10, backgroundColor: colors.line }} />;
}

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const router = useRouter();
  const other = useAsync(() => api.getProfile(id), [id]);
  const msgs = useAsync(() => chat.thread(userId!, id), [id, userId]);
  const info = useAsync(() => chat.threadInfo(id), [id]);
  const [text, setText] = useState(''); const [busy, lockSend] = useBusy();
  const [replyTo, setReplyTo] = useState<chat.Msg | null>(null);
  const list = useRef<FlatList>(null);
  const reloadAll = () => { msgs.reload(); info.reload(); };
  useRealtimeReload(`dm-${id}`, 'messages', `recipient_id=eq.${userId}`, reloadAll, 6000);
  useEffect(() => { chat.touchPresence(); if (msgs.data?.some((m) => m.recipient_id === userId)) chat.markThreadRead(id); list.current?.scrollToEnd({ animated: false }); }, [msgs.data]); // eslint-disable-line

  const st = info.data?.status ?? null;
  const incomingRequest = st === 'pending' && info.data?.i_started === false;
  const waiting = st === 'pending' && info.data?.i_started === true;
  const declinedByMe = st === 'declined' && info.data?.i_started === false;
  const blockedOut = st === 'declined' && info.data?.i_started === true;
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };

  const send = () => lockSend(async () => {
    try { await chat.sendMessage(userId!, id, text, { replyTo: replyTo?.id }); setText(''); setReplyTo(null); await msgs.reload(); info.reload(); }
    catch (e) { Alert.alert('Gönderilemedi', friendly(e)); }
  });
  const sendPhoto = () => lockSend(async () => {
    try { const uri = await chat.pickChatImage(); if (!uri) return; const path = await chat.uploadChatImage(userId!, uri);
      await chat.sendMessage(userId!, id, '', { kind: 'image', image: path, replyTo: replyTo?.id }); setReplyTo(null); await msgs.reload(); info.reload(); }
    catch (e) { Alert.alert('Fotoğraf gönderilemedi', friendly(e)); }
  });
  const block = () => Alert.alert('Kullanıcı engellensin mi?', 'Birbirinize mesaj gönderemezsiniz ve sohbet listenizden kalkar. Engeli “Sohbet ayarları > Engellediklerim”den kaldırabilirsin.', [
    { text: 'Vazgeç', style: 'cancel' }, { text: 'Engelle', style: 'destructive', onPress: () => guard(async () => { await api.blockUser(userId!, id); router.back(); }) }]);
  const reportUser = () => Alert.prompt?.('Kullanıcıyı şikâyet et', 'Sebebi kısaca yaz (en az 3 karakter).', (reason) => guard(async () => { await api.report(userId!, 'user', id, (reason ?? '').trim()); toast('Şikâyetin alındı'); }))
    ?? guard(async () => { await api.report(userId!, 'user', id, 'Sohbet içinde uygunsuz davranış'); toast('Şikâyetin alındı'); });

  function menu() {
    const muted = !!info.data?.muted, arch = !!info.data?.archived;
    const items: { t: string; f: () => void; d?: boolean }[] = [
      { t: muted ? 'Sessizi kapat' : 'Sessize al', f: () => guard(async () => { await chat.setThreadState(id, { muted: !muted }); info.reload(); }) },
      { t: arch ? 'Arşivden çıkar' : 'Arşivle', f: () => guard(async () => { await chat.setThreadState(id, { archived: !arch }); if (!arch) router.back(); else info.reload(); }) },
      { t: 'Şikâyet et', f: reportUser, d: true }, { t: 'Engelle', f: block, d: true }];
    if (Platform.OS === 'ios') ActionSheetIOS.showActionSheetWithOptions({ options: [...items.map((i) => i.t), 'Vazgeç'], cancelButtonIndex: items.length, destructiveButtonIndex: items.map((i, k) => (i.d ? k : -1)).filter((k) => k >= 0)[0] }, (k) => { if (k < items.length) items[k].f(); });
    else Alert.alert('Sohbet', undefined, [...items.map((i) => ({ text: i.t, onPress: i.f })), { text: 'Vazgeç', style: 'cancel' as const }]);
  }
  function msgMenu(m: chat.Msg) {
    const mine = m.sender_id === userId;
    const opts: { text: string; onPress: () => void; style?: 'destructive' }[] = [{ text: 'Yanıtla', onPress: () => setReplyTo(m) }];
    if (m.kind === 'text') opts.push({ text: 'Kopyala', onPress: () => { Clipboard.setStringAsync(m.body); toast('Kopyalandı'); } });
    opts.push({ text: m.pinned_at ? 'Sabitlemeyi kaldır' : 'Sabitle', onPress: () => guard(async () => { await chat.pinMessage(m.id, !m.pinned_at); msgs.reload(); }) });
    if (mine) opts.push({ text: 'Sil', style: 'destructive', onPress: () => guard(async () => { await chat.deleteMessage(m.id); msgs.reload(); }) });
    else opts.push({ text: 'Şikâyet et', style: 'destructive', onPress: () => Alert.alert('Şikâyet sebebi', 'Mesajın bir kopyası yöneticiye iletilir.', [...chat.REPORT_REASONS.map((r) => ({ text: r, onPress: () => guard(async () => { await chat.reportDmMessage(userId!, m.id, r); toast('Şikâyetin alındı'); }) })), { text: 'Vazgeç', style: 'cancel' as const }]) });
    Alert.alert('Mesaj', undefined, [...opts, { text: 'Vazgeç', style: 'cancel' }]);
  }
  const byId = new Map((msgs.data ?? []).map((m) => [m.id, m]));
  const lastMine = [...(msgs.data ?? [])].reverse().find((m) => m.sender_id === userId);
  const seen = !!(lastMine && info.data?.other_read_upto && info.data.other_read_upto >= lastMine.created_at);
  const sub = info.data?.other_online ? 'çevrimiçi' : info.data?.other_last_seen ? `son görülme: ${new Date(info.data.other_last_seen).toLocaleString('tr-TR', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}` : '';

  if (msgs.error) return <ErrorState message={msgs.error} onRetry={msgs.reload} />;
  if (!msgs.data) return <Loading />;
  const canWrite = !waiting && !blockedOut;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: other.data ? `@${other.data.username}` : 'Sohbet', headerRight: () => <IconButton icon="more" label="Sohbet seçenekleri" onPress={menu} /> }} />
      {!!sub && <Text style={{ textAlign: 'center', color: colors.sub, fontSize: 12, paddingTop: 6 }}>{sub}</Text>}
      {incomingRequest && (
        <View style={{ padding: 12, gap: 8, backgroundColor: colors.lavenderTint }}>
          <Text style={{ color: colors.ink }}>Bu kişi sana mesaj isteği gönderdi. Kabul edene kadar sohbet açılmaz ve yazdığın cevap onu kabul etmiş sayılır.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Kabul et" onPress={() => guard(async () => { await chat.acceptRequest(id); reloadAll(); })} />
            <Button kind="ghost" title="Reddet" onPress={() => guard(async () => { await chat.declineRequest(id); router.back(); })} />
            <Button kind="danger" title="Engelle" onPress={block} />
          </View>
        </View>)}
      {waiting && <Text style={{ padding: 12, color: colors.sub, backgroundColor: colors.lavenderTint }}>Mesaj isteğin gönderildi. Karşı taraf kabul edene kadar yeni mesaj gönderemezsin.</Text>}
      {blockedOut && <Text style={{ padding: 12, color: colors.sub, backgroundColor: colors.lavenderTint }}>Mesaj isteğin kabul edilmedi.</Text>}
      {declinedByMe && <Text style={{ padding: 12, color: colors.sub, backgroundColor: colors.lavenderTint }}>Bu isteği reddettin. Cevap yazarsan sohbet açılır.</Text>}
      {(msgs.data ?? []).filter((m) => m.pinned_at).map((m) => <Text key={m.id} numberOfLines={2} style={{ padding: 8, paddingHorizontal: 12, backgroundColor: colors.lavenderTint, color: colors.ink, fontSize: 13 }}>📌 {m.body || chat.kindPreview(m.kind, m.body)}</Text>)}
      <FlatList ref={list} data={msgs.data} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 12, gap: 6 }}
        ListEmptyComponent={<Text style={{ color: colors.sub, textAlign: 'center', marginTop: 40 }}>Henüz mesaj yok. İlk mesajı sen yaz.</Text>}
        renderItem={({ item: m }) => { const mine = m.sender_id === userId; const re = m.reply_to ? byId.get(m.reply_to) : null; return (
          <FadeIn duration={200} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%' }}>
            <Pressable onLongPress={() => msgMenu(m)} delayLongPress={300} accessibilityRole="button" accessibilityHint="Seçenekler için uzun bas"
              style={{ backgroundColor: mine ? colors.brand : colors.card, borderRadius: 14, padding: 10, borderWidth: mine ? 0 : 1, borderColor: colors.line, gap: 6 }}>
              {!!m.reply_to && <Text numberOfLines={2} style={{ color: mine ? colors.onBrand : colors.sub, fontSize: 12, borderLeftWidth: 2, borderColor: mine ? colors.onBrand : colors.brand, paddingLeft: 6, opacity: 0.85 }}>{re ? chat.kindPreview(re.kind, re.body) : 'Silinmiş mesaj'}</Text>}
              {m.kind === 'image' && !!m.image_path && <ChatImage path={m.image_path} />}
              {m.kind === 'book' && <Pressable onPress={() => router.push(`/book/${m.ref_id}`)}><Text style={{ color: mine ? colors.onBrand : colors.brand, fontWeight: '700' }}>📖 Kitabı aç</Text></Pressable>}
              {m.kind === 'post' && <Pressable onPress={() => router.push(`/post/${m.ref_id}`)}><Text style={{ color: mine ? colors.onBrand : colors.brand, fontWeight: '700' }}>📝 Gönderiyi aç</Text></Pressable>}
              {m.kind === 'quote' && <Text style={{ color: mine ? colors.onBrand : colors.ink, fontWeight: '700' }}>❝ Alıntı paylaşıldı</Text>}
              {!!m.body && <Text style={{ color: mine ? colors.onBrand : colors.ink }}>{m.body}</Text>}
            </Pressable>
          </FadeIn>); }}
        ListFooterComponent={seen ? <Text style={{ textAlign: 'right', color: colors.sub, fontSize: 11 }}>Görüldü</Text> : undefined} />
      {!!replyTo && (
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.lavenderTint, gap: 8 }}>
          <Text numberOfLines={1} style={{ flex: 1, color: colors.sub }}>Yanıt: {chat.kindPreview(replyTo.kind, replyTo.body)}</Text>
          <IconButton icon="close" label="Yanıtı kaldır" onPress={() => setReplyTo(null)} />
        </View>)}
      {canWrite && (
        <View style={{ flexDirection: 'row', gap: 8, padding: 10, borderTopWidth: 1, borderColor: colors.line, alignItems: 'flex-end' }}>
          <IconButton icon="image" label="Fotoğraf gönder" onPress={sendPhoto} />
          <TextInput value={text} onChangeText={setText} placeholder="Mesaj yaz…" placeholderTextColor={colors.sub} maxLength={2000} multiline
            style={{ flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, maxHeight: 100, color: colors.ink }} />
          <Button title="Gönder" disabled={!text.trim() || busy} onPress={send} />
        </View>)}
    </KeyboardAvoidingView>
  );
}
