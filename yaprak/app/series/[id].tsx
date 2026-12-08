import React from 'react';
import { FlatList, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Cover, ErrorState, Loading } from '../../src/components/ui';
import { BookListItem } from '../../src/components/kit';
import * as a3 from '../../src/lib/api3';
import { useAsync } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';

// Herkese açık seri sayfası: kitaplar yayın sırasıyla (yalnızca yayımlı kitaplar okura görünür).
export default function SeriesPage() {
  const { id } = useLocalSearchParams<{ id: string }>(); const router = useRouter();
  const s = useAsync(() => a3.getSeries(id), [id]);
  const b = useAsync(() => a3.seriesBooks(id), [id]);
  if ((s.loading && !s.data) || (b.loading && !b.data)) return <Loading />;
  if (s.error || b.error) return <ErrorState message={(s.error ?? b.error)!} onRetry={() => { s.reload(); b.reload(); }} />;
  if (!s.data) return <ErrorState message="Seri bulunamadı." />;
  const books = b.data ?? [];
  return (
    <FlatList data={books} keyExtractor={(x) => x.id} contentContainerStyle={{ padding: 16, gap: 10 }}
      ListHeaderComponent={<View style={{ alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <Cover url={s.data.cover_url ?? books[0]?.cover_url ?? null} title={s.data.title} w={110} h={160} />
        <Text accessibilityRole="header" style={{ fontSize: 22, fontWeight: '800', color: colors.ink, textAlign: 'center' }}>{s.data.title}</Text>
        {!!books[0]?.profiles && <Text style={{ color: colors.sub }}>@{books[0].profiles.username} · {books.length} kitap</Text>}
        {!!s.data.description && <Text style={{ color: colors.ink, lineHeight: 21 }}>{s.data.description}</Text>}
      </View>}
      ListEmptyComponent={<Text style={{ color: colors.sub, textAlign: 'center' }}>Bu seride henüz yayımlanmış kitap yok.</Text>}
      renderItem={({ item, index }) => <View><Text style={{ color: colors.brand, fontWeight: '800', marginBottom: 4 }}>Kitap {item.series_order ?? index + 1}</Text>
        <BookListItem book={item} onPress={() => router.push(`/book/${item.id}`)} /></View>} />
  );
}
