import React from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, BookCard, Button, ErrorState, Loading } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { FadeIn, FollowButton } from '../../src/components/Motion';
import { SERIF_BOLD } from '../../src/lib/fonts';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { BadgeGrid } from '../(tabs)/profile';
import * as v2 from '../../src/lib/api2';

export default function UserPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const router = useRouter();
  const p = useAsync(() => api.getProfile(id), [id]);
  const fol = useAsync(() => api.isFollowing(userId!, id), [id, userId]);
  const books = useAsync(async () => {
    const own = await api.listBooks({ authorId: id, sort: 'new' });
    const co = (await v2.coAuthoredBookIds(id)).filter((b) => !own.some((o) => o.id === b));
    return co.length ? [...own, ...(await api.listBooks({ ids: co }))] : own;
  }, [id]);
  const posts = useAsync(() => v2.userPosts(id), [id]);
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (p.error) return <ErrorState message={p.error} onRetry={p.reload} />;
  if (!p.data) return <Loading />;
  const u = p.data; const mine = id === userId;
  return (
    <FlatList data={books.data ?? []} keyExtractor={(b) => b.id} numColumns={2} columnWrapperStyle={{ gap: 12, paddingHorizontal: 16, marginBottom: 16 }}
      ListHeaderComponent={
        <View>
          <View style={{ alignItems: 'center', padding: 16 }}>
            <Avatar url={u.avatar_url} name={u.username} size={92} />
            <Text accessibilityRole="header" style={{ fontSize: 22, fontFamily: SERIF_BOLD, marginTop: 10, color: colors.ink }}>{u.display_name ?? u.username}{u.is_private ? ' 🔒' : ''}</Text>
            <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
              <Pressable onPress={() => router.push({ pathname: '/follows', params: { id, kind: 'followers' } })}><Text style={{ color: colors.sub }}><Text style={{ fontWeight: '800', color: colors.ink }}>{u.followers}</Text> takipçi</Text></Pressable>
              <Pressable onPress={() => router.push({ pathname: '/follows', params: { id, kind: 'following' } })}><Text style={{ color: colors.sub }}><Text style={{ fontWeight: '800', color: colors.ink }}>{u.following}</Text> takip</Text></Pressable>
            </View>
            {u.bio ? <Text style={{ color: colors.ink, textAlign: 'center', marginTop: 8 }}>{u.bio}</Text> : u.is_private && !mine ? <Text style={{ color: colors.sub, marginTop: 8 }}>Bu profil özel. Hakkında yazısı yalnızca takipçilere görünür.</Text> : null}
            {!mine && (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
                <FollowButton following={!!fol.data} onPress={() => guard(async () => { await api.setFollow(userId!, id, !fol.data); await Promise.all([fol.reload(), p.reload()]); })} />
                <Button kind="ghost" title="Mesaj gönder" onPress={() => router.push(`/messages/${id}`)} />
                <Button kind="ghost" title="Engelle" onPress={() => Alert.alert('Kullanıcı engellensin mi?', 'Bu kullanıcı sizi takip edemez ve yorumları size görünmez.', [{ text: 'Vazgeç', style: 'cancel' },
                  { text: 'Engelle', style: 'destructive', onPress: () => guard(async () => { await api.blockUser(userId!, id); Alert.alert('Kullanıcı engellendi'); }) }])} />
                <Button kind="ghost" title="Bildir" onPress={() => guard(async () => { await api.report(userId!, 'user', id, 'Kullanıcı bildirimi'); Alert.alert('Teşekkürler', 'Bildiriminiz alındı.'); })} />
              </View>)}
          </View>
          <BadgeGridPublic id={id} />
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginTop: 8 }}>
            <Button kind="ghost" title="🌳 Bahçe" onPress={() => router.push(`/garden/${id}`)} />
          </View>
          {!!posts.data?.length && posts.data.slice(0, 3).map((x) => <Pressable key={x.id} onPress={() => router.push(`/post/${x.id}`)} style={{ marginHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}><Text numberOfLines={2} style={{ color: colors.ink }}>{x.body}</Text></Pressable>)}
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.ink, marginHorizontal: 16, marginTop: 16, marginBottom: 10 }}>Yayımlanan kitaplar</Text>
        </View>}
      ListEmptyComponent={<EmptyArt kind="books" title="Henüz yayımlanmış kitap yok" />}
      initialNumToRender={6} windowSize={7}
      renderItem={({ item }) => <View style={{ flex: 1 }}><BookCard book={item} width={150} /></View>} />
  );
}
function BadgeGridPublic({ id }: { id: string }) {
  const all = useAsync(api.allBadges, []); const mine = useAsync(() => api.earnedBadges(id), [id]);
  const got = (all.data ?? []).filter((b) => mine.data?.includes(b.key));
  if (!got.length) return null;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 16 }}>{got.map((b) => <Text key={b.key} style={{ fontSize: 12, color: colors.brandDark, backgroundColor: colors.tint, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12 }}>{b.kind === 'writer' ? '✒️' : '📖'} {b.name}</Text>)}</View>;
}
