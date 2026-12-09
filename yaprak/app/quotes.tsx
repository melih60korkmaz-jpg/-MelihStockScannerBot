import React, { useRef } from 'react';
import { Alert, FlatList, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ErrorState } from '../src/components/ui';
import { EmptyArt } from '../src/components/Illustrations';
import { FadeIn, ListSkeleton } from '../src/components/Motion';
import { QuoteCard, ViewRef, exportAndShare } from '../src/components/Cards';
import * as v2 from '../src/lib/api2';
import { useAsync, friendly } from '../src/lib/useAsync';
import { useAuth } from '../src/lib/auth';
import { colors } from '../src/lib/theme';

function Item({ q, mine, onDelete }: { q: v2.Quote; mine: boolean; onDelete: () => void }) {
  const ref = useRef<ViewRef>(null); const router = useRouter(); const { width } = useWindowDimensions(); const w = Math.min(width - 32, 360);
  const link = `sayfiye://read/${q.chapter_id}`; const title = q.books?.title ?? ''; const author = q.books?.profiles?.username ?? '';
  return (
    <FadeIn><View style={{ alignItems: 'center', marginBottom: 20 }}>
      <QuoteCard ref={ref} text={q.body} style={q.style} book={title} author={author} w={w} ratio={1.1} />
      <View style={{ flexDirection: 'row', gap: 18, marginTop: 8 }}>
        <Pressable onPress={() => exportAndShare(ref, { message: `“${q.body}”\n— ${title}, @${author}\n${link}` }).catch((e) => Alert.alert('Paylaşılamadı', friendly(e)))}><Text style={{ color: colors.brand }}>Görsel paylaş</Text></Pressable>
        <Pressable onPress={() => router.push(`/read/${q.chapter_id}`)}><Text style={{ color: colors.brand }}>Bölüme git</Text></Pressable>
        {mine && <Pressable onPress={() => Alert.alert('Alıntı silinsin mi?', '', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: onDelete }])}><Text style={{ color: colors.sub }}>Sil</Text></Pressable>}
        {!mine && <Text style={{ color: colors.sub }}>@{q.profiles?.username}</Text>}
      </View>
    </View></FadeIn>
  );
}
export default function Quotes() {
  const { userId } = useAuth(); const { bookId } = useLocalSearchParams<{ bookId?: string }>();
  const list = useAsync(() => (bookId ? v2.bookQuotes(bookId) : v2.myQuotes(userId!)), [bookId, userId]);
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (list.loading && !list.data) return <ListSkeleton rows={2} />;
  return (
    <FlatList data={list.data ?? []} keyExtractor={(q) => q.id} contentContainerStyle={{ padding: 16 }} initialNumToRender={3} windowSize={5}
      ListEmptyComponent={<EmptyArt kind="shelf" title="Henüz alıntı yok" text="Okurken bir paragrafa uzun bas, “Kelime seç” de ve “Alıntı kartı” ile ilk alıntını oluştur." />}
      renderItem={({ item }) => <Item q={item} mine={item.user_id === userId} onDelete={async () => { try { await v2.deleteQuote(item.id); await list.reload(); } catch (e) { Alert.alert('Silinemedi', friendly(e)); } }} />} />
  );
}
