import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { BookRow } from '../../src/components/BookRow';
import { H, Empty } from '../../src/components/ui';
import { followedAuthorIds, latestChapters, listBooks, myProgress, getBook } from '../../src/lib/api';
import { useAsync } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';
import type { Book } from '../../src/lib/types';

/** Kurallı, açıklanabilir öneri: okuduğun/beğendiğin/kitaplığındaki kitapların kategorisi, okuduklarını hariç tutar. */
async function forYou(userId: string): Promise<Book[]> {
  const prog = await myProgress();
  const seen = prog.map((p) => p.book_id);
  if (!seen.length) return [];
  const read = await Promise.all(seen.slice(0, 10).map((id) => getBook(id).catch(() => null)));
  const cats = read.filter((b): b is Book => !!b && b.category_id !== null).map((b) => b.category_id as number);
  if (!cats.length) return [];
  const top = Object.entries(cats.reduce<Record<number, number>>((m, c) => ((m[c] = (m[c] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1])[0][0];
  const list = await listBooks({ categoryId: Number(top), sort: 'popular' });
  return list.filter((b) => !seen.includes(b.id) && b.author_id !== userId);
}

export default function Home() {
  const { userId } = useAuth();
  const router = useRouter();
  const trend = useAsync(() => listBooks({ sort: 'liked' }), []);
  const popular = useAsync(() => listBooks({ sort: 'popular' }), []);
  const fresh = useAsync(() => listBooks({ sort: 'new' }), []);
  const done = useAsync(() => listBooks({ status: 'completed', sort: 'popular' }), []);
  const going = useAsync(() => listBooks({ status: 'ongoing', sort: 'new' }), []);
  const chapters = useAsync(latestChapters, []);
  const mine = useAsync(async () => { const ids = await followedAuthorIds(userId!); if (!ids.length) return []; const all = await listBooks({ sort: 'new' }); return all.filter((b) => ids.includes(b.author_id)); }, [userId]);
  const rec = useAsync(() => forYou(userId!), [userId]);
  const all = [trend, popular, fresh, done, going, chapters, mine, rec];
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => { setRefreshing(true); await Promise.all(all.map((a) => a.reload())); setRefreshing(false); }, all.map((a) => a.reload)); // eslint-disable-line
  useFocusEffect(useCallback(() => { fresh.reload(); }, [])); // eslint-disable-line

  const nothing = [trend, fresh].every((a) => a.data && !a.data.length);
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      {nothing && <Empty text="Henüz yayımlanmış kitap yok. İlk kitabı sen yaz: “Yaz” sekmesine git." />}
      <BookRow title="Sana Özel" state={rec} empty="Birkaç kitap okuyunca kategori tercihlerine göre öneriler burada görünür." />
      <BookRow title="Takip Ettiklerin" state={mine} empty="Takip ettiğin yazarların kitapları burada görünür." />
      <BookRow title="Trend Kitaplar" state={trend} empty="Henüz kitap yok." />
      <BookRow title="En Çok Okunanlar" state={popular} empty="Henüz kitap yok." />
      <BookRow title="Yeni Yayımlananlar" state={fresh} empty="Henüz kitap yok." />
      <H>Yeni Bölümler</H>
      {chapters.data?.length ? (
        <View style={{ marginHorizontal: 16, backgroundColor: colors.card, borderRadius: 12 }}>
          {chapters.data.map((c) => (
            <Pressable key={c.id} onPress={() => router.push(`/read/${c.id}`)} style={{ padding: 12, borderBottomWidth: 1, borderColor: colors.line }}>
              <Text style={{ fontWeight: '600', color: colors.ink }} numberOfLines={1}>{c.books.title} · {c.title}</Text>
              <Text style={{ color: colors.sub, fontSize: 12 }}>{dateTR(c.published_at)}</Text>
            </Pressable>
          ))}
        </View>
      ) : <Empty text="Henüz yayımlanmış bölüm yok." />}
      <BookRow title="Tamamlanan Kitaplar" state={done} empty="Henüz tamamlanmış kitap yok." />
      <BookRow title="Devam Eden Hikâyeler" state={going} empty="Henüz devam eden hikâye yok." />
    </ScrollView>
  );
}
