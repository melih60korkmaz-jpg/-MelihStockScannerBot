import React, { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar, Button, ErrorState } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { ListSkeleton } from '../../src/components/Motion';
import * as g from '../../src/lib/groups';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors, rounds } from '../../src/lib/theme';

export default function Discover() {
  const router = useRouter();
  const [qs, setQs] = useState(''); const [q, setQ] = useState(''); const [cat, setCat] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => setQ(qs), 350); return () => clearTimeout(t); }, [qs]);
  const list = useAsync(() => g.discover(q, cat), [q, cat]);
  const join = async (x: g.Disc) => { try { const r = await g.joinGroup(x.id); if (r === 'member') router.push(`/messages/group/${x.id}`); else { Alert.alert('İstek gönderildi', 'Yöneticiler onaylayınca gruba katılırsın.'); list.reload(); } } catch (e) { Alert.alert('Katılınamadı', friendly(e)); } };
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  return (
    <View style={{ flex: 1 }}>
      <TextInput value={qs} onChangeText={setQs} placeholder="Grup ara…" placeholderTextColor={colors.sub} style={{ margin: 12, marginBottom: 6, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink }} />
      <View style={{ height: 46 }}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 8, alignItems: 'center' }}>
        {[null, ...g.CATEGORIES].map((c) => { const on = c === cat; return (
          <Pressable key={c ?? 'all'} onPress={() => setCat(c)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ minHeight: 34, paddingHorizontal: 12, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: on ? colors.brand : colors.lavenderTint }}>
            <Text style={{ color: on ? colors.onBrand : colors.ink, fontSize: 13 }}>{c ?? 'Tümü'}</Text></Pressable>); })}
      </ScrollView></View>
      {!list.data ? <ListSkeleton /> : <FlatList data={list.data} keyExtractor={(x) => x.id}
        ListEmptyComponent={<EmptyArt kind="chat" title="Grup bulunamadı" text="Aramanı değiştir ya da kendi grubunu kur." />}
        renderItem={({ item: x }) => (
          <View style={{ flexDirection: 'row', gap: 12, padding: 14, borderBottomWidth: 1, borderColor: colors.line, alignItems: 'center' }}>
            <Avatar url={x.avatar_url} name={x.name} size={46} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.ink, fontWeight: '700' }}>{x.name}</Text>
              <Text style={{ color: colors.sub, fontSize: 12 }}>{x.category} · {g.KIND_LABEL[x.kind]} · {x.member_count} üye</Text>
              {!!x.description && <Text style={{ color: colors.sub }} numberOfLines={2}>{x.description}</Text>}
            </View>
            {x.joined ? <Button kind="soft" title="Aç" onPress={() => router.push(`/messages/group/${x.id}`)} />
              : x.requested ? <Text style={{ color: colors.sub, fontSize: 12 }}>İstek bekliyor</Text>
              : <Button title={x.kind === 'approval' ? 'İstek gönder' : 'Katıl'} onPress={() => join(x)} />}
          </View>)} />}
    </View>
  );
}
