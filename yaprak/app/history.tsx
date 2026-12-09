import React from 'react';
import { FlatList, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Cover, ErrorState } from '../src/components/ui';
import { EmptyArt } from '../src/components/Illustrations';
import { FadeIn, ListSkeleton, PressableScale } from '../src/components/Motion';
import * as api from '../src/lib/api';
import { useAsync } from '../src/lib/useAsync';
import { colors } from '../src/lib/theme';
import { dateTR } from '../src/lib/format';
import { DISPLAY } from '../src/lib/fonts';

/** Okuma geçmişi: ilerleme kaydı olan tüm kitaplar, en son okunan üstte. Veri hesaptaki reading_progress tablosundan gelir. */
export default function History() {
  const router = useRouter();
  const h = useAsync(async () => {
    const prog = (await api.myProgress()).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    if (!prog.length) return [];
    const books = await api.listBooks({ ids: prog.map((p) => p.book_id) });
    return prog.map((p) => ({ p, book: books.find((b) => b.id === p.book_id) })).filter((x): x is { p: api.Progress; book: NonNullable<typeof x.book> } => !!x.book);
  }, []);
  if (h.error) return <ErrorState message={h.error} onRetry={h.reload} />;
  if (h.loading && !h.data) return <ListSkeleton rows={4} />;
  return (
    <FlatList data={h.data ?? []} keyExtractor={(x) => x.book.id} contentContainerStyle={{ padding: 16, gap: 10 }}
      ListEmptyComponent={<EmptyArt kind="shelf" title="Henüz okuma geçmişin yok" text="Bir kitabı okumaya başladığında burada görünür." />}
      renderItem={({ item: { p, book } }) => (
        <FadeIn><PressableScale onPress={() => router.push(p.chapter_id ? `/read/${p.chapter_id}` : `/book/${book.id}`)} accessibilityRole="button" accessibilityLabel={`${book.title}, ${p.completed ? 'tamamlandı' : `yüzde ${Math.round(p.percent * 100)}`}, devam et`}
          style={{ flexDirection: 'row', gap: 12, backgroundColor: colors.card, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.line }}>
          <Cover url={book.cover_url} title={book.title} w={58} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: DISPLAY, fontSize: 15, lineHeight: 20, color: colors.ink }} numberOfLines={2}>{book.title}</Text>
            <Text style={{ color: colors.sub, fontSize: 12 }}>@{book.profiles?.username}</Text>
            <View style={{ height: 6, backgroundColor: colors.line, borderRadius: 3, marginTop: 8 }}>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: p.completed ? colors.sage : colors.brand, width: `${Math.round(p.percent * 100)}%` }} />
            </View>
            <Text style={{ color: p.completed ? colors.sageText : colors.sub, fontSize: 11, marginTop: 4 }}>{p.completed ? 'Tamamlandı' : `%${Math.round(p.percent * 100)} · ${dateTR(p.updated_at)} · devam et`}</Text>
          </View>
        </PressableScale></FadeIn>)} />
  );
}
