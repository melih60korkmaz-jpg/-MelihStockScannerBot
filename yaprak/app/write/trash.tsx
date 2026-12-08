import React, { useCallback } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, Empty, ErrorState, Loading } from '../../src/components/ui';
import * as a3 from '../../src/lib/api3';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

export default function Trash() {
  const router = useRouter();
  const list = useAsync(a3.trashList, []);
  useFocusEffect(useCallback(() => { list.reload(); }, [])); // eslint-disable-line
  async function restore(t: a3.TrashItem) {
    try { const bid = await a3.trashRestore(t.id); await list.reload(); Alert.alert('Geri getirildi', t.kind === 'book' ? 'Kitap taslak olarak döndü; bölümleri de taslak durumunda. Hazır olunca yeniden yayımla.' : 'Bölüm taslak olarak kitabın sonuna eklendi.', [{ text: 'Tamam' }, { text: 'Kitaba git', onPress: () => router.push({ pathname: '/write/chapters', params: { id: bid } }) }]); }
    catch (e) { Alert.alert('Geri getirilemedi', friendly(e)); }
  }
  function purge(t: a3.TrashItem) {
    Alert.alert('Kalıcı olarak silinsin mi?', 'Bu işlem geri alınamaz.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Kalıcı sil', style: 'destructive', onPress: async () => { try { await a3.trashPurge(t.id); list.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); } } }]);
  }
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (list.loading && !list.data) return <Loading />;
  return (
    <FlatList data={list.data ?? []} keyExtractor={(t) => t.id} contentContainerStyle={{ padding: 16, gap: 10 }}
      ListHeaderComponent={<Text style={{ color: colors.sub, fontSize: 13, lineHeight: 19, marginBottom: 6 }}>Sildiğin bölüm ve kitaplar burada 30 gün saklanır. Bu liste yalnızca sana görünür. Geri getirilen içerik taslak olarak döner.</Text>}
      ListEmptyComponent={<Empty text="Çöp kutusu boş." />}
      renderItem={({ item: t }) => (
        <View style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 6 }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{t.kind === 'book' ? 'Kitap · ' : 'Bölüm · '}{t.title || 'Adsız'}</Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{t.kind === 'book' ? `Kitap · ${(t.payload as { chapters?: unknown[] })?.chapters?.length ?? 0} bölümüyle` : `Bölüm · “${t.book_title}” kitabından`} · silindi {dateTR(t.deleted_at)} · {a3.trashDaysLeft(t.deleted_at)} gün kaldı</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button style={{ flex: 1 }} title="Geri getir" onPress={() => restore(t)} />
            <Button style={{ flex: 1 }} kind="ghost" title="Kalıcı sil" onPress={() => purge(t)} />
          </View>
        </View>)} />
  );
}
