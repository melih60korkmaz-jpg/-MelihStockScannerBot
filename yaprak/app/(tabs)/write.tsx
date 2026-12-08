import React, { useCallback } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, Cover, Empty, ErrorState, Loading } from '../../src/components/ui';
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
      {books.error ? <ErrorState message={books.error} onRetry={books.reload} /> : books.loading && !books.data ? <Loading /> : (
        <FlatList data={books.data ?? []} keyExtractor={(b) => b.id} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
          ListEmptyComponent={<Empty text="Henüz kitabın yok. Hikâyeni yazmaya başlamak için “Yeni kitap”a dokun." />}
          renderItem={({ item: b }) => (
            <Pressable onPress={() => router.push({ pathname: '/write/chapters', params: { id: b.id } })} style={{ flexDirection: 'row', gap: 12, backgroundColor: colors.card, padding: 12, borderRadius: 12 }}>
              <Cover url={b.cover_url} title={b.title} w={60} h={88} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: colors.ink }} numberOfLines={2}>{b.title}</Text>
                <Text style={{ color: b.visibility === 'published' ? colors.brand : colors.accent, fontSize: 12, marginTop: 2 }}>
                  {b.visibility === 'published' ? 'Yayında' : b.visibility === 'removed' ? 'Kaldırıldı' : 'Taslak'} · {b.chapter_count} yayımlı bölüm
                </Text>
                <Text style={{ color: colors.sub, fontSize: 12, marginTop: 2 }}>Son düzenleme: {dateTR(b.created_at)}</Text>
                <Text style={{ color: colors.sub, fontSize: 12 }}>👁 {b.read_count}  ♥ {b.like_count}</Text>
              </View>
            </Pressable>
          )} />
      )}
    </View>
  );
}
