import React from 'react';
import { FlatList, Pressable, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Empty, ErrorState, Loading } from '../src/components/ui';
import { myNotes } from '../src/lib/api';
import { useAsync } from '../src/lib/useAsync';
import { colors } from '../src/lib/theme';
import { dateTR } from '../src/lib/format';

export default function Notes() {
  const router = useRouter();
  const n = useAsync(myNotes, []);
  if (n.error) return <ErrorState message={n.error} onRetry={n.reload} />;
  if (n.loading && !n.data) return <Loading />;
  return (
    <FlatList data={n.data ?? []} keyExtractor={(x) => x.id} ListEmptyComponent={<Empty text="Henüz vurgu ya da notun yok. Okurken bir paragrafa uzun basarak ekleyebilirsin." />}
      renderItem={({ item: x }) => (
        <Pressable onPress={() => router.push(`/read/${x.chapter_id}`)} style={{ padding: 14, borderBottomWidth: 1, borderColor: colors.line }}>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{x.books?.title} · {dateTR(x.created_at)}</Text>
          <Text style={{ color: colors.ink, marginTop: 4, backgroundColor: '#E8C25C55' }} numberOfLines={4}>{x.quote}</Text>
          {!!x.note && <Text style={{ color: colors.ink, marginTop: 4 }}>📝 {x.note}</Text>}
        </Pressable>)} />
  );
}
