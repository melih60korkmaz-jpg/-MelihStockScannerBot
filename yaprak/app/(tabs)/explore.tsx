import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BookCard, Empty, ErrorState, Loading } from '../../src/components/ui';
import { listBooks, listCategories, searchUsers, PAGE, type BookSort } from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';
import type { Book, Profile } from '../../src/lib/types';

const SORTS: [BookSort, string][] = [['popular', 'En popüler'], ['new', 'En yeni'], ['liked', 'En çok beğenilen']];

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, marginRight: 8, backgroundColor: on ? colors.brand : colors.card, borderWidth: 1, borderColor: on ? colors.brand : colors.line }}>
      <Text style={{ color: on ? '#fff' : colors.ink, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export default function Explore() {
  const router = useRouter();
  const cats = useAsync(listCategories, []);
  const [q, setQ] = useState(''); const [dq, setDq] = useState('');
  const [sort, setSort] = useState<BookSort>('popular');
  const [status, setStatus] = useState<'ongoing' | 'completed' | undefined>();
  const [cat, setCat] = useState<number | undefined>();
  const [books, setBooks] = useState<Book[]>([]);
  const [page, setPage] = useState(0); const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);

  useEffect(() => { const t = setTimeout(() => setDq(q), 350); return () => clearTimeout(t); }, [q]);

  async function load(p: number) {
    setLoading(true); setError(null);
    try {
      const r = await listBooks({ sort, status, categoryId: cat, q: dq || undefined, page: p });
      setBooks((prev) => (p === 0 ? r : [...prev, ...r])); setMore(r.length === PAGE); setPage(p);
      if (p === 0) setUsers(dq ? await searchUsers(dq) : []);
    } catch (e) { setError(friendly(e)); }
    setLoading(false);
  }
  useEffect(() => { load(0); }, [sort, status, cat, dq]); // eslint-disable-line

  const top = (cats.data ?? []).filter((c) => !c.parent_id);
  const subs = (cats.data ?? []).filter((c) => c.parent_id === cat);
  return (
    <View style={{ flex: 1 }}>
      <TextInput value={q} onChangeText={setQ} placeholder="Kitap, yazar veya kullanıcı ara" placeholderTextColor={colors.sub} autoCorrect={false}
        style={{ margin: 16, marginBottom: 8, padding: 12, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, fontSize: 16 }} />
      <View style={{ flexGrow: 0 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          <Chip label="Tümü" on={!cat} onPress={() => setCat(undefined)} />
          {top.map((c) => <Chip key={c.id} label={c.name} on={cat === c.id} onPress={() => setCat(c.id)} />)}
        </ScrollView>
        {subs.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          {subs.map((c) => <Chip key={c.id} label={c.name} on={false} onPress={() => setCat(c.id)} />)}
        </ScrollView>}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          {SORTS.map(([k, l]) => <Chip key={k} label={l} on={sort === k} onPress={() => setSort(k)} />)}
          <Chip label="Tamamlananlar" on={status === 'completed'} onPress={() => setStatus(status === 'completed' ? undefined : 'completed')} />
          <Chip label="Devam edenler" on={status === 'ongoing'} onPress={() => setStatus(status === 'ongoing' ? undefined : 'ongoing')} />
        </ScrollView>
      </View>
      {users.length > 0 && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          {users.slice(0, 3).map((u) => (
            <Pressable key={u.id} onPress={() => router.push(`/user/${u.id}`)} style={{ paddingVertical: 6 }}>
              <Text style={{ color: colors.brandDark }}>@{u.username}{u.display_name && u.display_name !== u.username ? ` · ${u.display_name}` : ''}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {error ? <ErrorState message={error} onRetry={() => load(0)} /> : loading && !books.length ? <Loading /> : (
        <FlatList data={books} keyExtractor={(b) => b.id} numColumns={2} columnWrapperStyle={{ gap: 12, paddingHorizontal: 16, marginBottom: 16 }}
          renderItem={({ item }) => <View style={{ flex: 1 }}><BookCard book={item} width={150} /></View>}
          ListEmptyComponent={<Empty text="Sonuç bulunamadı. Filtreleri değiştirmeyi dene." />}
          onEndReached={() => { if (more && !loading) load(page + 1); }} onEndReachedThreshold={0.5}
          ListFooterComponent={loading && books.length ? <Loading /> : undefined} />
      )}
    </View>
  );
}
