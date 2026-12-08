import React from 'react';
import { FlatList, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Cover, ErrorState } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { FadeIn, ListSkeleton, PressableScale } from '../../src/components/Motion';
import * as v2 from '../../src/lib/api2';
import * as api from '../../src/lib/api';
import { useAsync } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';

export default function Audiobooks() {
  const router = useRouter();
  const l = useAsync(v2.audiobooks, []);
  if (l.error) return <ErrorState message={l.error} onRetry={l.reload} />;
  if (l.loading && !l.data) return <ListSkeleton />;
  return (
    <FlatList data={l.data ?? []} keyExtractor={(b) => b.book_id} contentContainerStyle={{ padding: 16, gap: 10 }}
      ListEmptyComponent={<EmptyArt kind="books" title="Henüz sesli kitap yok" text="Yazarlar bölümlerini kendi sesleriyle kaydedince burada listelenir." />}
      renderItem={({ item: b }) => (
        <FadeIn><PressableScale accessibilityRole="button" accessibilityLabel={`${b.title} sesli kitap`} onPress={async () => {
          try { const au = await v2.bookAudio(b.book_id); const chs = await api.listChapters(b.book_id); const first = chs.find((c) => au.some((x) => x.chapter_id === c.id)); if (first) router.push(`/audio/${first.id}`); else router.push(`/book/${b.book_id}`); } catch { router.push(`/book/${b.book_id}`); }
        }} style={{ flexDirection: 'row', gap: 12, backgroundColor: colors.card, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.line }}>
          <Cover url={b.cover_url} title={b.title} w={58} />
          <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: '700' }} numberOfLines={2}>{b.title}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>@{b.author}</Text>
            <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>🎧 {b.chapters} bölüm · {Math.round(b.seconds / 60)} dk</Text></View>
        </PressableScale></FadeIn>)} />
  );
}
