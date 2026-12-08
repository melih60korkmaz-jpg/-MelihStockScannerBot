import React from 'react';
import { FlatList, Pressable, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Empty, ErrorState, Loading } from '../src/components/ui';
import { followList } from '../src/lib/api';
import { useAsync } from '../src/lib/useAsync';
import { colors } from '../src/lib/theme';

export default function Follows() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind: 'followers' | 'following' }>();
  const router = useRouter();
  const l = useAsync(() => followList(id, kind), [id, kind]);
  if (l.error) return <ErrorState message={l.error} onRetry={l.reload} />;
  if (l.loading && !l.data) return <Loading />;
  return (
    <FlatList data={l.data ?? []} keyExtractor={(u) => u.id}
      ListEmptyComponent={<Empty text={kind === 'followers' ? 'Henüz takipçi yok (ya da bu profil özel).' : 'Henüz kimse takip edilmiyor (ya da bu profil özel).'} />}
      renderItem={({ item: u }) => (
        <Pressable onPress={() => router.push(`/user/${u.id}`)} style={{ padding: 14, borderBottomWidth: 1, borderColor: colors.line }}>
          <Text style={{ color: colors.ink, fontWeight: '600' }}>{u.display_name ?? u.username}</Text><Text style={{ color: colors.sub }}>@{u.username}</Text>
        </Pressable>)} />
  );
}
