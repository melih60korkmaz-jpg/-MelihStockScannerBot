import React from 'react';
import { FlatList, Pressable, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Empty, ErrorState, Loading } from '../../../src/components/ui';
import * as a3 from '../../../src/lib/api3';
import { useAsync } from '../../../src/lib/useAsync';
import { colors } from '../../../src/lib/theme';

export default function BetaBook() {
  const { id } = useLocalSearchParams<{ id: string }>(); const router = useRouter();
  const list = useAsync(() => a3.betaChapters(id), [id]);
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (list.loading && !list.data) return <Loading />;
  return (
    <FlatList data={list.data ?? []} keyExtractor={(c) => c.id} contentContainerStyle={{ padding: 16 }}
      ListEmptyComponent={<Empty text="Erişimin olan bölüm yok (davetin süresi dolmuş ya da iptal edilmiş olabilir)." />}
      renderItem={({ item: c }) => (
        <Pressable onPress={() => router.push({ pathname: '/beta/chapter/[id]', params: { id: c.id } })} accessibilityRole="button" style={{ paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.line }}>
          <Text style={{ color: colors.ink, fontWeight: '600' }}>{c.pos}. {c.title}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>{c.word_count} kelime</Text>
        </Pressable>)} />
  );
}
