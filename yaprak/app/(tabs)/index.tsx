import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { AuthorRow, BookRow } from '../../src/components/BookRow';
import { Avatar, Button, H, Stats } from '../../src/components/ui';
import { IconButton } from '../../src/components/kit';
import { Mark } from '../../src/components/Cards';
import { DISPLAY } from '../../src/lib/fonts';
import { Icon } from '../../src/components/Icon';
import { EmptyArt } from '../../src/components/Illustrations';
import { PressableScale } from '../../src/components/Motion';
import { chatBadge } from '../../src/lib/chat';
import { getProfile, unreadCount, listClubs, editorPicks, followedAuthorIds, getBook, latestChapters, listBooks, myProgress, newAuthors, publishDue, readingLists, recommendations, trendingBooks } from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync } from '../../src/lib/useAsync';
import * as a3 from '../../src/lib/api3';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { StoryTray } from '../../src/components/StoryTray';
import { dateTR } from '../../src/lib/format';
import type { Book } from '../../src/lib/types';

export default function Home() {
  const { userId } = useAuth();
  const router = useRouter();
  const lists = useAsync(async () => { await publishDue().catch(() => {}); return readingLists(); }, []);
  const current = { ...lists, data: lists.data ? lists.data.current.map((r) => r.book) : null };
  const dropped = { ...lists, data: lists.data ? lists.data.dropped.map((r) => r.book) : null };
  const recR = useAsync(() => recommendations(userId!), [userId]);
  const rec = { ...recR, data: recR.data ? recR.data.map((r) => r.book) : null };
  const mine = useAsync(async () => { const ids = await followedAuthorIds(userId!); if (!ids.length) return []; return (await listBooks({ sort: 'new' })).filter((b) => ids.includes(b.author_id)); }, [userId]);
  // Ekranın altındaki bölümler ilk çizimden sonra yüklenir: açılışta eşzamanlı istek sayısı ~17'den ~10'a düşer.
  const [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 700); return () => clearTimeout(t); }, []);
  const picks = useAsync(() => (late ? editorPicks() : Promise.resolve([])), [late]);
  const trend = useAsync(trendingBooks, []);
  const popular = useAsync(() => listBooks({ sort: 'popular' }), []);
  const liked = useAsync(() => (late ? listBooks({ sort: 'liked' }) : Promise.resolve([])), [late]);
  const fresh = useAsync(() => listBooks({ sort: 'new' }), []);
  const rising = useAsync(() => (late ? a3.risingAuthors() : Promise.resolve([])), [late]);
  const rpicks = useAsync(() => (late ? a3.readerPicks() : Promise.resolve([])), [late]);
  const balanced = useAsync(() => (late ? a3.balancedBooks(0, 20) : Promise.resolve([])), [late]);
  const authors = useAsync(() => (late ? newAuthors() : Promise.resolve([])), [late]);
  const chapters = useAsync(() => (late ? latestChapters() : Promise.resolve([])), [late]);
  const insets = useSafeAreaInsets();
  const me = useAsync(() => getProfile(userId!), [userId]);
  const bell = useAsync(unreadCount, []);
  const msgs = useAsync(chatBadge, []);
  const done = useAsync(() => (late ? listBooks({ sort: 'popular', status: 'completed' }) : Promise.resolve([])), [late]);
  const clubs = useAsync(() => (late ? listClubs() : Promise.resolve([])), [late]);
  const feed = useAsync(() => v2.homeFeed(), []);
  const all = [done, clubs, bell, msgs, feed, lists, recR, mine, picks, trend, popular, liked, fresh, authors, chapters, rising, rpicks, balanced];
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); await Promise.all(all.map((a) => a.reload())); setRefreshing(false); };
  const firstFocus = useRef(true);
  useFocusEffect(useCallback(() => { if (firstFocus.current) { firstFocus.current = false; return; } lists.reload(); fresh.reload(); feed.reload(); bell.reload(); msgs.reload(); }, [])); // eslint-disable-line  // ilk odakta zaten yükleniyor; yalnızca geri dönüşte yenile

  const empty = !!fresh.data && fresh.data.length === 0;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} />}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: colors.bg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}><Mark color={colors.brandDark} size={24} /></View>
          <IconButton icon="message" label="Mesajlar" badge={msgs.data ?? 0} onPress={() => router.push(('/(tabs)/community?section=messages&t=' + Date.now()) as never)} />
          <IconButton icon="bell" label="Bildirimler" badge={bell.data ?? 0} onPress={() => router.push('/notifications')} />
          <Pressable onPress={() => router.push('/(tabs)/profile')} accessibilityRole="button" accessibilityLabel="Profilim" hitSlop={6} style={{ marginLeft: 4 }}><Avatar url={me.data?.avatar_url} name={me.data?.username ?? '?'} size={36} /></Pressable>
        </View>
        <Text style={{ marginTop: 14, fontSize: 13, color: colors.sub }}>Merhaba{me.data?.display_name || me.data?.username ? `, ${me.data.display_name ?? me.data.username}` : ''}</Text>
        <Text style={{ marginTop: 2, fontSize: 24, lineHeight: 30, fontFamily: DISPLAY, color: colors.ink }}>Bugün hangi dünyaya yolculuk edeceksin?</Text>
      </View>
      <StoryTray />
      {empty && (
        <EmptyArt kind="books" title="Sayfiye’ye hoş geldin" text="Burada henüz yayımlanmış kitap yok. İlk hikâyeyi sen başlatabilirsin: kitabını oluştur, bölümlerini yayımla, okurlar seni bulsun.">
          <Button title="İlk kitabımı yazmaya başla" onPress={() => router.push('/write/book')} />
        </EmptyArt>
      )}
      <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 8 }}>
        {([['flame', 'Seri ve hedefler', '/goals'], ['tree', 'Bahçem', `/garden/${userId}`], ['feather', 'Paylaş', '/post/new']] as const).map(([ic, label, to]) => (
          <PressableScale key={label} onPress={() => router.push(to as never)} accessibilityRole="button" accessibilityLabel={label} scaleTo={0.97}
            style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: 'center', gap: 6 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.lavenderTint, alignItems: 'center', justifyContent: 'center' }}><Icon name={ic} size={20} color={colors.brand} /></View>
            <Text style={{ color: colors.ink, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>{label}</Text>
          </PressableScale>))}
      </View>
      {!!feed.data?.length && <>
        <H>Takip Akışı</H>
        <View style={{ marginHorizontal: 16, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.line }}>
          {feed.data.slice(0, 8).map((f) => (
            <Pressable key={`${f.type}${f.id}`} onPress={() => router.push(f.type === 'chapter' ? `/read/${f.chapter_id}` : `/post/${f.id}`)} style={{ padding: 12, borderBottomWidth: 1, borderColor: colors.line }}>
              <Text style={{ color: colors.sub, fontSize: 12 }}>@{f.username} · {dateTR(f.created_at)}{f.type === 'post' && f.kind ? ` · ${f.kind}` : ''}</Text>
              <Text style={{ color: colors.ink, marginTop: 2 }} numberOfLines={3}>{f.type === 'chapter' ? `“${f.book_title}” kitabına yeni bölüm: ${f.chapter_title}` : f.body}</Text>
              {f.type === 'post' && <View style={{ marginTop: 2 }}><Stats size={12} items={[{ icon: 'heart', n: f.like_count, label: 'beğeni' }, { icon: 'message', n: f.comment_count, label: 'yorum' }]} /></View>}
            </Pressable>))}
        </View></>}
      <BookRow title="Okumaya Devam Et" state={current} />
      <BookRow title="Sana Özel" state={rec} note={recR.data?.[0]?.reason ? `Okuma geçmişine göre: ${recR.data[0].reason}` : undefined} />
      {!!recR.data?.length && <Text style={{ marginHorizontal: 16, marginTop: 4, color: colors.sub, fontSize: 12 }}>Neden önerildi: {recR.data.slice(0, 3).map((r) => `“${r.book.title}” — ${r.reason}`).join(' · ')}</Text>}
      <BookRow title="Takip Ettiklerin" state={mine} />
      <BookRow title="Editörün Seçtikleri" state={picks} />
      <BookRow title="Haftanın Kitapları" state={trend} />
      <BookRow title="En Çok Okunanlar" state={popular} />
      <BookRow title="En Çok Beğenilenler" state={liked} />
      <BookRow title="Yeni Yayımlananlar" state={fresh} />
      <BookRow title="Tamamlanan Kitaplar" state={done} />
      <BookRow title="Keşfet: yeni sesler ve çok sevilenler" state={balanced} />
      <BookRow title="Okurların Önerdikleri" state={rpicks} />
      <AuthorRow title="Yükselen Yazarlar" state={rising} />
      <AuthorRow title="Yeni Yazarlar" state={authors} />
      {!!clubs.data?.length && <>
        <H>Okuma Kulüpleri</H>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
          {clubs.data.slice(0, 8).map((c) => (
            <PressableScale key={c.id} onPress={() => router.push(`/clubs/${c.id}`)} accessibilityRole="button" accessibilityLabel={`${c.name} kulübü`} style={{ width: 200, padding: 14, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line }}>
              <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: DISPLAY, fontSize: 15 }}>{c.name}</Text>
              <Text numberOfLines={2} style={{ color: colors.sub, fontSize: 12, marginTop: 4, minHeight: 32 }}>{c.description || 'Birlikte okuyoruz.'}</Text>
              <Text style={{ color: colors.brand, fontSize: 12, marginTop: 6, fontWeight: '600' }}>{c.member_count} üye</Text>
            </PressableScale>))}
        </ScrollView></>}
      <BookRow title="Yarım Bıraktığın Kitaplar" state={dropped} />
      {!!chapters.data?.length && <>
        <H>Yeni Bölümler</H>
        <View style={{ marginHorizontal: 16, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.line }}>
          {chapters.data.map((c) => (
            <Pressable key={c.id} onPress={() => router.push(`/read/${c.id}`)} style={{ padding: 12, borderBottomWidth: 1, borderColor: colors.line }}>
              <Text style={{ fontWeight: '600', color: colors.ink }} numberOfLines={1}>{c.books.title} · {c.title}</Text>
              <Text style={{ color: colors.sub, fontSize: 12 }}>{dateTR(c.published_at)}</Text>
            </Pressable>))}
        </View>
      </>}
      {!empty && !mine.data?.length && !!fresh.data?.length && (
        <PressableScale onPress={() => router.push('/(tabs)/explore')} accessibilityRole="button" accessibilityLabel="Yazarları keşfet" style={{ margin: 16, padding: 16, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>Yazarları keşfet</Text>
          <Text style={{ color: colors.sub, marginTop: 2 }}>Beğendiğin yazarları takip et, yeni bölümleri burada gör. Keşfet’e git</Text>
        </PressableScale>)}
    </ScrollView>
  );
}
