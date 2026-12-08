import { useBusy } from '../../src/lib/useBusy';
import { useRealtimeReload } from '../../src/lib/useRealtime';
import { FadeIn } from '../../src/components/Motion';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Button, ErrorState, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const other = useAsync(() => api.getProfile(id), [id]);
  const msgs = useAsync(() => api.thread(userId!, id), [id, userId]);
  const [text, setText] = useState(''); const [busy, lockSend] = useBusy();
  const list = useRef<FlatList>(null);
  // Gerçek zamanlı kanal yerine 6 sn'de bir yenileme (dürüst ve basit); ekran açıkken okundu işaretlenir.
  useRealtimeReload(`dm-${id}`, 'messages', `recipient_id=eq.${userId}`, () => msgs.reload(), 6000);
  useEffect(() => { if (msgs.data?.some((m) => m.recipient_id === userId && !m.read_at)) api.markThreadRead(id); list.current?.scrollToEnd({ animated: false }); }, [msgs.data]); // eslint-disable-line
  const send = () => lockSend(async () => {
    try { await api.sendMessage(userId!, id, text); setText(''); await msgs.reload(); } catch (e) { Alert.alert('Gönderilemedi', friendly(e)); }
  });
  if (msgs.error) return <ErrorState message={msgs.error} onRetry={msgs.reload} />;
  if (!msgs.data) return <Loading />;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: other.data ? `@${other.data.username}` : 'Sohbet' }} />
      <FlatList ref={list} data={msgs.data} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 12, gap: 6 }}
        ListEmptyComponent={<Text style={{ color: colors.sub, textAlign: 'center', marginTop: 40 }}>Henüz mesaj yok. İlk mesajı sen yaz.</Text>}
        renderItem={({ item: m }) => { const mine = m.sender_id === userId; return (
          <FadeIn duration={200} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%' }}><View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', backgroundColor: mine ? colors.brand : colors.card, borderRadius: 14, padding: 10, borderWidth: mine ? 0 : 1, borderColor: colors.line }}>
            <Text style={{ color: mine ? colors.onBrand : colors.ink }}>{m.body}</Text>
          </View></FadeIn>); }} />
      <View style={{ flexDirection: 'row', gap: 8, padding: 10, borderTopWidth: 1, borderColor: colors.line }}>
        <TextInput value={text} onChangeText={setText} placeholder="Mesaj yaz…" placeholderTextColor={colors.sub} maxLength={2000} multiline
          style={{ flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, maxHeight: 100, color: colors.ink }} />
        <Button title="Gönder" disabled={!text.trim() || busy} onPress={send} />
      </View>
    </KeyboardAvoidingView>
  );
}
