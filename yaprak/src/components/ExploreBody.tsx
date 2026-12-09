import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar, Button } from './ui';
import { Chip, SearchBar } from './kit';
import { PostList } from './PostList';
import { listBooks, searchUsers, type AuthorLite } from '../lib/api';
import { searchTags, suggestedUsers, trendingTags, type SuggestedUser, type TagRow, type PostScope } from '../lib/community';
import { followUser } from '../lib/social';
import { useAsync } from '../lib/useAsync';
import { colors } from '../lib/theme';
import type { Book } from '../lib/types';

const SCOPES: [PostScope, string][] = [['foryou', 'Sana özel'], ['popular', 'Popüler'], ['new', 'Yeni'], ['photos', 'Fotoğraflar']];
type Tab = 'users' | 'posts' | 'tags' | 'books';

/** Topluluk > Keşfet: arama (kişi, gönderi, etiket, kitap), popüler etiketler, önerilen kişiler, popüler/yeni/fotoğraf paylaşımları. */
export function ExploreBody() {
  const router = useRouter();
  const [q, setQ] = useState(''); const [dq, setDq] = useState(''); const [tab, setTab] = useState<Tab>('users'); const [scope, setScope] = useState<PostScope>('foryou');
  useEffect(() => { const h = setTimeout(() => setDq(q.trim()), 350); return () => clearTimeout(h); }, [q]);
  const searching = dq.length >= 2;
  const tags = useAsync(trendingTags, []); const sug = useAsync(suggestedUsers, []);
  const users = useAsync<AuthorLite[]>(async () => (searching ? searchUsers(dq) : []), [dq]);
  const books = useAsync<Book[]>(async () => (searching && tab === 'books' ? listBooks({ q: dq }) : []), [dq, tab]);
  const tg = useAsync<TagRow[]>(async () => (searching && tab === 'tags' ? searchTags(dq) : []), [dq, tab]);
  const [followed, setFollowed] = useState<Record<string, string>>({});
  const follow = async (u: SuggestedUser) => { try { const st = await followUser(u.id); setFollowed((f) => ({ ...f, [u.id]: st })); } catch { /* sessiz: tekrar dene */ } };

  const bar = (
    <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
      <SearchBar value={q} onChangeText={setQ} placeholder="Kişi, gönderi, #etiket ya da kitap ara" />
      {searching && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 8 }}>
        {([['users', 'Kişiler'], ['posts', 'Gönderiler'], ['tags', 'Etiketler'], ['books', 'Kitaplar']] as const).map(([k, l]) => <Chip key={k} label={l} on={tab === k} onPress={() => setTab(k)} />)}</ScrollView>}
    </View>
  );
  const row = (key: string, left: React.ReactNode, label: string, onPress: () => void) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 16, borderBottomWidth: 1, borderColor: colors.line }}>{left}<Text style={{ flex: 1, color: colors.ink, fontWeight: '600' }}>{label}</Text></Pressable>);

  if (searching && tab === 'posts') return <View style={{ flex: 1 }}>{bar}<PostList scope="search" arg={dq} emptyTitle="Eşleşen paylaşım yok" emptyText="Farklı bir sözcük dene." /></View>;
  if (searching) return (
    <View style={{ flex: 1 }}>{bar}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 100 }}>
        {tab === 'users' && ((users.data ?? []).length ? users.data!.map((u) => row(u.id, <Avatar url={u.avatar_url} name={u.username} size={40} />, u.display_name ?? u.username, () => router.push(`/user/${u.id}`))) : <Text style={{ color: colors.sub, padding: 20 }}>{users.loading ? 'Aranıyor…' : 'Kişi bulunamadı.'}</Text>)}
        {tab === 'tags' && ((tg.data ?? []).length ? tg.data!.map((t) => row(t.tag, <Text style={{ fontSize: 22, color: colors.brand }}>#</Text>, `${t.tag} · ${t.n} paylaşım`, () => router.push({ pathname: '/tag/[tag]', params: { tag: t.tag } }))) : <Text style={{ color: colors.sub, padding: 20 }}>{tg.loading ? 'Aranıyor…' : 'Etiket bulunamadı.'}</Text>)}
        {tab === 'books' && ((books.data ?? []).length ? books.data!.map((b) => row(b.id, <Text style={{ fontSize: 22 }}>📖</Text>, b.title, () => router.push(`/book/${b.id}`))) : <Text style={{ color: colors.sub, padding: 20 }}>{books.loading ? 'Aranıyor…' : 'Kitap bulunamadı.'}</Text>)}
      </ScrollView>
    </View>);

  const header = (
    <View style={{ alignSelf: 'stretch', marginHorizontal: -16 }}>
      {!!tags.data?.length && <View style={{ paddingHorizontal: 16, marginBottom: 10 }}>
        <Text style={{ fontWeight: '800', color: colors.ink, marginBottom: 6 }}>Popüler etiketler</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{tags.data.map((t) => <Pressable key={t.tag} onPress={() => router.push({ pathname: '/tag/[tag]', params: { tag: t.tag } })} accessibilityRole="link" style={{ backgroundColor: colors.lavenderTint, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 }}><Text style={{ color: colors.brand, fontWeight: '700' }}>#{t.tag}</Text></Pressable>)}</View></View>}
      {!!sug.data?.length && <View style={{ marginBottom: 10 }}>
        <Text style={{ fontWeight: '800', color: colors.ink, marginBottom: 6, paddingHorizontal: 16 }}>Önerilen kişiler</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
          {sug.data.map((u) => <View key={u.id} style={{ width: 132, alignItems: 'center', padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, gap: 6 }}>
            <Pressable onPress={() => router.push(`/user/${u.id}`)} accessibilityRole="link" style={{ alignItems: 'center', gap: 4 }}><Avatar url={u.avatar_url} name={u.username} size={52} /><Text numberOfLines={1} style={{ color: colors.ink, fontWeight: '700' }}>{u.display_name ?? u.username}</Text><Text style={{ color: colors.sub, fontSize: 11 }}>{u.followers} takipçi</Text></Pressable>
            <Button kind={followed[u.id] ? 'ghost' : 'primary'} title={followed[u.id] === 'requested' ? 'İstek gönderildi' : followed[u.id] ? 'Takipte' : 'Takip et'} onPress={() => follow(u)} disabled={!!followed[u.id]} /></View>)}
        </ScrollView></View>}
      <View style={{ flexDirection: 'row', paddingHorizontal: 16 }}>{SCOPES.map(([k, l]) => <Chip key={k} label={l} on={scope === k} onPress={() => setScope(k)} />)}</View>
    </View>
  );
  return <View style={{ flex: 1 }}>{bar}<PostList scope={scope} arg={null} header={header} emptyTitle="Henüz paylaşım yok" emptyText="Topluluk büyüdükçe popüler paylaşımlar burada görünür." /></View>;
}
