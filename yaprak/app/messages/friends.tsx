import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Avatar, Button, ErrorState } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { ListSkeleton } from '../../src/components/Motion';
import * as chat from '../../src/lib/chat';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors, rounds } from '../../src/lib/theme';

type Tab = 'friends' | 'incoming' | 'outgoing';
const TABS: { v: Tab; label: string }[] = [{ v: 'friends', label: 'Arkadaşlarım' }, { v: 'incoming', label: 'Gelen' }, { v: 'outgoing', label: 'Giden' }];

export function FriendsBody({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  void embedded;
  const [tab, setTab] = useState<Tab>('friends');
  const q = useAsync(() => chat.myFriends(tab), [tab]);
  const inc = useAsync(() => chat.myFriends('incoming'), []);
  useFocusEffect(useCallback(() => { q.reload(); inc.reload(); }, [tab])); // eslint-disable-line
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); q.reload(); inc.reload(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: 8, padding: 12 }}>
        {TABS.map((t) => { const on = tab === t.v; return (
          <Pressable key={t.v} onPress={() => setTab(t.v)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ minHeight: 34, paddingHorizontal: 14, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: on ? colors.brand : colors.lavenderTint }}>
            <Text style={{ color: on ? colors.onBrand : colors.ink, fontSize: 13, fontWeight: '600' }}>{t.label}{t.v === 'incoming' && inc.data?.length ? ` (${inc.data.length})` : ''}</Text>
          </Pressable>); })}
      </View>
      {!q.data ? <ListSkeleton /> : <FlatList data={q.data} keyExtractor={(r) => r.user_id}
        ListEmptyComponent={<EmptyArt kind="chat" title={tab === 'friends' ? 'Henüz arkadaşın yok' : tab === 'incoming' ? 'Gelen istek yok' : 'Giden istek yok'} text="Bir kullanıcının profilinden “Arkadaş ekle” ile istek gönderebilirsin." />}
        renderItem={({ item: r }) => (
          <View style={{ flexDirection: 'row', gap: 10, padding: 14, alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line }}>
            <Pressable onPress={() => router.push(`/user/${r.user_id}`)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', flex: 1 }} accessibilityRole="button" accessibilityLabel={`${r.display_name ?? r.username} profili`}>
              <Avatar url={r.avatar_url} name={r.username} size={42} />
              <Text style={{ color: colors.ink, fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>{r.display_name ?? r.username}</Text>
            </Pressable>
            {tab === 'friends' && <><Button kind="soft" title="Mesaj" onPress={() => router.push(`/messages/${r.user_id}`)} />
              <Button kind="ghost" title="Çıkar" onPress={() => Alert.alert('Arkadaşlıktan çıkarılsın mı?', undefined, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Çıkar', style: 'destructive', onPress: () => act(() => chat.removeFriend(r.user_id)) }])} /></>}
            {tab === 'incoming' && <><Button title="Kabul" onPress={() => act(() => chat.respondFriend(r.user_id, true))} /><Button kind="ghost" title="Reddet" onPress={() => act(() => chat.respondFriend(r.user_id, false))} /></>}
            {tab === 'outgoing' && <Button kind="ghost" title="Geri çek" onPress={() => act(() => chat.removeFriend(r.user_id))} />}
          </View>)} />}
    </View>
  );
}

export default function Friends() { return <FriendsBody />; }
