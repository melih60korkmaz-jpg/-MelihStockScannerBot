import { Icon, IconName } from '../../src/components/Icon';
import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, Cover, ErrorState, Stats } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { FadeIn, ListSkeleton, PressableScale } from '../../src/components/Motion';
import { myBooks } from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import * as v2 from '../../src/lib/api2';
import * as a3 from '../../src/lib/api3';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

const HUB_GROUPS: [string, string[]][] = [
  ['Planlama', ['Hikâye planlayıcısı', 'Karakterlerim', 'İlişki haritası', 'Zaman çizelgesi', 'Bölüm panosu', 'Araştırma defteri', 'Kurgu dünyalarım', 'Alternatif içerik']],
  ['Yayın ve okurlar', ['Beta okuyucular', 'Beta davetlerim', 'Serilerim', 'Yayın takvimim']],
  ['Takip', ['Yazar istatistiklerim', 'Yazma hedeflerim']],
  ['Araçlar', ['Çöp kutusu', 'Kapak stüdyosu', 'Akademi']]];
const HUB: { i: IconName; t: string; d: string; to: string | { pathname: string; params: Record<string, string> } }[] = [
  { i: 'plan', t: 'Hikâye planlayıcısı', d: 'Konu, çatışma, final', to: { pathname: '/write/pick', params: { to: 'plan' } } },
  { i: 'mask', t: 'Karakterlerim', d: 'Roller ve ilişkiler', to: { pathname: '/write/pick', params: { to: 'characters' } } },
  { i: 'network', t: 'İlişki haritası', d: 'Karakter bağlantıları', to: { pathname: '/write/pick', params: { to: 'relmap' } } },
  { i: 'calendar', t: 'Zaman çizelgesi', d: 'Olaylar ve çelişki kontrolü', to: { pathname: '/write/pick', params: { to: 'timeline' } } },
  { i: 'folder', t: 'Bölüm panosu', d: 'Kartlar, sıra, plan', to: { pathname: '/write/pick', params: { to: 'board' } } },
  { i: 'search', t: 'Araştırma defteri', d: 'Notlar, kaynaklar', to: { pathname: '/write/pick', params: { to: 'research' } } },
  { i: 'history', t: 'Alternatif içerik', d: 'Final, silinen sahne, bonus', to: { pathname: '/write/pick', params: { to: 'alt' } } },
  { i: 'glasses', t: 'Beta okuyucular', d: 'Taslağı seçtiklerine okut', to: { pathname: '/write/pick', params: { to: 'beta' } } },
  { i: 'mail', t: 'Beta davetlerim', d: 'Okumam istenen taslaklar', to: '/beta' },
  { i: 'map', t: 'Kurgu dünyalarım', d: 'Mekân, kültür, nesne', to: { pathname: '/write/pick', params: { to: 'world' } } },
  { i: 'series', t: 'Serilerim', d: 'Çok kitaplı seriler', to: '/write/series' },
  { i: 'calendar', t: 'Yayın takvimim', d: 'Zamanlanan ve yayımlanan', to: '/write/calendar' },
  { i: 'chart', t: 'Yazar istatistiklerim', d: 'Okunma, takipçi, bölüm', to: '/dashboard' },
  { i: 'target', t: 'Yazma hedeflerim', d: 'Günlük/haftalık/aylık', to: '/write/goals' },
  { i: 'trash', t: 'Çöp kutusu', d: 'Silinenleri geri getir', to: '/write/trash' },
  { i: 'palette', t: 'Kapak stüdyosu', d: 'Kapak tasarla', to: '/cover-studio' },
  { i: 'cap', t: 'Akademi', d: 'Yazarlık dersleri', to: '/academy' },
];
export default function Write() {
  const { userId } = useAuth();
  const router = useRouter();
  const books = useAsync(() => myBooks(userId!), [userId]);
  const ov = useAsync(a3.writingOverview, []);
  const [tools, setTools] = useState(false);
  const collabs = useAsync(() => v2.myCollabs(userId!), [userId]);
  useFocusEffect(useCallback(() => { books.reload(); collabs.reload(); ov.reload(); }, [])); // eslint-disable-line
  const invites = (collabs.data ?? []).filter((c) => c.status === 'invited');
  const shared = (collabs.data ?? []).filter((c) => c.status === 'accepted');
  const answer = async (bookId: string, ok: boolean) => { try { await v2.answerInvite(bookId, userId!, ok); await collabs.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); } };
  const header = (
    <>
      <View style={{ padding: 16, paddingBottom: 4, gap: 10 }}>
        <Pressable onPress={() => router.push('/write/goals')} accessibilityRole="button" accessibilityLabel="Yazma hedeflerim" style={{ backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 12 }}>
          <Text style={{ color: colors.sub, fontSize: 12 }}>Bugün yazdığın</Text>
          <Text style={{ color: colors.ink, fontWeight: '800', fontSize: 18 }}>{ov.data ? `${ov.data.today} kelime${ov.data.daily_goal ? ` / ${ov.data.daily_goal}` : ''}` : '…'}{ov.data && ov.data.streak > 0 ? `  ·  ${ov.data.streak} gün seri` : ''}</Text>
          {!!ov.data?.daily_goal && <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, marginTop: 6 }}><View style={{ width: `${Math.min(100, Math.round((ov.data.today / ov.data.daily_goal) * 100))}%`, height: 6, borderRadius: 3, backgroundColor: colors.brand }} /></View>}
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button style={{ flex: 1 }} title="+ Yeni roman" onPress={() => router.push('/write/book')} />
          <Button kind="ghost" title="Yazar paneli" onPress={() => router.push('/dashboard')} />
        </View>
        <Pressable onPress={() => setTools(!tools)} accessibilityRole="button" accessibilityState={{ expanded: tools }} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>Yazar araçları ({HUB.length})</Text><Text style={{ color: colors.brand }}>{tools ? 'Gizle' : 'Göster'}</Text>
        </Pressable>
        {tools && HUB_GROUPS.map(([gl, names]) => (
          <View key={gl} style={{ gap: 8 }}>
            <Text style={{ color: colors.sub, fontSize: 12, fontWeight: '700' }}>{gl.toUpperCase()}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {HUB.filter((h) => names.includes(h.t)).map((h) => <Pressable key={h.t} onPress={() => router.push(h.to as never)} accessibilityRole="button" style={{ width: '48.5%', backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingVertical: 12, paddingHorizontal: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.lavenderTint, alignItems: 'center', justifyContent: 'center' }}><Icon name={h.i} size={17} color={colors.brand} /></View><Text style={{ flex: 1, color: colors.ink, fontWeight: '700' }} numberOfLines={2}>{h.t}</Text></View><Text style={{ color: colors.sub, fontSize: 11, marginTop: 4 }}>{h.d}</Text></Pressable>)}
            </View>
          </View>))}
      </View>
      {invites.map((c) => (
        <View key={c.book_id} style={{ marginHorizontal: 16, marginBottom: 8, padding: 12, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, gap: 8 }}>
          <Text style={{ color: colors.ink }}>“{c.books?.title}” kitabında ortak yazar olman için davet edildin.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}><Button style={{ flex: 1 }} title="Kabul et" onPress={() => answer(c.book_id, true)} /><Button style={{ flex: 1 }} kind="ghost" title="Reddet" onPress={() => answer(c.book_id, false)} /></View>
        </View>))}
      {!!shared.length && <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
        <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 4 }}>Ortak yazdığın kitaplar</Text>
        {shared.map((c) => <Pressable key={c.book_id} onPress={() => router.push({ pathname: '/write/chapters', params: { id: c.book_id } })}><Text style={{ color: colors.brand, paddingVertical: 4 }}>{c.books?.title}</Text></Pressable>)}
      </View>}
    </>
  );
  return (
    <View style={{ flex: 1 }}>
      {books.error ? <ScrollView>{header}<ErrorState message={books.error} onRetry={books.reload} /></ScrollView> : (
        <FlatList data={books.data ?? []} keyExtractor={(b) => b.id} ListHeaderComponent={header} contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 24 }}
          ListEmptyComponent={books.loading && !books.data ? <ListSkeleton rows={3} /> : <EmptyArt kind="write" title="İlk hikâyen burada başlasın" text="Kitabını oluştur, bölümlerini yaz, hazır olunca yayımla. Okurlar seni bulacak." />}
          renderItem={({ item: b }) => (
            <FadeIn><PressableScale onPress={() => router.push({ pathname: '/write/chapters', params: { id: b.id } })} accessibilityRole="button" accessibilityLabel={`${b.title} kitabını düzenle`} style={{ flexDirection: 'row', gap: 12, backgroundColor: colors.card, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line }}>
              <Cover url={b.cover_url} title={b.title} w={64} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: colors.ink }} numberOfLines={2}>{b.title}</Text>
                <Text style={{ color: b.visibility === 'published' ? colors.sageText : colors.blushText, fontSize: 12, marginTop: 2 }}>
                  {b.visibility === 'published' ? 'Yayında' : b.visibility === 'removed' ? 'Kaldırıldı' : 'Taslak'} · {b.chapter_count} yayımlı bölüm
                </Text>
                <Text style={{ color: colors.sub, fontSize: 12, marginTop: 2 }}>Son düzenleme: {dateTR(b.created_at)}</Text>
                <Stats size={12} items={[{ icon: 'eye', n: b.read_count, label: 'okunma' }, { icon: 'heart', n: b.like_count, label: 'beğeni' }]} />
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <Button style={{ flex: 1 }} title="Düzenle" onPress={() => router.push({ pathname: '/write/chapters', params: { id: b.id } })} />
                  <Button style={{ flex: 1 }} kind="ghost" title="Oku" onPress={() => router.push({ pathname: '/book/[id]', params: { id: b.id } })} />
                </View>
              </View>
            </PressableScale></FadeIn>
          )} />
      )}
    </View>
  );
}
