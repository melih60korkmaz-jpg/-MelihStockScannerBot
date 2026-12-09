import React from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar, Button, ErrorState } from '../src/components/ui';
import { EmptyArt } from '../src/components/Illustrations';
import { ListSkeleton } from '../src/components/Motion';
import * as soc from '../src/lib/social';
import { useAsync, friendly } from '../src/lib/useAsync';
import { colors } from '../src/lib/theme';

/** Gizli hesap sahibi: gelen takip isteklerini kabul / reddet. */
export default function FollowRequests() {
  const router = useRouter(); const q = useAsync(soc.myFollowRequests, []);
  const act = async (id: string, accept: boolean) => { try { await soc.respondFollow(id, accept); q.reload(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data) return <ListSkeleton rows={4} />;
  return (
    <FlatList data={q.data} keyExtractor={(r) => r.user_id}
      ListEmptyComponent={<EmptyArt kind="chat" title="Bekleyen istek yok" text="Hesabın gizliyken seni takip etmek isteyenler burada görünür." />}
      renderItem={({ item: r }) => (
        <View style={{ flexDirection: 'row', gap: 12, padding: 14, alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line }}>
          <Pressable onPress={() => router.push(`/user/${r.user_id}`)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', flex: 1 }} accessibilityRole="link">
            <Avatar url={r.avatar_url} name={r.username} size={44} /><Text numberOfLines={1} style={{ color: colors.ink, fontWeight: '600', flex: 1 }}>{r.display_name ?? r.username}</Text></Pressable>
          <Button title="Kabul" onPress={() => act(r.user_id, true)} />
          <Button kind="ghost" title="Reddet" onPress={() => act(r.user_id, false)} />
        </View>)} />
  );
}
