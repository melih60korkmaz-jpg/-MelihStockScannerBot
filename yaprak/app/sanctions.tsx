import React, { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Button, ErrorState, Loading } from '../src/components/ui';
import * as chat from '../src/lib/chat';
import { useBusy } from '../src/lib/useBusy';
import { useAsync, friendly } from '../src/lib/useAsync';
import { colors } from '../src/lib/theme';
import { dateTR } from '../src/lib/format';

const KIND = { warning: 'Uyarı', mute: 'Geçici susturma', ban: 'Sohbet yasağı' } as const;
const APPEAL = { open: 'İtirazın inceleniyor', accepted: 'İtirazın kabul edildi', rejected: 'İtirazın reddedildi' } as const;

export default function Sanctions() {
  const q = useAsync(chat.mySanctions, []);
  const [open, setOpen] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [busy, lock] = useBusy();
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data) return <Loading />;
  const send = (id: string) => lock(async () => { try { await chat.createChatAppeal(id, msg); setMsg(''); setOpen(null); await q.reload(); Alert.alert('İtirazın gönderildi', 'Yöneticiler inceleyip sonucu bildirim olarak iletecek.'); } catch (e) { Alert.alert('Gönderilemedi', friendly(e)); } });
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Yaptırımlarım' }} />
      {!q.data.length && <Text style={{ color: colors.sub, textAlign: 'center', marginTop: 30 }}>Hesabında sohbet yaptırımı yok.</Text>}
      {q.data.map((s) => (
        <View key={s.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: s.active ? colors.brand : colors.line, padding: 12, gap: 4 }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{KIND[s.kind]}{s.active ? ' · etkin' : s.status === 'lifted' ? ' · kaldırıldı' : ' · süresi doldu'}</Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{dateTR(s.created_at)}{s.expires_at ? ` · bitiş: ${new Date(s.expires_at).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</Text>
          <Text style={{ color: colors.ink }}>Gerekçe: {s.reason}</Text>
          {!!s.appeal_status && <Text style={{ color: colors.ink, fontWeight: '600' }}>{APPEAL[s.appeal_status]}{s.appeal_note ? ` — ${s.appeal_note}` : ''}</Text>}
          {s.active && s.kind !== 'warning' && s.appeal_status !== 'open' && (open === s.id
            ? <View style={{ gap: 8, marginTop: 6 }}>
                <TextInput value={msg} onChangeText={setMsg} placeholder="Neden haksız olduğunu düşünüyorsun? (en az 10 karakter)" placeholderTextColor={colors.sub} multiline maxLength={1000}
                  style={{ backgroundColor: colors.bg, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink, minHeight: 80 }} />
                <View style={{ flexDirection: 'row', gap: 8 }}><Button title="İtirazı gönder" disabled={busy || msg.trim().length < 10} onPress={() => send(s.id)} /><Button kind="ghost" title="Vazgeç" onPress={() => setOpen(null)} /></View>
              </View>
            : <Button kind="soft" title="İtiraz et" onPress={() => { setOpen(s.id); setMsg(''); }} />)}
        </View>))}
    </ScrollView>
  );
}
