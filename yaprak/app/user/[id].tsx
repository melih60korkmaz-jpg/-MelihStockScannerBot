import React from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { BookCard, Button, Empty, ErrorState, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { supabase } from '../../src/lib/supabase';
import { colors } from '../../src/lib/theme';

export default function UserPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const p = useAsync(() => api.getProfile(id), [id]);
  const counts = useAsync(() => api.followCounts(id), [id]);
  const fol = useAsync(() => api.isFollowing(userId!, id), [id, userId]);
  const books = useAsync(() => api.listBooks({ authorId: id, sort: 'new' }), [id]);
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (p.error) return <ErrorState message={p.error} onRetry={p.reload} />;
  if (!p.data) return <Loading />;
  const mine = id === userId;
  return (
    <FlatList data={books.data ?? []} keyExtractor={(b) => b.id} numColumns={2} columnWrapperStyle={{ gap: 12, paddingHorizontal: 16, marginBottom: 16 }}
      ListHeaderComponent={
        <View style={{ alignItems: 'center', padding: 16 }}>
          {p.data.avatar_url ? <Image source={{ uri: p.data.avatar_url }} style={{ width: 88, height: 88, borderRadius: 44 }} />
            : <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 32 }}>{p.data.username[0].toUpperCase()}</Text></View>}
          <Text style={{ fontSize: 20, fontWeight: '800', marginTop: 8, color: colors.ink }}>{p.data.display_name ?? p.data.username}</Text>
          <Text style={{ color: colors.sub }}>@{p.data.username} · {counts.data?.followers ?? 0} takipçi · {counts.data?.following ?? 0} takip</Text>
          {!!p.data.bio && <Text style={{ color: colors.ink, textAlign: 'center', marginTop: 8 }}>{p.data.bio}</Text>}
          {!mine && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <Button title={fol.data ? 'Takibi bırak' : 'Takip et'} onPress={() => guard(async () => { await api.setFollow(userId!, id, !fol.data); await Promise.all([fol.reload(), counts.reload()]); })} />
              <Button kind="ghost" title="Engelle" onPress={() => Alert.alert('Kullanıcı engellensin mi?', 'Bu kullanıcı sizi takip edemez ve yorumları size görünmez.', [{ text: 'Vazgeç', style: 'cancel' },
                { text: 'Engelle', style: 'destructive', onPress: () => guard(async () => { const r = await supabase.from('blocked_users').insert({ blocker_id: userId, blocked_id: id }); if (r.error) throw new Error(r.error.message); Alert.alert('Kullanıcı engellendi'); }) }])} />
              <Button kind="ghost" title="Bildir" onPress={() => guard(async () => { await api.report(userId!, 'user', id, 'Kullanıcı bildirimi'); Alert.alert('Teşekkürler', 'Bildiriminiz alındı.'); })} />
            </View>)}
        </View>}
      ListEmptyComponent={<Empty text="Henüz yayımlanmış kitap yok." />}
      renderItem={({ item }) => <View style={{ flex: 1 }}><BookCard book={item} width={150} /></View>} />
  );
}
