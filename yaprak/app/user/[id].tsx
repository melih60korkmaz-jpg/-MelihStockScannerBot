import { FriendButton } from '../../src/components/FriendButton';
import React, { useState } from 'react';
import { Alert, FlatList, Pressable, Share, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Avatar, BookCard, Button, ErrorState, Loading, Stats } from '../../src/components/ui';
import * as a3 from '../../src/lib/api3';
import { EmptyArt } from '../../src/components/Illustrations';
import { FadeIn, FollowButton } from '../../src/components/Motion';
import { SERIF, DISPLAY } from '../../src/lib/fonts';
import { postsList, profilePostCount } from '../../src/lib/community';
import { PostGrid } from '../../src/components/PostGrid';
import * as soc from '../../src/lib/social';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { HighlightsRow } from '../../src/components/StoryTray';
import { BadgeGrid } from '../(tabs)/profile';
import * as v2 from '../../src/lib/api2';

export default function UserPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const router = useRouter();
  const p = useAsync(() => api.getProfile(id), [id]);
  const fol = useAsync(() => soc.followState(id), [id, userId]);
  const [tab, setTab] = useState<'books' | 'posts' | 'tagged'>('books');
  const gal = useAsync(async () => (tab === 'books' ? [] : postsList(tab === 'posts' ? 'author' : 'tagged', id)), [tab, id]);
  const postCount = useAsync(() => profilePostCount(id), [id]);
  const muted = useAsync(async () => (await soc.myMuted()).some((m) => m.user_id === id), [id]);
  const books = useAsync(async () => {
    const own = await api.listBooks({ authorId: id, sort: 'new' });
    const co = (await v2.coAuthoredBookIds(id)).filter((b) => !own.some((o) => o.id === b));
    return co.length ? [...own, ...(await api.listBooks({ ids: co }))] : own;
  }, [id]);
  const posts = useAsync(() => v2.userPosts(id), [id]);
  const series = useAsync(() => a3.authorSeries(id), [id]);
  const rc = useAsync(() => a3.authorReaderComments(id), [id]);
  const fq = useAsync(() => a3.featuredQuotes(id), [id]);
  const [flt, setFlt] = useState<'all' | 'ongoing' | 'completed'>('all');
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (p.error) return <ErrorState message={p.error} onRetry={p.reload} />;
  if (!p.data) return <Loading />;
  const u = p.data; const mine = id === userId; const accent = a3.ACCENTS[u.accent ?? 'green']?.color ?? colors.brand;
  const all = books.data ?? []; const nDone = all.filter((b) => b.status === 'completed').length;
  return (
    <FlatList data={tab === 'books' ? (books.data ?? []).filter((b) => flt === 'all' || b.status === flt) : []} keyExtractor={(b) => b.id} numColumns={2} columnWrapperStyle={{ gap: 12, paddingHorizontal: 16, marginBottom: 16 }}
      ListHeaderComponent={
        <View>
          {u.cover_url ? <Image source={{ uri: u.cover_url }} style={{ width: '100%', height: 140 }} contentFit="cover" accessibilityLabel="Profil kapak görseli" /> : <View style={{ height: 70, backgroundColor: accent + '33' }} />}
          <View style={{ alignItems: 'center', padding: 16, marginTop: -46 }}>
            <Avatar url={u.avatar_url} name={u.username} size={92} />
            <Text accessibilityRole="header" style={{ fontSize: 22, fontFamily: DISPLAY, marginTop: 10, color: colors.ink }}>{u.display_name ?? u.username}{u.is_private ? ' (gizli hesap)' : ''}</Text>
            <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
              <Pressable onPress={() => router.push({ pathname: '/follows', params: { id, kind: 'followers' } })}><Text style={{ color: colors.sub }}><Text style={{ fontWeight: '800', color: colors.ink }}>{u.followers}</Text> takipçi</Text></Pressable>
              <Pressable onPress={() => router.push({ pathname: '/follows', params: { id, kind: 'following' } })}><Text style={{ color: colors.sub }}><Text style={{ fontWeight: '800', color: colors.ink }}>{u.following}</Text> takip</Text></Pressable>
            </View>
            <View style={{ marginTop: 6 }}><Stats items={[{ icon: 'eye', n: u.total_reads ?? 0, label: 'toplam okunma' }, { icon: 'list', n: all.length, label: 'kitap' }]} /></View>
            {u.bio ? <Text style={{ color: colors.ink, textAlign: 'center', marginTop: 8 }}>{u.bio}</Text> : u.is_private && !mine ? <Text style={{ color: colors.sub, marginTop: 8 }}>Bu profil özel. Hakkında yazısı yalnızca takipçilere görünür.</Text> : null}
            {!mine && (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
                {fol.data === 'requested' ? <Button kind="ghost" title="İstek gönderildi" onPress={() => guard(async () => { await soc.unfollowUser(id); await fol.reload(); })} />
                  : fol.data === 'incoming' ? <Button title="Takip isteğini yanıtla" onPress={() => router.push('/follow-requests')} />
                  : <FollowButton following={fol.data === 'following'} onPress={async () => { try { await (fol.data === 'following' ? soc.unfollowUser(id) : soc.followUser(id)); await Promise.all([fol.reload(), p.reload()]); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } }} />}
                <Button kind="ghost" title={muted.data ? 'Sessizden çıkar' : 'Sessize al'} onPress={() => guard(async () => { if (muted.data) await soc.unmuteUser(id); else { await soc.muteUser(id); Alert.alert('Sessize alındı', 'Bu kişinin paylaşımları akışında ve hikâye şeridinde görünmez. Bildirimi yapılmaz.'); } await muted.reload(); })} />
                <FriendButton id={id} />
                <Button kind="ghost" title="Mesaj gönder" onPress={() => router.push(`/messages/${id}`)} />
                <Button kind="ghost" title="Engelle" onPress={() => Alert.alert('Kullanıcı engellensin mi?', 'Bu kullanıcı sizi takip edemez ve yorumları size görünmez.', [{ text: 'Vazgeç', style: 'cancel' },
                  { text: 'Engelle', style: 'destructive', onPress: () => guard(async () => { await api.blockUser(userId!, id); Alert.alert('Kullanıcı engellendi'); }) }])} />
                <Button kind="ghost" title="Bildir" onPress={() => guard(async () => { await api.report(userId!, 'user', id, 'Kullanıcı bildirimi'); Alert.alert('Teşekkürler', 'Bildiriminiz alındı.'); })} />
              </View>)}
          </View>
          {!!(fq.data ?? []).length && <View style={{ marginHorizontal: 16, marginTop: 8, gap: 8 }}>{(fq.data ?? []).map((q, i) => <Text key={i} style={{ color: colors.ink, fontFamily: SERIF, fontStyle: 'italic', fontSize: 16, lineHeight: 24, borderLeftWidth: 3, borderLeftColor: accent, paddingLeft: 10 }}>“{q}”</Text>)}</View>}
          <HighlightsRow author={id} mine={mine} />
          <BadgeGridPublic id={id} />
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginTop: 8 }}>
            <Button kind="ghost" icon="tree" title="Bahçe" onPress={() => router.push(`/garden/${id}`)} />
            <Button kind="ghost" title="Profili paylaş" onPress={() => Share.share({ message: `${u.display_name ?? u.username} — Sayfiye’de yazar profili: sayfiye://user/${id}` }).catch(() => {})} />
          </View>
          {!!posts.data?.length && posts.data.slice(0, 3).map((x) => <Pressable key={x.id} onPress={() => router.push(`/post/${x.id}`)} style={{ marginHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}><Text numberOfLines={2} style={{ color: colors.ink }}>{x.body}</Text></Pressable>)}
          {!!series.data?.length && <View style={{ marginTop: 12 }}>
            <Text style={{ fontSize: 18, fontWeight: '700', color: colors.ink, marginHorizontal: 16, marginBottom: 6 }}>Seriler</Text>
            {series.data.map((x) => <Pressable key={x.id} onPress={() => router.push(`/series/${x.id}`)} accessibilityRole="link" style={{ marginHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}><Text style={{ color: accent, fontWeight: '700' }}>{x.title}</Text></Pressable>)}
          </View>}
          <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 16, marginTop: 16, marginBottom: 8 }}>
            {([['books', 'Kitaplar'], ['posts', `Gönderiler${postCount.data !== undefined ? ` (${postCount.data})` : ''}`], ['tagged', 'Etiketlendiği']] as const).map(([k, l]) => (
              <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, backgroundColor: tab === k ? accent : colors.card, borderWidth: 1, borderColor: tab === k ? accent : colors.line }}><Text style={{ color: tab === k ? colors.onBrand : colors.ink, fontWeight: '600' }}>{l}</Text></Pressable>))}
          </View>
          {tab === 'books' && all.length > 0 && <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 16, marginBottom: 10 }}>
            {([['all', `Tümü (${all.length})`], ['ongoing', `Devam eden (${all.length - nDone})`], ['completed', `Tamamlanan (${nDone})`]] as const).map(([k, l]) => (
              <Pressable key={k} onPress={() => setFlt(k)} accessibilityRole="button" accessibilityState={{ selected: flt === k }} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, backgroundColor: flt === k ? accent : colors.card, borderWidth: 1, borderColor: colors.line }}><Text style={{ color: flt === k ? colors.onBrand : colors.ink, fontSize: 13 }}>{l}</Text></Pressable>))}
          </View>}
        </View>}
      ListEmptyComponent={tab !== 'books' ? <PostGrid items={gal.data ?? undefined} loading={gal.loading} error={gal.error} mine={mine} tab={tab} /> : <EmptyArt kind="books" title={all.length ? 'Bu filtreye uyan kitap yok' : 'Henüz yayımlanmış kitap yok'} />}
      ListFooterComponent={<View style={{ padding: 16 }}>{!!rc.data?.length && <>
        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.ink, marginBottom: 6 }}>Okuyucu yorumları</Text>
        {rc.data.map((c) => <Pressable key={c.id} onPress={() => c.books && router.push(`/book/${c.books.id}`)} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}>
          <Text style={{ color: colors.ink }} numberOfLines={3}>{c.body}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>@{c.profiles?.username} · {c.books?.title}</Text></Pressable>)}
      </>}</View>}
      initialNumToRender={6} windowSize={7}
      renderItem={({ item }) => <View style={{ flex: 1 }}><BookCard book={item} width={150} /></View>} />
  );
}
function BadgeGridPublic({ id }: { id: string }) {
  const all = useAsync(api.allBadges, []); const mine = useAsync(() => api.earnedBadges(id), [id]);
  const got = (all.data ?? []).filter((b) => mine.data?.includes(b.key));
  if (!got.length) return null;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 16 }}>{got.map((b) => <Text key={b.key} style={{ fontSize: 12, color: colors.brandDark, backgroundColor: colors.tint, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12 }}>{b.name}</Text>)}</View>;
}
