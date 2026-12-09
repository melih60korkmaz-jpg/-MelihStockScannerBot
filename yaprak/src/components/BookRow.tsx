import React from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BookCard, ErrorState, H } from './ui';
import { BookRowSkeleton, FadeIn, PressableScale } from './Motion';
import { Avatar } from './ui';
import type { Book } from '../lib/types';
import { colors } from '../lib/theme';
import type { AuthorLite } from '../lib/api';

type State<T> = { data: T[] | null; loading: boolean; error: string | null; reload: () => void };

/** Boşsa tamamen gizlenir (büyük boş alan bırakmaz); yükleniyor ve hata durumları görünür. */
export function BookRow({ title, state, note }: { title: string; state: State<Book>; note?: string }) {
  if (state.loading && !state.data) return <><H>{title}</H><BookRowSkeleton /></>;
  if (state.error) return <><H>{title}</H><ErrorState message={state.error} onRetry={state.reload} /></>;
  if (!state.data?.length) return null;
  return (
    <FadeIn>
      <H>{title}</H>
      {!!note && <Text style={{ color: colors.sub, fontSize: 12, marginHorizontal: 16, marginTop: -4, marginBottom: 6 }}>{note}</Text>}
      <FlatList horizontal data={state.data} keyExtractor={(b) => b.id} showsHorizontalScrollIndicator={false} initialNumToRender={4} windowSize={5} maxToRenderPerBatch={4} removeClippedSubviews decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 10, gap: 14 }} renderItem={({ item, index }) => <BookCard book={item} index={index} />} />
    </FadeIn>
  );
}

export function AuthorRow({ title, state }: { title: string; state: State<AuthorLite> }) {
  const router = useRouter();
  if (state.loading && !state.data) return null;
  if (!state.data?.length) return null;
  return (
    <>
      <H>{title}</H>
      <FlatList horizontal data={state.data} keyExtractor={(a) => a.id} showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
        renderItem={({ item: a }) => (
          <PressableScale onPress={() => router.push(`/user/${a.id}`)} style={{ width: 92, alignItems: 'center' }} accessibilityRole="button" accessibilityLabel={`${a.display_name ?? a.username} profili`}>
            <Avatar url={a.avatar_url} name={a.username} size={64} />
            <Text numberOfLines={1} style={{ color: colors.ink, fontWeight: '600', marginTop: 6, fontSize: 12 }}>{a.display_name ?? a.username}</Text>
            <Text numberOfLines={1} style={{ color: colors.sub, fontSize: 11 }}>{a.book_count ?? 0} kitap</Text>
          </PressableScale>
        )} />
    </>
  );
}
