import React, { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Button, ErrorState, Loading } from '../src/components/ui';
import * as g from '../src/lib/groups';
import { useBusy } from '../src/lib/useBusy';
import { useAsync, friendly } from '../src/lib/useAsync';
import { colors } from '../src/lib/theme';
import { dateTR } from '../src/lib/format';

const inp = { backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink } as const;
const STATUS = { open: 'Yanıt bekliyor', answered: 'Yanıtlandı', closed: 'Kapatıldı' } as const;

export default function Support() {
  const { ref, type, about } = useLocalSearchParams<{ ref?: string; type?: string; about?: string }>();
  const list = useAsync(g.mySupport, []);
  const [subject, setSubject] = useState(about ? `${about} hakkında` : ''); const [body, setBody] = useState('');
  const [busy, lock] = useBusy();
  const send = () => lock(async () => {
    try { await g.createSupport(subject, body, type, ref); setBody(''); setSubject(''); await list.reload(); Alert.alert('Talebin Sayfiye destek ekibine iletildi', 'Yanıt gelince bildirim alacaksın.'); }
    catch (e) { Alert.alert('Gönderilemedi', friendly(e)); }
  });
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Yardım ve destek' }} />
      <Text style={{ color: colors.sub }}>Bir sorun yaşıyor ya da yardıma ihtiyacın varsa buradan Sayfiye destek ekibine yaz. Talebin yalnızca ekibin yetkili kişilerine (yönetici ve moderatörler) ulaşır; kimseye açık paylaşılmaz. Acil bir tehlike varsa yerel acil hatlarını ara.</Text>
      <TextInput value={subject} onChangeText={setSubject} placeholder="Konu" placeholderTextColor={colors.sub} maxLength={100} style={inp} />
      <TextInput value={body} onChangeText={setBody} placeholder="Ne oldu? Mümkün olduğunca ayrıntı ver." placeholderTextColor={colors.sub} maxLength={1500} multiline style={[inp, { minHeight: 110 }]} />
      <Button title="Destek talebi gönder" disabled={busy || subject.trim().length < 3 || body.trim().length < 5} onPress={send} />
      {!!list.data.length && <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 8 }}>Taleplerin</Text>}
      {list.data.map((s) => (
        <View key={s.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 4 }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{s.subject}</Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{dateTR(s.created_at)} · {STATUS[s.status]}</Text>
          <Text style={{ color: colors.ink }}>{s.body}</Text>
          {!!s.admin_reply && <View style={{ backgroundColor: colors.lavenderTint, borderRadius: 8, padding: 8 }}><Text style={{ color: colors.sub, fontSize: 12 }}>Destek ekibinin yanıtı</Text><Text style={{ color: colors.ink }}>{s.admin_reply}</Text></View>}
        </View>))}
    </ScrollView>
  );
}
