import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { BookCard, Button, Cover, ErrorState } from '../../src/components/ui';
import { Icon } from '../../src/components/Icon';
import { DISPLAY } from '../../src/lib/fonts';
import { EmptyArt } from '../../src/components/Illustrations';
import { FadeIn, ListSkeleton, PressableScale } from '../../src/components/Motion';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';
import * as offline from '../../src/lib/offline';

export default function Library() {
  const { userId } = useAuth();
  const router = useRouter();
  const shelves = useAsync(api.myShelves, []);
  const [sel, setSel] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [grid, setGrid] = useState(false);
  const { width: sw } = useWindowDimensions();
  const cw = Math.floor((sw - 32 - 24) / 3);
  const active = sel ?? shelves.data?.[0]?.id ?? null;
  const items = useAsync(async () => {
    if (!active) return [];
    const ids = await api.shelfBookIds(active);
    const [books, prog] = await Promise.all([api.listBooks({ ids }), api.myProgress()]);
    return ids.map((id) => books.find((b) => b.id === id)).filter((b) => !!b).map((b) => ({ book: b!, p: prog.find((p) => p.book_id === b!.id) }));
  }, [active]);
  useFocusEffect(useCallback(() => { items.reload(); }, [active])); // eslint-disable-line

  const recent = useAsync(async () => {
    const prog = (await api.myProgress()).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 8);
    if (!prog.length) return [];
    const books = await api.listBooks({ ids: prog.map((p) => p.book_id) });
    return prog.map((p) => books.find((b) => b.id === p.book_id)).filter((b): b is NonNullable<typeof b> => !!b);
  }, []);
  const downloads = useAsync(offline.offlineIndex, []);
  useFocusEffect(useCallback(() => { downloads.reload(); recent.reload(); }, [])); // eslint-disable-line
  const activeShelf = shelves.data?.find((x) => x.id === active) ?? null;
  const custom = !!activeShelf && !activeShelf.system_key;
  const [editName, setEditName] = useState<string | null>(null);
  async function move(index: number, dir: -1 | 1) {
    const list = (items.data ?? []).map((i) => i.book.id); const j = index + dir;
    if (!active || j < 0 || j >= list.length) return;
    [list[index], list[j]] = [list[j], list[index]];
    try { await api.reorderShelf(active, list); await items.reload(); } catch (e) { Alert.alert('Sıralanamadı', friendly(e)); }
  }
  async function removeFromShelf(bookId: string, title: string) {
    Alert.alert('Raftan çıkarılsın mı?', `“${title}” bu raftan çıkar; kitap silinmez.`, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Çıkar', style: 'destructive', onPress: async () => { try { await api.toggleShelf(active!, bookId, false); await items.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); } } }]);
  }
  async function saveName() {
    if (!active || editName === null || !editName.trim()) return;
    try { await api.renameShelf(active, editName); setEditName(null); await shelves.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); }
  }
  function dropShelf() {
    if (!active || !activeShelf) return;
    Alert.alert('Raf silinsin mi?', `“${activeShelf.name}” rafı silinir. İçindeki kitaplar silinmez, yalnızca bu raftan çıkar.`, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Rafı sil', style: 'destructive', onPress: async () => { try { await api.deleteShelf(active); setSel(null); await shelves.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); } } }]);
  }
  async function addShelf() {
    try { await api.createShelf(userId!, newName); setNewName(''); await shelves.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); }
  }
  if (shelves.error) return <ErrorState message={shelves.error} onRetry={shelves.reload} />;
  if (shelves.loading && !shelves.data) return <ListSkeleton rows={4} />;
  return (
    <View style={{ flex: 1 }}>
      <FlatList horizontal data={shelves.data ?? []} keyExtractor={(s) => s.id} showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 16, gap: 8 }}
        renderItem={({ item: s }) => (
          <Pressable onPress={() => setSel(s.id)} style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, backgroundColor: s.id === active ? colors.brand : colors.lavenderTint, borderWidth: 1, borderColor: s.id === active ? colors.brand : 'transparent' }}>
            <Text style={{ color: s.id === active ? colors.onBrand : colors.ink }}>{s.name}</Text></Pressable>
        )} />
      {custom && (editName === null
        ? <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 6 }}>
            <Button kind="ghost" title="Adı değiştir" onPress={() => setEditName(activeShelf!.name)} /><Button kind="ghost" title="Rafı sil" onPress={dropShelf} />
          </View>
        : <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 6 }}>
            <TextInput value={editName} onChangeText={setEditName} maxLength={40} autoFocus placeholder="Raf adı" placeholderTextColor={colors.sub} accessibilityLabel="Raf adı" style={{ flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink }} />
            <Button title="Kaydet" disabled={!editName.trim()} onPress={saveName} /><Button kind="ghost" title="Vazgeç" onPress={() => setEditName(null)} />
          </View>)}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 6, paddingHorizontal: 16, paddingBottom: 6 }}>
        {([[false, 'list', 'Liste görünümü'], [true, 'library', 'Raf görünümü']] as const).map(([g, ic, lb]) => (
          <Pressable key={lb} onPress={() => setGrid(g)} accessibilityRole="button" accessibilityState={{ selected: grid === g }} accessibilityLabel={lb} hitSlop={6} style={{ width: 40, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: grid === g ? colors.lavenderTint : 'transparent' }}><Icon name={ic} size={20} color={grid === g ? colors.brand : colors.sub} /></Pressable>))}
      </View>
      {!!recent.data?.length && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          <Pressable onPress={() => router.push('/history')} accessibilityRole="link" accessibilityLabel="Okuma geçmişinin tamamını gör"><Text style={{ color: colors.brand, fontSize: 12, marginBottom: 4, fontWeight: '600' }}>Okuma geçmişi · son okunanlar · tümünü gör ›</Text></Pressable>
          <Text style={{ color: colors.ink }} numberOfLines={2}>{recent.data.map((b) => b.title).join(' · ')}</Text>
        </View>)}
      {!!downloads.data?.length && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 4 }}>Çevrimdışı indirilenler</Text>
          {downloads.data.map((d) => <Pressable key={d.bookId} onPress={() => router.push(`/book/${d.bookId}`)}><Text style={{ color: colors.ink, paddingVertical: 3 }}>{d.title} · {d.chapterIds.length} bölüm</Text></Pressable>)}
        </View>)}
      <FadeIn key={active ?? 'none'} duration={260} style={{ flex: 1 }}>
      {items.error ? <ErrorState message={items.error} onRetry={items.reload} /> : items.loading && !items.data ? <ListSkeleton rows={3} /> : (
        <FlatList key={grid ? 'g' : 'l'} numColumns={grid ? 3 : 1} columnWrapperStyle={grid ? { gap: 12 } : undefined} data={items.data ?? []} keyExtractor={(i) => i.book.id} contentContainerStyle={{ paddingHorizontal: 16, gap: grid ? 14 : 10 }}
          ListEmptyComponent={<EmptyArt kind="shelf" title="Bu raf henüz boş" text="Kitap sayfasından “Kitaplığa ekle” ile buraya kitap ekleyebilirsin." />}
          renderItem={({ item: { book: b, p }, index }) => grid ? <BookCard book={b} width={cw} index={index} /> : (
            <FadeIn><PressableScale onPress={() => router.push(`/book/${b.id}`)} accessibilityRole="button" accessibilityLabel={b.title} style={{ flexDirection: 'row', gap: 12, backgroundColor: colors.card, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.line }}>
              <Cover url={b.cover_url} title={b.title} w={58} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: DISPLAY, fontSize: 15, lineHeight: 20, color: colors.ink }} numberOfLines={2}>{b.title}</Text>
                <Text style={{ color: colors.sub, fontSize: 12 }}>@{b.profiles?.username}</Text>
                <View style={{ height: 6, backgroundColor: colors.line, borderRadius: 3, marginTop: 8 }}>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: p?.completed ? colors.sage : colors.brand, width: `${Math.round((p?.percent ?? 0) * 100)}%` }} />
                </View>
                <Text style={{ color: p?.completed ? colors.sageText : colors.sub, fontSize: 11, marginTop: 4, fontWeight: p?.completed ? '600' : '400' }}>{p ? `${p.completed ? 'Tamamlandı' : 'Okunuyor'} · son okuma ${dateTR(p.updated_at)}` : 'Henüz başlanmadı'}</Text>
              </View>
              <View style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Pressable onPress={() => move(index, -1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Yukarı taşı" style={{ minWidth: 36, minHeight: 28, alignItems: 'center' }}><Text style={{ color: index === 0 ? colors.line : colors.brand, fontSize: 18 }}>▲</Text></Pressable>
                <Pressable onPress={() => removeFromShelf(b.id, b.title)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Raftan çıkar" style={{ minWidth: 36, minHeight: 28, alignItems: 'center' }}><Text style={{ color: colors.sub, fontSize: 16 }}>✕</Text></Pressable>
                <Pressable onPress={() => move(index, 1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Aşağı taşı" style={{ minWidth: 36, minHeight: 28, alignItems: 'center' }}><Text style={{ color: index === (items.data?.length ?? 1) - 1 ? colors.line : colors.brand, fontSize: 18 }}>▼</Text></Pressable>
              </View>
            </PressableScale></FadeIn>
          )} />
      )}
      </FadeIn>
      <Pressable onPress={() => router.push('/notes')} style={{ paddingHorizontal: 16, paddingBottom: 4 }}><Text style={{ color: colors.brand }}>Notlarım ve vurgularım</Text></Pressable>
      <View style={{ flexDirection: 'row', gap: 8, padding: 12 }}>
        <TextInput value={newName} onChangeText={setNewName} placeholder="Yeni raf adı" maxLength={40} placeholderTextColor={colors.sub}
          style={{ flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line }} />
        <Button title="Raf ekle" disabled={!newName.trim()} onPress={addShelf} />
      </View>
    </View>
  );
}
