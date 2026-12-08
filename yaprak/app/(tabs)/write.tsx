import React, { useCallback } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, Cover, ErrorState } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { FadeIn, ListSkeleton, PressableScale } from '../../src/components/Motion';
import { myBooks } from '../../src/lib/api';
import { useAsync } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

export default function Write() {
  const { userId } = useAuth();
  const router = useRouter();
  const books = useAsync(() => myBooks(userId!), [userId]);
  useFocusEffect(useCallback(() => { books.reload(); }, [])); // eslint-disable-line
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: 8, padding: 16 }}>
        <Button style={{ flex: 1 }} title="+ Yeni kitap" onPress={() => router.push('/write/book')} />
        <Button kind="ghost" title="Yazar paneli" onPress={() => router.push('/dashboard')} />
      </View>
      {books.error ? <ErrorState message={books.error} onRetry={books.reload} /> : books.loading && !books.data ? <ListSkeleton rows={3} /> : (
        <FlatList data={books.data ?? []} keyExtractor={(b) => b.id} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
          ListEmptyComponent={<EmptyArt kind="write" title="İlk hikâyen burada başlasın" text="Kitabını oluştur, bölümlerini yaz, hazır olunca yayımla. Okurlar seni bulacak." />}
          renderItem={({ item: b }) => (
            <FadeIn><PressableScale onPress={() => router.push({ pathname: '/write/chapters', params: { id: b.id } })} accessibilityRole="button" accessibilityLabel={`${b.title} kitabını düzenle`} style={{ flexDirection: 'row', gap: 12, backgroundColor: colors.card, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line }}>
              <Cover url={b.cover_url} title={b.title} w={64} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: colors.ink }} numberOfLines={2}>{b.title}</Text>
                <Text style={{ color: b.visibility === 'published' ? colors.brand : colors.accent, fontSize: 12, marginTop: 2 }}>
                  {b.visibility === 'published' ? 'Yayında' : b.visibility === 'removed' ? 'Kaldırıldı' : 'Taslak'} · {b.chapter_count} yayımlı bölüm
                </Text>
                <Text style={{ color: colors.sub, fontSize: 12, marginTop: 2 }}>Son düzenleme: {dateTR(b.created_at)}</Text>
                <Text style={{ color: colors.sub, fontSize: 12 }}>👁 {b.read_count}  ♥ {b.like_count}</Text>
              </View>
            </PressableScale></FadeIn>
          )} />
      )}
    </View>
  );
}
