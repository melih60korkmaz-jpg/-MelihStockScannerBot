import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AuthorRow, BookRow } from '../../src/components/BookRow';
import { Button, H } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { PressableScale } from '../../src/components/Motion';
import { editorPicks, followedAuthorIds, getBook, latestChapters, listBooks, myProgress, newAuthors, publishDue, readingLists, recommendations, trendingBooks } from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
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
  const picks = useAsync(editorPicks, []);
  const trend = useAsync(trendingBooks, []);
  const popular = useAsync(() => listBooks({ sort: 'popular' }), []);
  const liked = useAsync(() => listBooks({ sort: 'liked' }), []);
  const fresh = useAsync(() => listBooks({ sort: 'new' }), []);
  const authors = useAsync(newAuthors, []);
  const chapters = useAsync(latestChapters, []);
  const feed = useAsync(() => v2.homeFeed(), []);
  const all = [feed, lists, recR, mine, picks, trend, popular, liked, fresh, authors, chapters];
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); await Promise.all(all.map((a) => a.reload())); setRefreshing(false); };
  useFocusEffect(useCallback(() => { lists.reload(); fresh.reload(); feed.reload(); }, [])); // eslint-disable-line

  const empty = !!fresh.data && fresh.data.length === 0;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      {empty && (
        <EmptyArt kind="books" title="Yaprak’a hoş geldin" text="Burada henüz yayımlanmış kitap yok. İlk hikâyeyi sen başlatabilirsin: kitabını oluştur, bölümlerini yayımla, okurlar seni bulsun.">
          <Button title="İlk kitabımı yazmaya başla" onPress={() => router.push('/write/book')} />
        </EmptyArt>
      )}
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 8 }}>
        <Pressable onPress={() => router.push('/goals')} style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: 'center' }}><Text style={{ color: colors.ink }}>🔥 Seri & hedefler</Text></Pressable>
        <Pressable onPress={() => router.push(`/garden/${userId}`)} style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: 'center' }}><Text style={{ color: colors.ink }}>🌳 Bahçem</Text></Pressable>
        <Pressable onPress={() => router.push('/post/new')} style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: 'center' }}><Text style={{ color: colors.ink }}>✍ Paylaş</Text></Pressable>
      </View>
      {!!feed.data?.length && <>
        <H>Takip Akışı</H>
        <View style={{ marginHorizontal: 16, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.line }}>
          {feed.data.slice(0, 8).map((f) => (
            <Pressable key={`${f.type}${f.id}`} onPress={() => router.push(f.type === 'chapter' ? `/read/${f.chapter_id}` : `/post/${f.id}`)} style={{ padding: 12, borderBottomWidth: 1, borderColor: colors.line }}>
              <Text style={{ color: colors.sub, fontSize: 12 }}>@{f.username} · {dateTR(f.created_at)}{f.type === 'post' && f.kind ? ` · ${f.kind}` : ''}</Text>
              <Text style={{ color: colors.ink, marginTop: 2 }} numberOfLines={3}>{f.type === 'chapter' ? `📖 “${f.book_title}” kitabına yeni bölüm: ${f.chapter_title}` : f.body}</Text>
              {f.type === 'post' && <Text style={{ color: colors.sub, fontSize: 12, marginTop: 2 }}>♥ {f.like_count}  💬 {f.comment_count}</Text>}
            </Pressable>))}
        </View></>}
      <BookRow title="Okumaya Devam Et" state={current} />
      <BookRow title="Sana Özel" state={rec} />
      {!!recR.data?.length && <Text style={{ marginHorizontal: 16, marginTop: 4, color: colors.sub, fontSize: 12 }}>Neden önerildi: {recR.data.slice(0, 3).map((r) => `“${r.book.title}” — ${r.reason}`).join(' · ')}</Text>}
      <BookRow title="Takip Ettiklerin" state={mine} />
      <BookRow title="Editörün Seçtikleri" state={picks} />
      <BookRow title="Trend Kitaplar" state={trend} />
      <BookRow title="En Çok Okunanlar" state={popular} />
      <BookRow title="En Çok Beğenilenler" state={liked} />
      <BookRow title="Yeni Yayımlananlar" state={fresh} />
      <AuthorRow title="Yeni Yazarlar" state={authors} />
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
          <Text style={{ color: colors.sub, marginTop: 2 }}>Beğendiğin yazarları takip et, yeni bölümleri burada gör. Keşfet’e git →</Text>
        </PressableScale>)}
    </ScrollView>
  );
}
