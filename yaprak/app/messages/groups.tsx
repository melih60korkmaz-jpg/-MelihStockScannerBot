import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Text, TextInput, View } from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { Avatar, Button, ErrorState } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { ListSkeleton, PressableScale } from '../../src/components/Motion';
import * as g from '../../src/lib/groups';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

export function GroupsBody({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const q = useAsync(g.myGroups, []);
  const inv = useAsync(g.myInvites, []);
  const canCreate = useAsync(g.chatCreationEnabled, []);
  const [code, setCode] = useState('');
  useFocusEffect(useCallback(() => { q.reload(); inv.reload(); }, [])); // eslint-disable-line
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); q.reload(); inv.reload(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data) return <ListSkeleton />;
  return (
    <FlatList data={q.data} keyExtractor={(x) => x.id}
      ListHeaderComponent={<View style={{ padding: 12, gap: 10 }}>
        {!embedded && <Stack.Screen options={{ title: 'Gruplarım' }} />}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {!!canCreate.data && <Button title="Grup kur" onPress={() => router.push('/messages/group-new')} />}
          <Button kind="soft" title="Grupları keşfet" onPress={() => router.push('/messages/discover')} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <TextInput value={code} onChangeText={setCode} placeholder="Davet kodu" placeholderTextColor={colors.sub} autoCapitalize="none" autoCorrect={false}
            style={{ flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink }} />
          <Button kind="ghost" title="Katıl" disabled={code.trim().length < 6} onPress={() => guard(async () => { const id = await g.joinByLink(code); setCode(''); router.push(`/messages/group/${id}`); })} />
        </View>
        {!!inv.data?.length && <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 4 }}>Grup davetleri</Text>}
        {inv.data?.map((i) => (
          <View key={i.group_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.lavenderTint, borderRadius: 12, padding: 10 }}>
            <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: '600' }}>{i.name}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>@{i.inviter_name} davet etti · {i.member_count} üye</Text></View>
            <Button title="Katıl" onPress={() => guard(() => g.respondInvite(i.group_id, true))} />
            <Button kind="ghost" title="Reddet" onPress={() => guard(() => g.respondInvite(i.group_id, false))} />
          </View>))}
      </View>}
      ListEmptyComponent={<EmptyArt kind="chat" title="Henüz bir grubun yok" text="Gruplar şimdilik yalnızca yönetici tarafından açılır. Sohbet etmek için Odalar bölümüne göz at." />}
      renderItem={({ item: x }) => (
        <PressableScale onPress={() => router.push(`/messages/group/${x.id}`)} accessibilityRole="button" accessibilityLabel={`${x.name} grubu${x.unread ? `, ${x.unread} okunmamış` : ''}`} scaleTo={0.985}
          style={{ flexDirection: 'row', gap: 12, padding: 14, borderBottomWidth: 1, borderColor: colors.line, alignItems: 'center' }}>
          <Avatar url={x.avatar_url} name={x.name} size={46} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.ink, fontWeight: x.unread ? '800' : '600' }}>{x.name}{x.notif_muted ? '  🔕' : ''}{x.status === 'closed' ? '  (kapalı)' : ''}</Text>
            <Text style={{ color: colors.sub }} numberOfLines={1}>{g.preview(x.last_kind, x.last_body)}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            {!!x.last_at && <Text style={{ color: colors.sub, fontSize: 11 }}>{dateTR(x.last_at)}</Text>}
            {x.unread > 0 && <Text style={{ color: colors.onBrand, backgroundColor: x.notif_muted ? colors.sub : colors.brand, borderRadius: 10, overflow: 'hidden', paddingHorizontal: 7, fontSize: 12, marginTop: 4 }}>{x.unread}</Text>}
          </View>
        </PressableScale>)} />
  );
}

export default function Groups() { return <GroupsBody />; }
