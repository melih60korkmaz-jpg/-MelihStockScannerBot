import React from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, ErrorState } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { ListSkeleton } from '../../src/components/Motion';
import * as cm from '../../src/lib/community';
import * as v2 from '../../src/lib/api2';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

/** Taslak gönderiler: yalnızca sen görürsün; yayımla, düzenle veya sil. */
export default function Drafts() {
  const router = useRouter(); const q = useAsync(() => cm.postsList('drafts', null), []);
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); q.reload(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data) return <ListSkeleton rows={3} />;
  return (
    <FlatList data={q.data} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: 16, gap: 10 }}
      ListEmptyComponent={<EmptyArt kind="books" title="Taslağın yok" text="Gönderi yazarken “Taslak olarak kaydet”i seçebilirsin." />}
      renderItem={({ item: p }) => (
        <View style={{ padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, gap: 8 }}>
          <Pressable onPress={() => router.push(`/post/${p.id}`)} accessibilityRole="link"><Text numberOfLines={4} style={{ color: colors.ink }}>{p.body}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>{dateTR(p.created_at)}{p.media.length ? ` · ${p.media.length} fotoğraf` : ''}</Text></Pressable>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Yayımla" onPress={() => act(() => cm.updatePostOptions(p.id, { status: 'published' }))} />
            <Button kind="ghost" title="Sil" onPress={() => Alert.alert('Taslak silinsin mi?', undefined, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: () => act(() => v2.deletePost(p.id)) }])} />
          </View>
        </View>)} />
  );
}
