import { FadeIn } from '../../src/components/Motion';
import { animateLayout } from '../../src/lib/motion';
import { Icon } from '../../src/components/Icon';
import React, { useCallback } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Empty, ErrorState, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import * as v2 from '../../src/lib/api2';
import * as v3 from '../../src/lib/api3';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

export default function Chapters() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter(); const { userId } = useAuth();
  const book = useAsync(() => api.getBook(id), [id]);
  const list = useAsync(() => api.listChapters(id, false), [id]);
  const collab = useAsync(() => v2.myCollabs(userId!), [userId]);
  const scope = collab.data?.find((c) => c.book_id === id && c.status === 'accepted')?.scope;
  useFocusEffect(useCallback(() => { list.reload(); }, [])); // eslint-disable-line
  async function add() {
    try { const pos = (list.data?.at(-1)?.position ?? 0) + 1; const cid = await api.createChapter(id, pos); router.push({ pathname: '/write/chapter', params: { id: cid } }); }
    catch (e) { Alert.alert('Bölüm eklenemedi', friendly(e)); }
  }
  async function move(cid: string, dir: -1 | 1) { try { await api.moveChapter(cid, dir); animateLayout(); await list.reload(); } catch (e) { Alert.alert('Taşınamadı', friendly(e)); } }
  function remove(cid: string) {
    Alert.alert('Bölüm silinsin mi?', 'Çöp kutusuna taşınır; 30 gün içinde geri getirebilirsin.', [{ text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: async () => { try { await api.deleteChapter(cid); list.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); } } }]);
  }
  async function toggleComplete() {
    const b = book.data!; try { await api.updateRow('books', b.id, { status: b.status === 'completed' ? 'ongoing' : 'completed' }); await book.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); }
  }
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (list.loading && !list.data) return <Loading />;
  const items = list.data ?? [];
  const owner = book.data?.author_id === userId;
  const canAdd = owner || scope === 'all';
  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 16, gap: 8 }}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.ink }}>{book.data?.title}</Text>
        {!owner && !!book.data && <Text style={{ color: colors.sub, fontSize: 12 }}>Ortak yazar olarak çalışıyorsun: yalnızca sana atanan bölümleri düzenleyebilirsin{scope === 'all' ? ' (tüm bölümler ve yeni taslak bölümler)' : ''}. Yayımlamayı kitabın sahibi yapar.</Text>}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {canAdd && <Button style={{ flex: 1 }} title="+ Yeni bölüm" onPress={add} />}
          {owner && <Button kind="ghost" title="Kitap ayarları" onPress={() => router.push({ pathname: '/write/book', params: { id } })} />}
        </View>
        {owner && <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button kind="ghost" icon="users" title="Ortak yazarlar" onPress={() => router.push({ pathname: '/write/collab', params: { id } })} />
          <Button kind="ghost" icon="plan" title="Hikâye planı" onPress={() => router.push({ pathname: '/write/plan', params: { id } })} />
          <Button kind="ghost" icon="map" title="Dünya ve mekânlar" onPress={() => router.push({ pathname: '/write/world', params: { id } })} />
          <Button kind="ghost" icon="series" title="Serilerim" onPress={() => router.push('/write/series')} />
          <Button kind="ghost" icon="mask" title="Karakterler" onPress={() => router.push({ pathname: '/write/characters', params: { id } })} />
          <Button kind="ghost" title="Bölüm performansı" onPress={() => router.push({ pathname: '/write/performance', params: { id } })} />
          <Button kind="ghost" icon="sparkle" title="Seçimli hikâye" onPress={() => router.push({ pathname: '/write/story', params: { id } })} />
          <Button kind="ghost" icon="export" title="Dışa aktar (EPUB/PDF/DOCX)" onPress={() => router.push({ pathname: '/write/export', params: { id } })} />
          <Button kind="ghost" icon="folder" title="Bölüm panosu" onPress={() => router.push({ pathname: '/write/board', params: { id } })} />
          <Button kind="ghost" icon="network" title="İlişki haritası" onPress={() => router.push({ pathname: '/write/relmap', params: { id } })} />
          <Button kind="ghost" icon="calendar" title="Zaman çizelgesi" onPress={() => router.push({ pathname: '/write/timeline', params: { id } })} />
          <Button kind="ghost" icon="search" title="Araştırma defteri" onPress={() => router.push({ pathname: '/write/research', params: { id } })} />
          <Button kind="ghost" icon="sparkle" title="Alternatif içerik" onPress={() => router.push({ pathname: '/write/alt', params: { id } })} />
          <Button kind="ghost" icon="glasses" title="Beta okuyucular" onPress={() => router.push({ pathname: '/write/beta', params: { id } })} />
          <Button kind="ghost" icon="trash" title="Çöp kutusu" onPress={() => router.push('/write/trash')} />
          <Button kind="ghost" icon="palette" title="Kapak stüdyosu" onPress={() => router.push({ pathname: '/cover-studio', params: { bookId: id } })} />
        </View>}
        {owner && book.data && <Button kind="ghost" title={book.data.status === 'completed' ? 'Tamamlandı (devam ediyor yap)' : 'Kitabı tamamlandı işaretle'} onPress={toggleComplete} />}
      </View>
      <FlatList data={items} keyExtractor={(c) => c.id} contentContainerStyle={{ paddingHorizontal: 16 }}
        ListEmptyComponent={<Empty text="Henüz bölüm yok. İlk bölümü ekle." />}
        renderItem={({ item: c, index }) => (
          <FadeIn duration={260}><View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line }}>
            <Pressable style={{ flex: 1, paddingVertical: 12 }} onPress={() => router.push({ pathname: '/write/chapter', params: { id: c.id } })} onLongPress={() => owner && remove(c.id)}>
              <Text style={{ color: colors.ink, fontWeight: '600' }}>{c.position}. {c.title}</Text>
              <Text style={{ color: c.status === 'published' ? colors.sageText : colors.blushText, fontSize: 12 }}>
                {c.status === 'published' ? 'Yayımlandı' : c.status === 'scheduled' ? 'Zamanlandı' : 'Taslak'} · {c.word_count} kelime · {dateTR(c.updated_at)}
              </Text>
              {!!c.summary && <Text style={{ color: colors.sub, fontSize: 12 }} numberOfLines={2}>{c.summary}</Text>}
            </Pressable>
            {owner && <Pressable disabled={index === 0} onPress={() => move(c.id, -1)} hitSlop={8} style={{ padding: 10, opacity: index === 0 ? 0.3 : 1 }}><Icon name="up" size={20} color={colors.ink} /></Pressable>}
            {owner && <Pressable disabled={index === items.length - 1} onPress={() => move(c.id, 1)} hitSlop={8} style={{ padding: 10, opacity: index === items.length - 1 ? 0.3 : 1 }}><Icon name="down" size={20} color={colors.ink} /></Pressable>}
          </View></FadeIn>
        )} />
      <Text style={{ color: colors.sub, fontSize: 12, textAlign: 'center', padding: 12 }}>Silmek için bölüme uzun bas. Sırayı yukarı/aşağı oklarıyla değiştir.</Text>
    </View>
  );
}
