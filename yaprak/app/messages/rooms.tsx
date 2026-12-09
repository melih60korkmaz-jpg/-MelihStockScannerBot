import React, { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Button, ErrorState } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { ListSkeleton } from '../../src/components/Motion';
import * as g from '../../src/lib/groups';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors, rounds } from '../../src/lib/theme';

export function RoomsBody({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const [qs, setQs] = useState(''); const [q, setQ] = useState(''); const [cat, setCat] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => setQ(qs), 350); return () => clearTimeout(t); }, [qs]);
  const list = useAsync(() => g.discoverRooms(q, cat), [q, cat]);
  const canCreate = useAsync(g.chatCreationEnabled, []);
  const all = useAsync(() => g.discoverRooms(null, null), []);
  const cats = Array.from(new Set((all.data ?? []).map((r) => r.category)));
  const showFilters = (all.data?.length ?? 0) > 5;
  const open = async (r: g.Room) => { try { if (!r.joined) await g.joinGroup(r.id); router.push(`/messages/group/${r.id}`); } catch (e) { Alert.alert('Katılınamadı', friendly(e)); } };
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  return (
    <View style={{ flex: 1 }}>
      {!embedded && <Stack.Screen options={{ title: 'Topluluklar' }} />}
      <View style={{ flexDirection: 'row', gap: 8, margin: 12, marginBottom: 6 }}>
        {showFilters && <TextInput value={qs} onChangeText={setQs} placeholder="Oda ara…" placeholderTextColor={colors.sub} style={{ flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink }} />}
        {!!canCreate.data && <Button title="Oda kur" onPress={() => router.push('/messages/group-new?room=1')} />}
      </View>
      {showFilters && cats.length > 1 && <View style={{ height: 46 }}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 8, alignItems: 'center' }}>
        {[null, ...cats].map((c) => { const on = c === cat; return (
          <Pressable key={c ?? 'all'} onPress={() => setCat(c)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ minHeight: 34, paddingHorizontal: 12, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: on ? colors.brand : colors.lavenderTint }}>
            <Text style={{ color: on ? colors.onBrand : colors.ink, fontSize: 13 }}>{c ?? 'Tümü'}</Text></Pressable>); })}
      </ScrollView></View>}
      {!list.data ? <ListSkeleton /> : <FlatList data={list.data} keyExtractor={(x) => x.id}
        ListEmptyComponent={<EmptyArt kind="chat" title="Oda bulunamadı" text="Aramanı değiştir. Yeni oda önerini aşağıdan yöneticiye iletebilirsin." />}
        ListFooterComponent={<View style={{ padding: 16 }}><Button kind="ghost" title="Oda önerisi / yöneticiyle iletişim" onPress={() => router.push('/support')} /></View>}
        renderItem={({ item: r }) => (
          <Pressable onPress={() => open(r)} accessibilityRole="button" accessibilityLabel={`${r.name} odası, ${r.member_count} üye`} style={{ padding: 14, borderBottomWidth: 1, borderColor: colors.line, gap: 2 }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>{r.name}{r.official ? '  ✓ Resmi' : ''}{r.joined ? '  · Üyesin' : ''}</Text>
            <Text style={{ color: colors.sub, fontSize: 12 }}>{r.category} · {r.member_count} üye</Text>
            {!!r.description && <Text style={{ color: colors.sub }} numberOfLines={2}>{r.description}</Text>}
          </Pressable>)} />}
    </View>
  );
}

export default function Rooms() { return <RoomsBody />; }
