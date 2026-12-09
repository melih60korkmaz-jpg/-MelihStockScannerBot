import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { Button, ErrorState } from './ui';
import { Chip } from './kit';
import { EmptyArt } from './Illustrations';
import { ListSkeleton, FadeIn } from './Motion';
import { StoryTray } from './StoryTray';
import { PostCard } from './PostCard';
import { communityFeed, FEED_FILTERS, type CommunityPost, type FeedFilter } from '../lib/community';
import { friendly } from '../lib/useAsync';
import { useAuth } from '../lib/auth';
import { colors, shadow } from '../lib/theme';
import { Icon } from './Icon';
import { useThemeMode } from '../lib/themeContext';

const EMPTY: Record<FeedFilter, { title: string; text: string }> = {
  all: { title: 'Keşfet henüz sessiz', text: 'İlk paylaşımı sen yap: okuma köşeni, bir kitap önerini ya da bir düşünceni paylaş. Yazarları takip edersen onların paylaşımları burada öne çıkar.' },
  following: { title: 'Takip ettiklerinden paylaşım yok', text: 'Okur ve yazarları takip ettikçe paylaşımları burada görünür. Keşfet’ten yeni yazarlar bulabilirsin.' },
  books: { title: 'Henüz kitap paylaşımı yok', text: 'Okuduğun bir kitabı öner ya da bir kitap hakkında tartışma başlat.' },
  quotes: { title: 'Henüz alıntı paylaşılmadı', text: 'Sevdiğin bir cümleyi alıntı kartına dönüştürüp toplulukla paylaşabilirsin.' },
  authors: { title: 'Henüz yazar günlüğü yok', text: 'Yazarlar eserleri hakkında duyuru ve gelişmeleri burada paylaşır.' },
};

/** Keşfet > Topluluk: takip edilenler öncelikli akış, tür filtreleri, sayfalama, boş durum rehberliği. */
export function CommunityFeed() {
  const router = useRouter(); const { userId } = useAuth(); const { dark } = useThemeMode();
  const { width } = useWindowDimensions(); const cw = Math.min(width, 780) - 32;
  const [filter, setFilter] = useState<FeedFilter>('following'); const autoSwitched = useRef(false);
  const [items, setItems] = useState<CommunityPost[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false); const [more, setMore] = useState(false); const [done, setDone] = useState(false);
  const req = useRef(0);

  const load = useCallback(async (f: FeedFilter, reset: boolean) => {
    const my = ++req.current;
    try {
      const before = !reset && items?.length ? items[items.length - 1].rank : null;
      const page = await communityFeed(f, before);
      if (my !== req.current) return; // eski istek yeni sonucu ezmesin
      setItems((cur) => (reset || !cur ? page : [...cur, ...page.filter((p) => !cur.some((c) => c.id === p.id))]));
      setDone(page.length < 20); setError(null);
      if (reset && f === 'following' && !page.length && !autoSwitched.current) { autoSwitched.current = true; setFilter('all'); }
    } catch (e) { if (my === req.current) setError(friendly(e)); }
    if (my === req.current) { setRefreshing(false); setMore(false); }
  }, [items]);

  useEffect(() => { setItems(null); setDone(false); load(filter, true); }, [filter]); // eslint-disable-line
  const first = useRef(true);
  useFocusEffect(useCallback(() => { if (first.current) { first.current = false; return; } load(filter, true); }, [filter])); // eslint-disable-line

  return (
    <View style={{ flex: 1 }}>
      <StoryTray />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8, alignItems: 'center' }}>
        {FEED_FILTERS.map(([k, l]) => <Chip key={k} label={l} on={filter === k} onPress={() => setFilter(k)} />)}
      </ScrollView>
      {error && !items ? <ErrorState message={error} onRetry={() => load(filter, true)} />
        : !items ? <ListSkeleton rows={4} />
        : <FlatList data={items} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: 16, paddingBottom: 120, alignItems: 'center' }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(filter, true); }} tintColor={colors.brand} />}
            renderItem={({ item, index }) => <FadeIn delay={Math.min(index, 5) * 40}><PostCard post={item} me={userId!} width={cw} onChanged={() => load(filter, true)} /></FadeIn>}
            onEndReachedThreshold={0.5} onEndReached={() => { if (!done && !more && items.length) { setMore(true); load(filter, false); } }}
            ListFooterComponent={<View style={{ minHeight: 40 }}>{more ? <ActivityIndicator color={colors.brand} style={{ margin: 16 }} /> : null}</View>}
            ListEmptyComponent={<EmptyArt kind="books" title={EMPTY[filter].title} text={EMPTY[filter].text}><Button title="Paylaşım yap" onPress={() => router.push('/post/new')} /></EmptyArt>} />}
      <Pressable onPress={() => router.push('/post/new')} accessibilityRole="button" accessibilityLabel="Yeni paylaşım yap"
        style={[{ position: 'absolute', right: 16, bottom: 96, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }, shadow(dark)]}>
        <Icon name="plus" size={26} color={colors.onBrand} />
      </Pressable>
    </View>
  );
}
