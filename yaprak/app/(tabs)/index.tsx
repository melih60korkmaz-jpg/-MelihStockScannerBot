import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AuthorRow, BookRow } from '../../src/components/BookRow';
import { Button, H } from '../../src/components/ui';
import { editorPicks, followedAuthorIds, getBook, latestChapters, listBooks, myProgress, newAuthors, publishDue, readingLists, trendingBooks } from '../../src/lib/api';
import { useAsync } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';
import type { Book } from '../../src/lib/types';

/** Kurallı, açıklanabilir öneri: okuduğun kitapların en sık kategorisi; okuduklarını ve kendi kitaplarını hariç tutar. */
async function forYou(userId: string): Promise<Book[]> {
  const seen = (await myProgress()).map((p) => p.book_id);
  if (!seen.length) return [];
  const read = await Promise.all(seen.slice(0, 10).map((id) => getBook(id).catch(() => null)));
  const cats = read.filter((b): b is Book => !!b && b.category_id !== null).map((b) => b.category_id as number);
  if (!cats.length) return [];
  const top = Object.entries(cats.reduce<Record<number, number>>((m, c) => ((m[c] = (m[c] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1])[0][0];
  return (await listBooks({ categoryId: Number(top), sort: 'popular' })).filter((b) => !seen.includes(b.id) && b.author_id !== userId);
}

export default function Home() {
  const { userId } = useAuth();
  const router = useRouter();
  const lists = useAsync(async () => { await publishDue().catch(() => {}); return readingLists(); }, []);
  const current = { ...lists, data: lists.data ? lists.data.current.map((r) => r.book) : null };
  const dropped = { ...lists, data: lists.data ? lists.data.dropped.map((r) => r.book) : null };
  const rec = useAsync(() => forYou(userId!), [userId]);
  const mine = useAsync(async () => { const ids = await followedAuthorIds(userId!); if (!ids.length) return []; return (await listBooks({ sort: 'new' })).filter((b) => ids.includes(b.author_id)); }, [userId]);
  const picks = useAsync(editorPicks, []);
  const trend = useAsync(trendingBooks, []);
  const popular = useAsync(() => listBooks({ sort: 'popular' }), []);
  const liked = useAsync(() => listBooks({ sort: 'liked' }), []);
  const fresh = useAsync(() => listBooks({ sort: 'new' }), []);
  const authors = useAsync(newAuthors, []);
  const chapters = useAsync(latestChapters, []);
  const all = [lists, rec, mine, picks, trend, popular, liked, fresh, authors, chapters];
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); await Promise.all(all.map((a) => a.reload())); setRefreshing(false); };
  useFocusEffect(useCallback(() => { lists.reload(); fresh.reload(); }, [])); // eslint-disable-line

  const empty = !!fresh.data && fresh.data.length === 0;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      {empty && (
        <View style={{ margin: 16, padding: 20, backgroundColor: colors.tint, borderRadius: 16 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.brandDark }}>Yaprak’a hoş geldin 🍃</Text>
          <Text style={{ color: colors.ink, marginTop: 6, lineHeight: 20 }}>Burada henüz yayımlanmış kitap yok. İlk hikâyeyi sen başlatabilirsin: kitabını oluştur, bölümlerini yayımla, okurlar seni bulsun.</Text>
          <View style={{ height: 12 }} />
          <Button title="İlk kitabımı yazmaya başla" onPress={() => router.push('/write/book')} />
        </View>
      )}
      <BookRow title="Okumaya Devam Et" state={current} />
      <BookRow title="Sana Özel" state={rec} />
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
        <Pressable onPress={() => router.push('/(tabs)/explore')} style={{ margin: 16, padding: 16, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.line }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>Yazarları keşfet</Text>
          <Text style={{ color: colors.sub, marginTop: 2 }}>Beğendiğin yazarları takip et, yeni bölümleri burada gör. Keşfet’e git →</Text>
        </Pressable>)}
    </ScrollView>
  );
}
