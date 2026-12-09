import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, ErrorState, Loading } from '../../src/components/ui';
import * as chat from '../../src/lib/chat';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors, rounds } from '../../src/lib/theme';

function Choice<T extends string>({ title, value, options, onChange }: { title: string; value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (<View style={{ gap: 8 }}>
    <Text style={{ color: colors.ink, fontWeight: '700' }}>{title}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => { const on = o.v === value; return (
        <Pressable key={o.v} onPress={() => onChange(o.v)} accessibilityRole="button" accessibilityState={{ selected: on }}
          style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: on ? colors.brand : colors.lavenderTint }}>
          <Text style={{ color: on ? colors.onBrand : colors.ink, fontSize: 13, fontWeight: '600' }}>{o.label}</Text>
        </Pressable>); })}
    </View></View>);
}
function Row({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
    <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: '700' }}>{label}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>{hint}</Text></View>
    <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
  </View>);
}

export default function ChatSettings() {
  const router = useRouter();
  const q = useAsync(chat.myChatPrefs, []);
  const [p, setP] = useState<chat.ChatPrefs | null>(null);
  useEffect(() => { if (q.data) setP(q.data); }, [q.data]);
  async function set(patch: Partial<chat.ChatPrefs>) {
    if (!p) return; const next = { ...p, ...patch }; setP(next);
    try { await chat.saveChatPrefs(next); } catch (e) { setP(p); Alert.alert('Kaydedilemedi', friendly(e)); }
  }
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!p) return <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 20 }}>
      <Choice title="Bana kimler mesaj gönderebilir?" value={p.who_can_message} onChange={(v) => set({ who_can_message: v })}
        options={[{ v: 'everyone', label: 'Herkes' }, { v: 'following', label: 'Takip ettiklerim' }, { v: 'friends', label: 'Arkadaşlarım' }, { v: 'nobody', label: 'Kimse' }]} />
      <Text style={{ color: colors.sub, fontSize: 12, marginTop: -10 }}>“Herkes” seçiliyken tanımadığın kişilerin ilk mesajı “İstekler” bölümüne düşer; sen kabul edene kadar sohbet açılmaz.{p.who_can_message === 'friends' ? '' : ''}</Text>
      <Choice title="Gruplara kimler beni ekleyebilir?" value={p.who_can_invite} onChange={(v) => set({ who_can_invite: v })}
        options={[{ v: 'everyone', label: 'Herkes' }, { v: 'friends', label: 'Arkadaşlarım' }, { v: 'nobody', label: 'Kimse' }]} />
      <Text style={{ color: colors.sub, fontSize: 12, marginTop: -10 }}>Grup sohbetleri yakında; bu tercih şimdiden kaydedilir.</Text>
      <Row label="Çevrimiçi durumumu göster" hint="Kapalıyken sen de başkalarınınkini göremezsin." value={p.show_online} onChange={(v) => set({ show_online: v })} />
      <Row label="Son görülmemi göster" hint="Kapalıyken sen de başkalarınınkini göremezsin." value={p.show_last_seen} onChange={(v) => set({ show_last_seen: v })} />
      <Row label="Okundu bilgisi" hint="İkiniz de açıkken karşı taraf mesajı gördüğünü bilir." value={p.read_receipts} onChange={(v) => set({ read_receipts: v })} />
      <Row label="Arkadaşlık isteği al" hint="Kapalıyken kimse sana arkadaşlık isteği gönderemez." value={p.friend_requests} onChange={(v) => set({ friend_requests: v })} />
      <Button kind="soft" title="Bildirim ayarları ve Rahatsız Etme" onPress={() => router.push('/notification-settings')} />
      <Button kind="soft" title="Yaptırımlarım ve itiraz" onPress={() => router.push('/sanctions')} />
      <Button kind="soft" title="Engellediklerim" onPress={() => router.push('/messages/blocked')} />
      <Button kind="soft" title="Yöneticiyle iletişime geç" onPress={() => router.push('/support')} />
    </ScrollView>
  );
}
