import React, { useEffect, useRef, useState } from 'react';
import { useWindowDimensions, FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BookCard, ErrorState } from '../../src/components/ui';
import { BookListItem, BottomSheet, Chip, IconButton, SearchBar, SegmentedToggle, TextSegment } from '../../src/components/kit';
import { CategoryTile, EmptyArt } from '../../src/components/Illustrations';
import { ListSkeleton } from '../../src/components/Motion';
import { CommunityFeed } from '../../src/components/CommunityFeed';
import { listBooks, listCategories, popularTags, searchUsers, PAGE, type AuthorLite, type BookSort } from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';
import type { Book } from '../../src/lib/types';

const SORTS: [BookSort, string][] = [['popular', 'En çok okunan'], ['new', 'En yeni'], ['liked', 'En çok beğenilen'], ['rated', 'En yüksek puanlı']];
const HIST = 'yaprak.search.history';

const Row = ({ children }: { children: React.ReactNode }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, height: 44 }} contentContainerStyle={{ paddingHorizontal: 16, alignItems: 'center' }}>{children}</ScrollView>
);

export default function Explore() {
  const router = useRouter();
  const { width: sw } = useWindowDimensions(); const cardW = Math.floor((sw - 32 - 12) / 2);
  const cats = useAsync(listCategories, []);
  const tags = useAsync(popularTags, []);
  const [seg, setSeg] = useState<'books' | 'community'>('books');
  const [q, setQ] = useState(''); const [dq, setDq] = useState(''); const [focus, setFocus] = useState(false);
  const [sort, setSort] = useState<BookSort>('popular');
  const [status, setStatus] = useState<'ongoing' | 'completed' | undefined>();
  const [cat, setCat] = useState<number | undefined>();
  const [free, setFree] = useState(false); const [many, setMany] = useState(false);
  const [books, setBooks] = useState<Book[]>([]);
  const [page, setPage] = useState(0); const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<AuthorLite[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [view, setView] = useState<'grid' | 'list'>('grid'); const [sheet, setSheet] = useState(false);
  const activeFilters = (status ? 1 : 0) + (free ? 1 : 0) + (many ? 1 : 0) + (sort !== 'popular' ? 1 : 0);

  useEffect(() => { AsyncStorage.getItem(HIST).then((v) => v && setHistory(JSON.parse(v))).catch(() => {}); }, []);
  useEffect(() => { const t = setTimeout(() => setDq(q.trim().length >= 2 ? q.trim() : ''), 350); return () => clearTimeout(t); }, [q]);
  const remember = (term: string) => { if (term.length < 2) return; const h = [term, ...history.filter((x) => x !== term)].slice(0, 8); setHistory(h); AsyncStorage.setItem(HIST, JSON.stringify(h)).catch(() => {}); };

  const reqId = useRef(0);
  async function load(p: number) {
    const my = ++reqId.current; // eski istek yeni sonucu ezmesin
    setLoading(true); setError(null);
    try {
      const r = await listBooks({ sort, status, categoryId: cat, q: dq || undefined, page: p, free: free || undefined, minChapters: many ? 10 : undefined });
      if (my !== reqId.current) return;
      setBooks((prev) => (p === 0 ? r : [...prev, ...r])); setMore(r.length === PAGE); setPage(p);
      if (p === 0) { const u = dq ? await searchUsers(dq) : []; if (my !== reqId.current) return; setUsers(u); }
    } catch (e) { if (my === reqId.current) setError(friendly(e)); }
    if (my === reqId.current) setLoading(false);
  }
  useEffect(() => { load(0); }, [sort, status, cat, dq, free, many]); // eslint-disable-line

  const top = (cats.data ?? []).filter((c) => !c.parent_id);
  const parentOf = (id?: number) => { const c = cats.data?.find((x) => x.id === id); return c?.parent_id ?? c?.id; };
  const root = parentOf(cat);
  const subs = (cats.data ?? []).filter((c) => c.parent_id === root);
  const showHelp = focus && !q;
  const segment = (
    <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
      <TextSegment value={seg} onChange={setSeg} options={[{ v: 'books', icon: 'book', label: 'Kitaplar' }, { v: 'community', icon: 'users', label: 'Topluluk' }]} />
    </View>
  );
  if (seg === 'community') return <View style={{ flex: 1 }}>{segment}<CommunityFeed /></View>;
  return (
    <View style={{ flex: 1 }}>
      {segment}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 }}>
        <View style={{ flex: 1 }}><SearchBar value={q} onChangeText={setQ} placeholder="Kitap, yazar, etiket veya kullanıcı ara" busy={loading && !!dq} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onSubmit={() => remember(q.trim())} /></View>
        <IconButton icon="sliders" label={activeFilters ? `Filtreler, ${activeFilters} seçili` : 'Filtreler'} badge={activeFilters} onPress={() => setSheet(true)} style={{ backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.line }} />
      </View>
      {showHelp && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          {history.length > 0 && <><Text style={{ color: colors.sub, fontSize: 12, marginBottom: 6 }}>Son aramalar</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{history.map((h) => <Chip key={h} label={h} on={false} onPress={() => setQ(h)} />)}</View></>}
          {!!tags.data?.length && <><Text style={{ color: colors.sub, fontSize: 12, marginVertical: 6 }}>Popüler etiketler</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{tags.data.map((t) => <Chip key={t.tag} label={`#${t.tag}`} on={false} onPress={() => { setQ(t.tag); remember(t.tag); }} />)}</View></>}
        </View>)}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, height: 100 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: 'center' }}>
        <CategoryTile slug="all" name="Tümü" active={!cat} onPress={() => setCat(undefined)} />
        {top.map((c) => <CategoryTile key={c.id} slug={c.slug} name={c.name} active={root === c.id} onPress={() => setCat(root === c.id ? undefined : c.id)} />)}
      </ScrollView>
      {subs.length > 0 && <Row>{subs.map((c) => <Chip key={c.id} label={c.name} on={cat === c.id} onPress={() => setCat(cat === c.id ? root : c.id)} />)}</Row>}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 }}>
        <Text style={{ color: colors.sub, fontSize: 12 }}>{books.length} kitap{activeFilters ? ` · ${activeFilters} filtre` : ''}</Text>
        <SegmentedToggle value={view} onChange={setView} options={[{ v: 'grid', icon: 'library', label: 'Izgara görünümü' }, { v: 'list', icon: 'clipboard', label: 'Liste görünümü' }]} />
      </View>
      {!!dq && <Text style={{ color: colors.sub, fontSize: 12, marginHorizontal: 16 }}>Arama sonuçları benzerliğe göre sıralanır; sıralama seçimi arama sırasında uygulanmaz.</Text>}
      {users.length > 0 && (
        <View style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
          {users.slice(0, 3).map((u) => (
            <Pressable key={u.id} onPress={() => router.push(`/user/${u.id}`)} style={{ paddingVertical: 6 }}>
              <Text style={{ color: colors.brandDark }}>@{u.username}{u.display_name && u.display_name !== u.username ? ` · ${u.display_name}` : ''}</Text>
            </Pressable>))}
        </View>)}
      {error ? <ErrorState message={error} onRetry={() => load(0)} /> : loading && !books.length ? <ListSkeleton rows={4} /> : (
        <FlatList key={view} data={books} keyExtractor={(b) => b.id} numColumns={view === 'grid' ? 2 : 1} {...(view === 'grid' ? { columnWrapperStyle: { gap: 12, paddingHorizontal: 16, marginBottom: 16 } } : { contentContainerStyle: { paddingHorizontal: 16, gap: 10, paddingBottom: 16 } })}
          renderItem={({ item }) => view === 'grid' ? <View style={{ flex: 1 }}><BookCard book={item} width={cardW} /></View> : <BookListItem book={item} onPress={() => router.push(`/book/${item.id}`)} />}
          ListEmptyComponent={<EmptyArt kind="search" title={dq ? 'Sonuç bulunamadı' : 'Bu filtrelerle kitap yok'} text={dq ? `“${dq}” için sonuç yok. Yazımı kontrol et ya da filtreleri gevşet.` : 'Filtreleri değiştirmeyi dene.'} />}
          initialNumToRender={6} windowSize={7} removeClippedSubviews
          onEndReached={() => { if (more && !loading) load(page + 1); }} onEndReachedThreshold={0.5}
          ListFooterComponent={loading && books.length ? <ListSkeleton rows={1} /> : undefined} keyboardShouldPersistTaps="handled" />
      )}
      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Filtrele ve sırala">
        <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 6 }}>Sıralama</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 }}>{SORTS.map(([k, l]) => <Chip key={k} label={l} on={sort === k} onPress={() => setSort(k)} />)}</View>
        <Text style={{ color: colors.sub, fontSize: 12, marginVertical: 6 }}>Durum</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 }}>
          <Chip label="Tamamlandı" on={status === 'completed'} onPress={() => setStatus(status === 'completed' ? undefined : 'completed')} />
          <Chip label="Devam ediyor" on={status === 'ongoing'} onPress={() => setStatus(status === 'ongoing' ? undefined : 'ongoing')} />
        </View>
        <Text style={{ color: colors.sub, fontSize: 12, marginVertical: 6 }}>Diğer</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 }}>
          <Chip label="Ücretsiz" on={free} onPress={() => setFree(!free)} />
          <Chip label="10+ bölüm" on={many} onPress={() => setMany(!many)} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
          <Pressable onPress={() => { setSort('popular'); setStatus(undefined); setFree(false); setMany(false); }} accessibilityRole="button" style={{ flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.brand }}><Text style={{ color: colors.brand, fontWeight: '600' }}>Sıfırla</Text></Pressable>
          <Pressable onPress={() => setSheet(false)} accessibilityRole="button" style={{ flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.brand }}><Text style={{ color: colors.onBrand, fontWeight: '600' }}>{books.length} kitabı göster</Text></Pressable>
        </View>
      </BottomSheet>
    </View>
  );
}
