import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { Avatar, ErrorState } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { FadeIn, ListSkeleton, PressableScale } from '../../src/components/Motion';
import { IconButton } from '../../src/components/kit';
import * as chat from '../../src/lib/chat';
import { useAsync } from '../../src/lib/useAsync';
import { colors, rounds } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

type Tab = 'inbox' | 'requests' | 'archive';
const TABS: { v: Tab; label: string }[] = [{ v: 'inbox', label: 'Mesajlarım' }, { v: 'requests', label: 'İstekler' }, { v: 'archive', label: 'Arşiv' }];

export function HubBody({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('inbox');
  const box = useAsync(() => chat.inbox(false), []);
  const arch = useAsync(() => chat.inbox(true), []);
  const reqs = useAsync(chat.messageRequests, []);
  useFocusEffect(useCallback(() => { box.reload(); arch.reload(); reqs.reload(); chat.touchPresence(); }, [])); // eslint-disable-line
  const err = box.error || reqs.error || arch.error;
  if (err) return <ErrorState message={err} onRetry={() => { box.reload(); reqs.reload(); arch.reload(); }} />;
  const nReq = reqs.data?.length ?? 0;
  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6, gap: 8 }}>
      {TABS.map((t) => { const on = tab === t.v; return (
        <Pressable key={t.v} onPress={() => setTab(t.v)} accessibilityRole="button" accessibilityState={{ selected: on }}
          style={{ minHeight: 34, paddingHorizontal: 14, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: on ? colors.brand : colors.lavenderTint }}>
          <Text style={{ color: on ? colors.onBrand : colors.ink, fontSize: 13, fontWeight: '600' }}>{t.label}{t.v === 'requests' && nReq ? ` (${nReq})` : ''}</Text>
        </Pressable>); })}
      {!embedded && <Pressable onPress={() => router.push('/messages/groups')} accessibilityRole="button" style={{ minHeight: 34, paddingHorizontal: 14, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: colors.lavenderTint }}>
        <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>Gruplar</Text></Pressable>}
      {!embedded && <Pressable onPress={() => router.push('/messages/rooms')} accessibilityRole="button" style={{ minHeight: 34, paddingHorizontal: 14, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: colors.lavenderTint }}>
        <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>Topluluklar</Text></Pressable>}
      {embedded && <Pressable onPress={() => router.push('/messages/settings')} accessibilityRole="button" style={{ minHeight: 34, paddingHorizontal: 14, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: colors.lavenderTint }}><Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>⚙ Ayarlar</Text></Pressable>}
    </View>);
  const stack = embedded ? null : <Stack.Screen options={{ title: 'Sohbet', headerRight: () => <View style={{ flexDirection: 'row' }}><IconButton icon="users" label="Arkadaşlarım" onPress={() => router.push('/messages/friends')} /><IconButton icon="settings" label="Sohbet ayarları" onPress={() => router.push('/messages/settings')} /></View> }} />;
  if (tab === 'requests') {
    return (<View style={{ flex: 1 }}>{stack}{header}
      {!reqs.data ? <ListSkeleton /> : <FlatList data={reqs.data} keyExtractor={(r) => r.other_id}
        ListHeaderComponent={<Text style={{ color: colors.sub, fontSize: 12, paddingHorizontal: 14, paddingBottom: 8 }}>Tanımadığın kişilerden gelen ilk mesajlar burada bekler. Kabul etmeden sohbet açılmaz.</Text>}
        ListEmptyComponent={<EmptyArt kind="chat" title="Bekleyen istek yok" text="Yeni mesaj istekleri burada görünür." />}
        renderItem={({ item: r }) => (
          <FadeIn><PressableScale onPress={() => router.push(`/messages/${r.other_id}`)} accessibilityRole="button" accessibilityLabel={`${r.display_name ?? r.username} mesaj isteği`} scaleTo={0.985}
            style={{ flexDirection: 'row', gap: 12, padding: 14, borderBottomWidth: 1, borderColor: colors.line, alignItems: 'center' }}>
            <Avatar url={r.avatar_url} name={r.username} size={46} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.ink, fontWeight: '700' }}>{r.display_name ?? r.username}</Text>
              <Text style={{ color: colors.sub }} numberOfLines={1}>{chat.kindPreview(r.first_kind, r.first_body)}</Text>
            </View>
            <Text style={{ color: colors.sub, fontSize: 11 }}>{dateTR(r.at)}</Text>
          </PressableScale></FadeIn>)} />}
    </View>);
  }
  const src = tab === 'inbox' ? box : arch;
  if (!src.data) return <View style={{ flex: 1 }}>{stack}{header}<ListSkeleton /></View>;
  return (
    <View style={{ flex: 1 }}>{stack}{header}
      <FlatList data={src.data} keyExtractor={(r) => r.other_id}
        ListEmptyComponent={<EmptyArt kind="chat" title={tab === 'inbox' ? 'Henüz mesajın yok' : 'Arşiv boş'} text={tab === 'inbox' ? 'Bir kullanıcının profilinden “Mesaj gönder” ile sohbet başlatabilirsin.' : 'Arşivlediğin sohbetler burada durur; yeni mesaj gelirse geri döner.'} />}
        renderItem={({ item: r }) => (
          <FadeIn><PressableScale onPress={() => router.push(`/messages/${r.other_id}`)} accessibilityRole="button" accessibilityLabel={`${r.display_name ?? r.username} ile sohbet${r.unread ? `, ${r.unread} okunmamış` : ''}`} scaleTo={0.985}
            style={{ flexDirection: 'row', gap: 12, padding: 14, borderBottomWidth: 1, borderColor: colors.line, alignItems: 'center' }}>
            <Avatar url={r.avatar_url} name={r.username} size={46} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.ink, fontWeight: r.unread ? '800' : '600' }}>{r.display_name ?? r.username}{r.muted ? '  🔕' : ''}</Text>
              <Text style={{ color: colors.sub }} numberOfLines={1}>{r.status === 'pending' ? 'İstek gönderildi · ' : ''}{chat.kindPreview(r.last_kind, r.last_body)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: colors.sub, fontSize: 11 }}>{dateTR(r.last_at)}</Text>
              {r.unread > 0 && <Text style={{ color: colors.onBrand, backgroundColor: r.muted ? colors.sub : colors.brand, borderRadius: 10, overflow: 'hidden', paddingHorizontal: 7, fontSize: 12, marginTop: 4 }}>{r.unread}</Text>}
            </View>
          </PressableScale></FadeIn>)} />
    </View>
  );
}

export default function Hub() { return <HubBody />; }
