import React from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Cover, Empty, ErrorState, Loading } from '../../src/components/ui';
import { myBooks } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { useAsync } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';

/** Kitap bazlı araçlar için (plan, karakter, dünya…) önce kitap seçtirir. */
export const TOOLS: Record<string, { path: string; label: string }> = {
  plan: { path: '/write/plan', label: 'Hikâye planlayıcısı' },
  characters: { path: '/write/characters', label: 'Karakterlerim' },
  world: { path: '/write/world', label: 'Kurgu dünyam' },
  collab: { path: '/write/collab', label: 'Ortak yazarlar' },
  timeline: { path: '/write/timeline', label: 'Zaman çizelgesi' },
  relmap: { path: '/write/relmap', label: 'Karakter ilişki haritası' },
  board: { path: '/write/board', label: 'Bölüm panosu' },
  research: { path: '/write/research', label: 'Araştırma defteri' },
  alt: { path: '/write/alt', label: 'Alternatif içerik' },
  beta: { path: '/write/beta', label: 'Beta okuyucular' },
  chapters: { path: '/write/chapters', label: 'Bölümler' },
};
export default function Pick() {
  const { to } = useLocalSearchParams<{ to: string }>();
  const { userId } = useAuth(); const router = useRouter();
  const books = useAsync(() => myBooks(userId!), [userId]);
  const tool = TOOLS[to ?? ''];
  if (!tool) return <Empty text="Bilinmeyen araç." />;
  if (books.error) return <ErrorState message={books.error} onRetry={books.reload} />;
  if (books.loading && !books.data) return <Loading />;
  return (
    <FlatList data={books.data ?? []} keyExtractor={(b) => b.id} contentContainerStyle={{ padding: 16, gap: 10 }}
      ListHeaderComponent={<Text style={{ color: colors.sub, marginBottom: 6 }}>{tool.label} için bir kitap seç</Text>}
      ListEmptyComponent={<Empty text="Önce bir kitap oluştur." />}
      renderItem={({ item: b }) => (
        <Pressable onPress={() => router.replace({ pathname: tool.path as never, params: { id: b.id } })} accessibilityRole="button" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.card, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line }}>
          <Cover url={b.cover_url} title={b.title} w={44} /><View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: '700' }} numberOfLines={2}>{b.title}</Text></View>
        </Pressable>)} />
  );
}
