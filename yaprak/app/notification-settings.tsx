import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { ErrorState, Loading } from '../src/components/ui';
import * as chat from '../src/lib/chat';
import { useAsync, friendly } from '../src/lib/useAsync';
import { colors, rounds } from '../src/lib/theme';

const TYPES: [keyof chat.NotifPrefs, string, string][] = [
  ['t_follows', 'Yeni takipçi', 'Biri seni takip ettiğinde'], ['t_likes', 'Beğeniler', 'Kitabın beğenildiğinde'], ['t_comments', 'Yorumlar', 'Kitabına veya gönderine yorum geldiğinde'],
  ['t_chapters', 'Yeni bölüm ve kitaplar', 'Takip ettiğin yazarlardan'], ['t_messages', 'Özel mesajlar', 'Sana mesaj geldiğinde (sessize aldıkların hariç)'],
  ['t_friends', 'Arkadaşlık', 'İstek geldiğinde veya kabul edildiğinde'], ['t_groups', 'Grup ve oda', 'Mesajına yanıt ve duyurular (sessize aldığın gruplar hariç)'],
  ['t_reading', 'Okuma ve yazma', 'Hedefler, rozetler, beta, yarışma ve kulüp bildirimleri']];
const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const okTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: on ? colors.brand : colors.lavenderTint }}>
    <Text style={{ color: on ? colors.onBrand : colors.ink, fontSize: 13, fontWeight: '600' }}>{label}</Text></Pressable>;
}
function Row({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
    <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: '700' }}>{label}</Text>{!!hint && <Text style={{ color: colors.sub, fontSize: 12 }}>{hint}</Text>}</View>
    <Switch value={value} onValueChange={onChange} accessibilityLabel={label} /></View>);
}

export default function NotificationSettings() {
  const q = useAsync(chat.myNotifPrefs, []);
  const [p, setP] = useState<chat.NotifPrefs | null>(null);
  const [start, setStart] = useState(''); const [end, setEnd] = useState('');
  useEffect(() => { if (q.data) { setP(q.data); setStart(q.data.dnd_start); setEnd(q.data.dnd_end); } }, [q.data]);
  async function save(patch: Parameters<typeof chat.setNotifPrefs>[0]) {
    if (!p) return;
    try { await chat.setNotifPrefs({ tz: chat.deviceTz(), ...patch }); await q.reload(); } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); }
  }
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!p) return <Loading />;
  const snoozed = !!p.snooze_until && new Date(p.snooze_until) > new Date();
  const toggleDay = (d: number) => { const next = p.dnd_days.includes(d) ? p.dnd_days.filter((x) => x !== d) : [...p.dnd_days, d].sort(); save({ dnd_days: next }); };
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Bildirim ayarları' }} />
      {p.in_dnd && <Text style={{ color: colors.ink, backgroundColor: colors.lavenderTint, padding: 10, borderRadius: 10 }}>🌙 Şu an Rahatsız Etme açık: telefona bildirim düşmez (uygulama içinde görünür).</Text>}
      <Row label="Anlık bildirimler (telefona)" hint="Kapatırsan hiçbir bildirim telefona düşmez; uygulama içi liste çalışır." value={p.push_enabled} onChange={(v) => save({ push_enabled: v })} />

      <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '800' }}>Rahatsız Etme</Text>
      <View style={{ gap: 8 }}>
        <Text style={{ color: colors.ink, fontWeight: '700' }}>Şimdi sessize al</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label="1 saat" on={false} onPress={() => save({ snooze_minutes: 60 })} />
          <Chip label="8 saat" on={false} onPress={() => save({ snooze_minutes: 480 })} />
          <Chip label="24 saat" on={false} onPress={() => save({ snooze_minutes: 1440 })} />
          {snoozed && <Chip label="Sessizi kaldır" on onPress={() => save({ snooze_minutes: 0 })} />}
        </View>
        {snoozed && <Text style={{ color: colors.sub, fontSize: 12 }}>{new Date(p.snooze_until!).toLocaleString('tr-TR', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })} tarihine kadar tüm anlık bildirimler kapalı.</Text>}
      </View>
      <Row label="Zamanlanmış Rahatsız Etme" hint="Seçtiğin saat ve günlerde telefona bildirim düşmez." value={p.dnd_enabled} onChange={(v) => save({ dnd_enabled: v })} />
      {p.dnd_enabled && <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Text style={{ color: colors.ink }}>Başlangıç</Text>
          <TextInput value={start} onChangeText={setStart} onEndEditing={() => okTime(start) ? save({ dnd_start: start }) : setStart(p.dnd_start)} placeholder="23:00" placeholderTextColor={colors.sub} maxLength={5} keyboardType="numbers-and-punctuation"
            style={{ width: 70, backgroundColor: colors.card, borderRadius: 10, padding: 8, borderWidth: 1, borderColor: colors.line, color: colors.ink, textAlign: 'center' }} />
          <Text style={{ color: colors.ink }}>Bitiş</Text>
          <TextInput value={end} onChangeText={setEnd} onEndEditing={() => okTime(end) ? save({ dnd_end: end }) : setEnd(p.dnd_end)} placeholder="08:00" placeholderTextColor={colors.sub} maxLength={5} keyboardType="numbers-and-punctuation"
            style={{ width: 70, backgroundColor: colors.card, borderRadius: 10, padding: 8, borderWidth: 1, borderColor: colors.line, color: colors.ink, textAlign: 'center' }} />
        </View>
        <Text style={{ color: colors.sub, fontSize: 12 }}>Saat biçimi SS:DD (ör. 23:00). Bitiş saati başlangıçtan önceyse gece yarısını aşar. Saat dilimi: {p.tz}</Text>
        <Text style={{ color: colors.ink, fontWeight: '700' }}>Günler (pencerenin başladığı gün)</Text>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>{DAYS.map((d, i) => <Chip key={d} label={d} on={p.dnd_days.includes(i + 1)} onPress={() => toggleDay(i + 1)} />)}</View>
        <Text style={{ color: colors.ink, fontWeight: '700' }}>Bu saatlerde</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="Hepsi kapalı" on={p.dnd_level === 'all'} onPress={() => save({ dnd_level: 'all' })} />
          <Chip label="Yalnızca önemliler" on={p.dnd_level === 'important'} onPress={() => save({ dnd_level: 'important' })} />
        </View>
        <Text style={{ color: colors.sub, fontSize: 12 }}>Önemli: yönetici/destek yanıtları, itiraz sonucu, grup duyuruları ve arkadaşlarından gelen mesaj ve istekler.</Text>
      </View>}

      <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '800' }}>Bildirim türleri</Text>
      {TYPES.map(([k, l, h]) => <Row key={k} label={l} hint={h} value={p[k] as boolean} onChange={(v) => save({ [k]: v })} />)}
      <Text style={{ color: colors.sub, fontSize: 12 }}>Kapattığın türden hiç bildirim oluşmaz. Tek tek konuşmaları ve grupları o konuşmanın/grubun menüsünden sessize alabilirsin.</Text>
    </ScrollView>
  );
}
