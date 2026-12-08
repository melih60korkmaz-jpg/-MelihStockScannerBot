import React from 'react';
import { FlatList } from 'react-native';
import { BookCard, Empty, ErrorState, H, Loading } from './ui';
import type { Book } from '../lib/types';

export function BookRow({ title, state, empty }: { title: string; state: { data: Book[] | null; loading: boolean; error: string | null; reload: () => void }; empty: string }) {
  return (
    <>
      <H>{title}</H>
      {state.loading && !state.data ? <Loading /> : state.error ? <ErrorState message={state.error} onRetry={state.reload} />
        : !state.data?.length ? <Empty text={empty} />
        : <FlatList horizontal data={state.data} keyExtractor={(b) => b.id} showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }} renderItem={({ item }) => <BookCard book={item} />} />}
    </>
  );
}
