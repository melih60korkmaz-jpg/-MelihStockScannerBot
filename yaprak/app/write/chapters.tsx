import React, { useCallback } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Empty, ErrorState, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

export default function Chapters() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const book = useAsync(() => api.getBook(id), [id]);
  const list = useAsync(() => api.listChapters(id, false), [id]);
  useFocusEffect(useCallback(() => { list.reload(); }, [])); // eslint-disable-line
  async function add() {
    try { const pos = (list.data?.at(-1)?.position ?? 0) + 1; const cid = await api.createChapter(id, pos); router.push({ pathname: '/write/chapter', params: { id: cid } }); }
    catch (e) { Alert.alert('Bölüm eklenemedi', friendly(e)); }
  }
  function remove(cid: string) {
    Alert.alert('Bölüm silinsin mi?', 'Bu işlem geri alınamaz.', [{ text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: async () => { try { await api.deleteChapter(cid); list.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); } } }]);
  }
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (list.loading && !list.data) return <Loading />;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 16, gap: 8 }}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.ink }}>{book.data?.title}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button style={{ flex: 1 }} title="+ Yeni bölüm" onPress={add} />
          <Button kind="ghost" title="Kitap ayarları" onPress={() => router.push({ pathname: '/write/book', params: { id } })} />
        </View>
      </View>
      <FlatList data={list.data ?? []} keyExtractor={(c) => c.id} contentContainerStyle={{ paddingHorizontal: 16 }}
        ListEmptyComponent={<Empty text="Henüz bölüm yok. İlk bölümü ekle." />}
        renderItem={({ item: c }) => (
          <Pressable onPress={() => router.push({ pathname: '/write/chapter', params: { id: c.id } })} onLongPress={() => remove(c.id)}
            style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.line }}>
            <Text style={{ color: colors.ink, fontWeight: '600' }}>{c.position}. {c.title}</Text>
            <Text style={{ color: c.status === 'published' ? colors.brand : colors.accent, fontSize: 12 }}>
              {c.status === 'published' ? 'Yayımlandı' : 'Taslak'} · {c.word_count} kelime · son düzenleme {dateTR(c.updated_at)}
            </Text>
          </Pressable>
        )} />
      <Text style={{ color: colors.sub, fontSize: 12, textAlign: 'center', padding: 12 }}>Silmek için bölüme uzun bas.</Text>
    </View>
  );
}
