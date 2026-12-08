import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BookCard, ErrorState } from '../../src/components/ui';
import { CategoryTile, EmptyArt } from '../../src/components/Illustrations';
import { ListSkeleton } from '../../src/components/Motion';
import { listBooks, listCategories, popularTags, searchUsers, PAGE, type AuthorLite, type BookSort } from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';
import type { Book } from '../../src/lib/types';

const SORTS: [BookSort, string][] = [['popular', 'En çok okunan'], ['new', 'En yeni'], ['liked', 'En çok beğenilen']];
const HIST = 'yaprak.search.history';

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={4} style={{ paddingVertical: 7, paddingHorizontal: 13, borderRadius: 16, marginRight: 8, backgroundColor: on ? colors.brand : colors.card, borderWidth: 1, borderColor: on ? colors.brand : colors.line }}>
      <Text style={{ color: on ? '#fff' : colors.ink, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}
const Row = ({ children }: { children: React.ReactNode }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8 }}>{children}</ScrollView>
);

export default function Explore() {
  const router = useRouter();
  const cats = useAsync(listCategories, []);
  const tags = useAsync(popularTags, []);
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

  useEffect(() => { AsyncStorage.getItem(HIST).then((v) => v && setHistory(JSON.parse(v))).catch(() => {}); }, []);
  useEffect(() => { const t = setTimeout(() => setDq(q.trim()), 350); return () => clearTimeout(t); }, [q]);
  const remember = (term: string) => { if (term.length < 2) return; const h = [term, ...history.filter((x) => x !== term)].slice(0, 8); setHistory(h); AsyncStorage.setItem(HIST, JSON.stringify(h)).catch(() => {}); };

  async function load(p: number) {
    setLoading(true); setError(null);
    try {
      const r = await listBooks({ sort, status, categoryId: cat, q: dq || undefined, page: p, free: free || undefined, minChapters: many ? 10 : undefined });
      setBooks((prev) => (p === 0 ? r : [...prev, ...r])); setMore(!dq && r.length === PAGE); setPage(p);
      if (p === 0) setUsers(dq ? await searchUsers(dq) : []);
    } catch (e) { setError(friendly(e)); }
    setLoading(false);
  }
  useEffect(() => { load(0); }, [sort, status, cat, dq, free, many]); // eslint-disable-line

  const top = (cats.data ?? []).filter((c) => !c.parent_id);
  const parentOf = (id?: number) => { const c = cats.data?.find((x) => x.id === id); return c?.parent_id ?? c?.id; };
  const root = parentOf(cat);
  const subs = (cats.data ?? []).filter((c) => c.parent_id === root);
  const showHelp = focus && !q;
  return (
    <View style={{ flex: 1 }}>
      <TextInput value={q} onChangeText={setQ} placeholder="Kitap, yazar, etiket veya kullanıcı ara" placeholderTextColor={colors.sub} autoCorrect={false}
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onSubmitEditing={() => remember(q.trim())} returnKeyType="search"
        style={{ margin: 16, marginBottom: 8, padding: 12, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, fontSize: 16, color: colors.ink }} />
      {showHelp && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          {history.length > 0 && <><Text style={{ color: colors.sub, fontSize: 12, marginBottom: 6 }}>Son aramalar</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{history.map((h) => <Chip key={h} label={h} on={false} onPress={() => setQ(h)} />)}</View></>}
          {!!tags.data?.length && <><Text style={{ color: colors.sub, fontSize: 12, marginVertical: 6 }}>Popüler etiketler</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{tags.data.map((t) => <Chip key={t.tag} label={`#${t.tag}`} on={false} onPress={() => { setQ(t.tag); remember(t.tag); }} />)}</View></>}
        </View>)}
      <Row>
        <Chip label="Tümü" on={!cat} onPress={() => setCat(undefined)} />
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8, gap: 8 }}>
        {top.map((c) => <CategoryTile key={c.id} slug={c.slug} name={c.name} active={root === c.id} onPress={() => setCat(root === c.id ? undefined : c.id)} />)}
      </ScrollView>
      {subs.length > 0 && <Row>{subs.map((c) => <Chip key={c.id} label={c.name} on={cat === c.id} onPress={() => setCat(cat === c.id ? root : c.id)} />)}</Row>}
      <Row>
        {SORTS.map(([k, l]) => <Chip key={k} label={l} on={sort === k} onPress={() => setSort(k)} />)}
        <Chip label="Tamamlandı" on={status === 'completed'} onPress={() => setStatus(status === 'completed' ? undefined : 'completed')} />
        <Chip label="Devam ediyor" on={status === 'ongoing'} onPress={() => setStatus(status === 'ongoing' ? undefined : 'ongoing')} />
        <Chip label="Ücretsiz" on={free} onPress={() => setFree(!free)} />
        <Chip label="10+ bölüm" on={many} onPress={() => setMany(!many)} />
      </Row>
      {!!dq && <Text style={{ color: colors.sub, fontSize: 12, marginHorizontal: 16 }}>Arama sonuçları benzerliğe göre sıralanır; sıralama seçimi arama sırasında uygulanmaz.</Text>}
      {users.length > 0 && (
        <View style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
          {users.slice(0, 3).map((u) => (
            <Pressable key={u.id} onPress={() => router.push(`/user/${u.id}`)} style={{ paddingVertical: 6 }}>
              <Text style={{ color: colors.brandDark }}>@{u.username}{u.display_name && u.display_name !== u.username ? ` · ${u.display_name}` : ''}</Text>
            </Pressable>))}
        </View>)}
      {error ? <ErrorState message={error} onRetry={() => load(0)} /> : loading && !books.length ? <ListSkeleton rows={4} /> : (
        <FlatList data={books} keyExtractor={(b) => b.id} numColumns={2} columnWrapperStyle={{ gap: 12, paddingHorizontal: 16, marginBottom: 16 }}
          renderItem={({ item }) => <View style={{ flex: 1 }}><BookCard book={item} width={150} /></View>}
          ListEmptyComponent={<EmptyArt kind="search" title={dq ? 'Sonuç bulunamadı' : 'Bu filtrelerle kitap yok'} text={dq ? `“${dq}” için sonuç yok. Yazımı kontrol et ya da filtreleri gevşet.` : 'Filtreleri değiştirmeyi dene.'} />}
          initialNumToRender={6} windowSize={7} removeClippedSubviews
          onEndReached={() => { if (more && !loading) load(page + 1); }} onEndReachedThreshold={0.5}
          ListFooterComponent={loading && books.length ? <ListSkeleton rows={1} /> : undefined} keyboardShouldPersistTaps="handled" />
      )}
    </View>
  );
}
