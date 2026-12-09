import React from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, ErrorState } from '../src/components/ui';
import { EmptyArt } from '../src/components/Illustrations';
import { FadeIn, ListSkeleton, PressableScale } from '../src/components/Motion';
import { followList } from '../src/lib/api';
import { useAsync } from '../src/lib/useAsync';
import { useAuth } from '../src/lib/auth';
import { Button } from '../src/components/ui';
import { removeFollower } from '../src/lib/social';
import { colors } from '../src/lib/theme';

export default function Follows() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind: 'followers' | 'following' }>();
  const router = useRouter(); const { userId } = useAuth();
  const mineList = kind === 'followers' && id === userId;
  const l = useAsync(() => followList(id, kind), [id, kind]);
  if (l.error) return <ErrorState message={l.error} onRetry={l.reload} />;
  if (l.loading && !l.data) return <ListSkeleton />;
  return (
    <FlatList data={l.data ?? []} keyExtractor={(u) => u.id}
      ListEmptyComponent={<EmptyArt kind="club" title={kind === 'followers' ? 'Henüz takipçi yok' : 'Henüz kimse takip edilmiyor'} text="Bu liste boş ya da profil özel." />}
      renderItem={({ item: u }) => (
        <FadeIn><PressableScale onPress={() => router.push(`/user/${u.id}`)} accessibilityRole="button" accessibilityLabel={`${u.display_name ?? u.username} profili`} scaleTo={0.985} style={{ padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line }}>
          <Avatar url={u.avatar_url} name={u.username} size={44} />
          <View><Text style={{ color: colors.ink, fontWeight: '600' }}>{u.display_name ?? u.username}</Text><Text style={{ color: colors.sub }}>@{u.username}</Text></View>
          {mineList && <View style={{ marginLeft: 'auto' }}><Button kind="ghost" title="Çıkar" onPress={() => Alert.alert('Takipçi çıkarılsın mı?', `@${u.username} seni takip etmeyi bırakır; haberi olmaz.`, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Çıkar', style: 'destructive', onPress: async () => { try { await removeFollower(u.id); l.reload(); } catch (e) { Alert.alert('Hata', e instanceof Error ? e.message : 'Olmadı'); } } }])} /></View>}
        </PressableScale></FadeIn>)} />
  );
}
