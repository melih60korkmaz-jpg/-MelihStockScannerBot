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
  const [tools, setTools] = React.useState(false);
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
      <FlatList data={items} keyExtractor={(c) => c.id} ListHeaderComponent={
      <View style={{ paddingVertical: 16, gap: 8 }}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.ink }}>{book.data?.title}</Text>
        {!owner && !!book.data && <Text style={{ color: colors.sub, fontSize: 12 }}>Ortak yazar olarak çalışıyorsun: yalnızca sana atanan bölümleri düzenleyebilirsin{scope === 'all' ? ' (tüm bölümler ve yeni taslak bölümler)' : ''}. Yayımlamayı kitabın sahibi yapar.</Text>}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {canAdd && <Button style={{ flex: 1 }} title="+ Yeni bölüm" onPress={add} />}
          {owner && <Button kind="ghost" title="Kitap ayarları" onPress={() => router.push({ pathname: '/write/book', params: { id } })} />}
          <Button kind="ghost" title="Oku" onPress={() => router.push({ pathname: '/book/[id]', params: { id } })} />
        </View>
        {owner && <>
          <Pressable onPress={() => { animateLayout(); setTools(!tools); }} accessibilityRole="button" accessibilityState={{ expanded: tools }} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>Kitap araçları</Text><Text style={{ color: colors.brand }}>{tools ? 'Gizle' : 'Göster'}</Text>
          </Pressable>
          {tools && ([['Yazım', [{ i: 'plan', t: 'Hikâye planı', go: () => router.push({ pathname: '/write/plan', params: { id } }) },
    { i: 'mask', t: 'Karakterler', go: () => router.push({ pathname: '/write/characters', params: { id } }) },
    { i: 'map', t: 'Dünya ve mekânlar', go: () => router.push({ pathname: '/write/world', params: { id } }) },
    { i: 'network', t: 'İlişki haritası', go: () => router.push({ pathname: '/write/relmap', params: { id } }) },
    { i: 'calendar', t: 'Zaman çizelgesi', go: () => router.push({ pathname: '/write/timeline', params: { id } }) },
    { i: 'folder', t: 'Bölüm panosu', go: () => router.push({ pathname: '/write/board', params: { id } }) },
    { i: 'search', t: 'Araştırma defteri', go: () => router.push({ pathname: '/write/research', params: { id } }) },
    { i: 'sparkle', t: 'Alternatif içerik', go: () => router.push({ pathname: '/write/alt', params: { id } }) },
    { i: 'sparkle', t: 'Seçimli hikâye', go: () => router.push({ pathname: '/write/story', params: { id } }) }]],
  ['Yayın ve okurlar', [{ i: 'users', t: 'Ortak yazarlar', go: () => router.push({ pathname: '/write/collab', params: { id } }) },
    { i: 'glasses', t: 'Beta okuyucular', go: () => router.push({ pathname: '/write/beta', params: { id } }) },
    { i: undefined, t: 'Bölüm performansı', go: () => router.push({ pathname: '/write/performance', params: { id } }) },
    { i: 'series', t: 'Serilerim', go: () => router.push('/write/series') },
    { i: 'export', t: 'Dışa aktar (EPUB/PDF/DOCX)', go: () => router.push({ pathname: '/write/export', params: { id } }) }]],
  ['Diğer', [{ i: 'palette', t: 'Kapak stüdyosu', go: () => router.push({ pathname: '/cover-studio', params: { bookId: id } }) },
    { i: 'trash', t: 'Çöp kutusu', go: () => router.push('/write/trash') }]]] as [string, { i?: any; t: string; go: () => void }[]][]).map(([gl, ts]) => (
            <View key={gl} style={{ gap: 8 }}>
              <Text style={{ color: colors.sub, fontSize: 12, fontWeight: '700' }}>{gl.toUpperCase()}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {ts.map((x) => <Pressable key={x.t} onPress={x.go} accessibilityRole="button" style={{ width: '48.5%', minHeight: 48, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingVertical: 10, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {!!x.i && <Icon name={x.i} size={18} color={colors.brand} />}<Text style={{ flex: 1, color: colors.ink, fontWeight: '600', fontSize: 13 }} numberOfLines={2}>{x.t}</Text>
                </Pressable>)}
              </View>
            </View>))}
        </>}
        {owner && book.data && <Button kind="ghost" title={book.data.status === 'completed' ? 'Tamamlandı (devam ediyor yap)' : 'Kitabı tamamlandı işaretle'} onPress={toggleComplete} />}
      </View>
      } ListFooterComponent={<Text style={{ color: colors.sub, fontSize: 12, textAlign: 'center', padding: 12 }}>Silmek için bölüme uzun bas. Sırayı yukarı/aşağı oklarıyla değiştir.</Text>} contentContainerStyle={{ paddingHorizontal: 16 }}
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
    </View>
  );
}
