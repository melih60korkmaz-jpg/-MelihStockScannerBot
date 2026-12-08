import React from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BookCard, Button, Empty, ErrorState, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { BadgeGrid } from '../(tabs)/profile';

export default function UserPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const router = useRouter();
  const p = useAsync(() => api.getProfile(id), [id]);
  const fol = useAsync(() => api.isFollowing(userId!, id), [id, userId]);
  const books = useAsync(() => api.listBooks({ authorId: id, sort: 'new' }), [id]);
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (p.error) return <ErrorState message={p.error} onRetry={p.reload} />;
  if (!p.data) return <Loading />;
  const u = p.data; const mine = id === userId;
  return (
    <FlatList data={books.data ?? []} keyExtractor={(b) => b.id} numColumns={2} columnWrapperStyle={{ gap: 12, paddingHorizontal: 16, marginBottom: 16 }}
      ListHeaderComponent={
        <View>
          <View style={{ alignItems: 'center', padding: 16 }}>
            {u.avatar_url ? <Image source={{ uri: u.avatar_url }} style={{ width: 88, height: 88, borderRadius: 44 }} />
              : <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 32 }}>{u.username[0].toUpperCase()}</Text></View>}
            <Text style={{ fontSize: 20, fontWeight: '800', marginTop: 8, color: colors.ink }}>{u.display_name ?? u.username}{u.is_private ? ' 🔒' : ''}</Text>
            <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
              <Pressable onPress={() => router.push({ pathname: '/follows', params: { id, kind: 'followers' } })}><Text style={{ color: colors.sub }}><Text style={{ fontWeight: '800', color: colors.ink }}>{u.followers}</Text> takipçi</Text></Pressable>
              <Pressable onPress={() => router.push({ pathname: '/follows', params: { id, kind: 'following' } })}><Text style={{ color: colors.sub }}><Text style={{ fontWeight: '800', color: colors.ink }}>{u.following}</Text> takip</Text></Pressable>
            </View>
            {u.bio ? <Text style={{ color: colors.ink, textAlign: 'center', marginTop: 8 }}>{u.bio}</Text> : u.is_private && !mine ? <Text style={{ color: colors.sub, marginTop: 8 }}>Bu profil özel. Hakkında yazısı yalnızca takipçilere görünür.</Text> : null}
            {!mine && (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
                <Button title={fol.data ? 'Takibi bırak' : 'Takip et'} onPress={() => guard(async () => { await api.setFollow(userId!, id, !fol.data); await Promise.all([fol.reload(), p.reload()]); })} />
                <Button kind="ghost" title="Mesaj gönder" onPress={() => router.push(`/messages/${id}`)} />
                <Button kind="ghost" title="Engelle" onPress={() => Alert.alert('Kullanıcı engellensin mi?', 'Bu kullanıcı sizi takip edemez ve yorumları size görünmez.', [{ text: 'Vazgeç', style: 'cancel' },
                  { text: 'Engelle', style: 'destructive', onPress: () => guard(async () => { await api.blockUser(userId!, id); Alert.alert('Kullanıcı engellendi'); }) }])} />
                <Button kind="ghost" title="Bildir" onPress={() => guard(async () => { await api.report(userId!, 'user', id, 'Kullanıcı bildirimi'); Alert.alert('Teşekkürler', 'Bildiriminiz alındı.'); })} />
              </View>)}
          </View>
          <BadgeGridPublic id={id} />
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.ink, marginHorizontal: 16, marginTop: 16, marginBottom: 10 }}>Yayımlanan kitaplar</Text>
        </View>}
      ListEmptyComponent={<Empty text="Henüz yayımlanmış kitap yok." />}
      renderItem={({ item }) => <View style={{ flex: 1 }}><BookCard book={item} width={150} /></View>} />
  );
}
function BadgeGridPublic({ id }: { id: string }) {
  const all = useAsync(api.allBadges, []); const mine = useAsync(() => api.earnedBadges(id), [id]);
  const got = (all.data ?? []).filter((b) => mine.data?.includes(b.key));
  if (!got.length) return null;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 16 }}>{got.map((b) => <Text key={b.key} style={{ fontSize: 12, color: colors.brandDark, backgroundColor: colors.tint, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12 }}>{b.kind === 'writer' ? '✒️' : '📖'} {b.name}</Text>)}</View>;
}
