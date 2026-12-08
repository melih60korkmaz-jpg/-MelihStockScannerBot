import React, { useCallback } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, Cover, ErrorState, Stats } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { FadeIn, ListSkeleton, PressableScale } from '../../src/components/Motion';
import { myBooks } from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import * as v2 from '../../src/lib/api2';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

export default function Write() {
  const { userId } = useAuth();
  const router = useRouter();
  const books = useAsync(() => myBooks(userId!), [userId]);
  const collabs = useAsync(() => v2.myCollabs(userId!), [userId]);
  useFocusEffect(useCallback(() => { books.reload(); collabs.reload(); }, [])); // eslint-disable-line
  const invites = (collabs.data ?? []).filter((c) => c.status === 'invited');
  const shared = (collabs.data ?? []).filter((c) => c.status === 'accepted');
  const answer = async (bookId: string, ok: boolean) => { try { await v2.answerInvite(bookId, userId!, ok); await collabs.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); } };
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: 8, padding: 16 }}>
        <Button style={{ flex: 1 }} title="+ Yeni kitap" onPress={() => router.push('/write/book')} />
        <Button kind="ghost" title="Yazar paneli" onPress={() => router.push('/dashboard')} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8, flexWrap: 'wrap' }}>
        <Button kind="ghost" title="🎓 Akademi" onPress={() => router.push('/academy')} />
        <Button kind="ghost" title="🎨 Kapak stüdyosu" onPress={() => router.push('/cover-studio')} />
        <Button kind="ghost" title="🏆 Yarışmalar" onPress={() => router.push('/contests')} />
        <Button kind="ghost" title="🎙 Sesli kitaplar" onPress={() => router.push('/audio')} />
      </View>
      {invites.map((c) => (
        <View key={c.book_id} style={{ marginHorizontal: 16, marginBottom: 8, padding: 12, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, gap: 8 }}>
          <Text style={{ color: colors.ink }}>“{c.books?.title}” kitabında ortak yazar olman için davet edildin.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}><Button style={{ flex: 1 }} title="Kabul et" onPress={() => answer(c.book_id, true)} /><Button style={{ flex: 1 }} kind="ghost" title="Reddet" onPress={() => answer(c.book_id, false)} /></View>
        </View>))}
      {!!shared.length && <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
        <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 4 }}>Ortak yazdığın kitaplar</Text>
        {shared.map((c) => <Pressable key={c.book_id} onPress={() => router.push({ pathname: '/write/chapters', params: { id: c.book_id } })}><Text style={{ color: colors.brand, paddingVertical: 4 }}>✎ {c.books?.title}</Text></Pressable>)}
      </View>}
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
                <Stats size={12} items={[{ icon: 'eye', n: b.read_count, label: 'okunma' }, { icon: 'heart', n: b.like_count, label: 'beğeni' }]} />
              </View>
            </PressableScale></FadeIn>
          )} />
      )}
    </View>
  );
}
