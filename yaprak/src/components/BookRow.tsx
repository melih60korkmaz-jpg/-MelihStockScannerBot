import React from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BookCard, ErrorState, H, Loading } from './ui';
import type { Book } from '../lib/types';
import { colors } from '../lib/theme';
import type { AuthorLite } from '../lib/api';

type State<T> = { data: T[] | null; loading: boolean; error: string | null; reload: () => void };

/** Boşsa tamamen gizlenir (büyük boş alan bırakmaz); yükleniyor ve hata durumları görünür. */
export function BookRow({ title, state }: { title: string; state: State<Book> }) {
  if (state.loading && !state.data) return <><H>{title}</H><Loading /></>;
  if (state.error) return <><H>{title}</H><ErrorState message={state.error} onRetry={state.reload} /></>;
  if (!state.data?.length) return null;
  return (
    <>
      <H>{title}</H>
      <FlatList horizontal data={state.data} keyExtractor={(b) => b.id} showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }} renderItem={({ item }) => <BookCard book={item} />} />
    </>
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
          <Pressable onPress={() => router.push(`/user/${a.id}`)} style={{ width: 92, alignItems: 'center' }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 24, fontWeight: '700' }}>{a.username[0].toUpperCase()}</Text>
            </View>
            <Text numberOfLines={1} style={{ color: colors.ink, fontWeight: '600', marginTop: 6, fontSize: 12 }}>{a.display_name ?? a.username}</Text>
            <Text numberOfLines={1} style={{ color: colors.sub, fontSize: 11 }}>{a.book_count ?? 0} kitap</Text>
          </Pressable>
        )} />
    </>
  );
}
