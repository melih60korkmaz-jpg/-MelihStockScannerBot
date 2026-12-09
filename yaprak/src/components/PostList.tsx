import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, useWindowDimensions, View } from 'react-native';
import { ErrorState } from './ui';
import { EmptyArt } from './Illustrations';
import { ListSkeleton, FadeIn } from './Motion';
import { PostCard } from './PostCard';
import { postsList, type CommunityPost, type PostScope } from '../lib/community';
import { friendly } from '../lib/useAsync';
import { useAuth } from '../lib/auth';
import { colors } from '../lib/theme';

/** Sayfalı, sonsuz kaydırmalı gönderi listesi (etiket, arama, popüler, yeni, fotoğraf, yazar). */
export function PostList({ scope, arg, header, emptyTitle, emptyText }: { scope: PostScope; arg: string | null; header?: React.ReactElement; emptyTitle: string; emptyText: string }) {
  const { userId } = useAuth(); const { width } = useWindowDimensions(); const cw = Math.min(width, 780) - 32;
  const [items, setItems] = useState<CommunityPost[] | null>(null); const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false); const [more, setMore] = useState(false); const [done, setDone] = useState(false); const req = useRef(0);
  const load = useCallback(async (reset: boolean) => {
    const my = ++req.current;
    try {
      const before = !reset && items?.length ? items[items.length - 1].rank : null;
      const page = await postsList(scope, arg, before);
      if (my !== req.current) return;
      setItems((cur) => (reset || !cur ? page : [...cur, ...page.filter((p) => !cur.some((c) => c.id === p.id))])); setDone(page.length < 20); setError(null);
    } catch (e) { if (my === req.current) setError(friendly(e)); }
    if (my === req.current) { setRefreshing(false); setMore(false); }
  }, [items, scope, arg]);
  useEffect(() => { setItems(null); setDone(false); load(true); }, [scope, arg]); // eslint-disable-line
  if (error && !items) return <ErrorState message={error} onRetry={() => load(true)} />;
  if (!items) return <ListSkeleton rows={3} />;
  return (
    <FlatList data={items} keyExtractor={(p) => p.id} ListHeaderComponent={header} contentContainerStyle={{ padding: 16, paddingBottom: 120, alignItems: 'center' }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} tintColor={colors.brand} />}
      renderItem={({ item, index }) => <FadeIn delay={Math.min(index, 5) * 40}><PostCard post={item} me={userId!} width={cw} onChanged={() => load(true)} /></FadeIn>}
      onEndReachedThreshold={0.5} onEndReached={() => { if (!done && !more && items.length) { setMore(true); load(false); } }}
      ListFooterComponent={<View style={{ minHeight: 40 }}>{more ? <ActivityIndicator color={colors.brand} style={{ margin: 16 }} /> : null}</View>}
      ListEmptyComponent={<EmptyArt kind="books" title={emptyTitle} text={emptyText} />} />
  );
}
