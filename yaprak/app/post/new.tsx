import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../src/components/ui';
import { Icon } from '../../src/components/Icon';
import { createPostWithImages, findUserByUsername, MAX_IMAGES } from '../../src/lib/community';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';

type Kind = 'post' | 'announcement' | 'discussion' | 'event' | 'recommendation';
const KINDS: { k: Kind; l: string; d: string; needsBook: boolean }[] = [
  { k: 'post', l: 'Gönderi', d: 'Takipçilerinle bir düşünceni paylaş.', needsBook: false },
  { k: 'announcement', l: 'Duyuru', d: 'Yayımlanmış kitabın hakkında duyuru yap (yalnızca yazarlar).', needsBook: true },
  { k: 'event', l: 'Etkinlik', d: 'Bir okuma/yazma etkinliği duyur (yalnızca yazarlar).', needsBook: true },
  { k: 'recommendation', l: 'Kitap önerisi', d: 'Okumaya başladığın bir kitabı diğer okurlara öner.', needsBook: true },
  { k: 'discussion', l: 'Tartışma', d: 'Bir kitap hakkında tartışma başlat.', needsBook: true },
];

export default function NewPost() {
  const { bookId, kind: kind0 } = useLocalSearchParams<{ bookId?: string; kind?: Kind }>();
  const { userId } = useAuth(); const router = useRouter();
  const [kind, setKind] = useState<Kind>((kind0 as Kind) || 'post');
  const [body, setBody] = useState(''); const [book, setBook] = useState<string | null>(bookId ?? null); const [when, setWhen] = useState('');
  const [uris, setUris] = useState<string[]>([]); const [tagName, setTagName] = useState('');
  const [vis, setVis] = useState<'everyone' | 'followers'>('everyone'); const [cOff, setCOff] = useState(false); const [place, setPlace] = useState('');
  const mine = useAsync(() => api.myBooks(userId!), [userId]);
  const [busy, run] = useBusy();
  const def = KINDS.find((x) => x.k === kind)!;
  const pub = (mine.data ?? []).filter((b) => b.visibility === 'published');
  async function addImages() {
    const left = MAX_IMAGES - uris.length; if (left <= 0) return;
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: left, quality: 0.7 });
    if (!r.canceled) setUris((u) => [...u, ...r.assets.map((a) => a.uri)].slice(0, MAX_IMAGES));
  }
  async function addCamera() {
    if (uris.length >= MAX_IMAGES) return;
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { Alert.alert('Kamera izni gerekli', 'Ayarlar > Sayfiye bölümünden kamera iznini açabilirsin.'); return; }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true });
    if (!r.canceled) setUris((u) => [...u, r.assets[0].uri].slice(0, MAX_IMAGES));
  }
  async function addCropped() {
    if (uris.length >= MAX_IMAGES) return;
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true });
    if (!r.canceled) setUris((u) => [...u, r.assets[0].uri].slice(0, MAX_IMAGES));
  }
  const move = (i: number, d: -1 | 1) => setUris((u) => { const j = i + d; if (j < 0 || j >= u.length) return u; const c = [...u]; [c[i], c[j]] = [c[j], c[i]]; return c; });
  async function send(draft = false) {
    let event_at: string | null = null;
    if (kind === 'event') { const d = new Date(when.trim().replace(' ', 'T')); if (isNaN(+d)) throw new Error('Tarih biçimi: 2026-12-31 20:00'); event_at = d.toISOString(); }
    if (def.needsBook && !book) throw new Error('Bir kitap seçmelisin.');
    const tag = tagName.trim() ? await findUserByUsername(tagName) : null;
    if (tagName.trim() && !tag) throw new Error(`“${tagName.trim()}” adlı bir kullanıcı bulunamadı.`);
    if (kind === 'event') { if (draft) throw new Error('Etkinlik taslak olarak kaydedilemez.'); await v2.createPost(userId!, { kind, body, book_id: book, event_at }); }
    else await createPostWithImages(userId!, { kind: kind as 'post' | 'announcement' | 'recommendation' | 'discussion', body, book_id: book, tagged_author_id: tag?.id ?? null, uris, status: draft ? 'draft' : 'published', visibility: vis, comments_off: cOff, place: place.trim() || null });
    if (draft) Alert.alert('Taslak kaydedildi', 'Taslaklarından istediğin zaman yayımlayabilirsin.');
    router.back();
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{KINDS.filter((x) => (kind0 === 'recommendation') === (x.k === 'recommendation')).map((x) => <Button key={x.k} kind={kind === x.k ? 'primary' : 'ghost'} title={x.l} onPress={() => setKind(x.k)} />)}</View>
      <Text style={{ color: colors.sub }}>{def.d}</Text>
      {def.needsBook && (bookId ? <Text style={{ color: colors.ink }}>Seçili kitap için paylaşılacak.</Text> : <>
        <Text style={{ color: colors.ink }}>Kitap (yayımlanmış kitapların):</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{pub.map((b) => <Button key={b.id} kind={book === b.id ? 'primary' : 'ghost'} title={b.title.slice(0, 24)} onPress={() => setBook(b.id)} />)}</View>
        {!pub.length && <Text style={{ color: colors.sub }}>Bu tür için yayımlanmış bir kitabın olmalı.</Text>}
      </>)}
      {kind === 'event' && <TextInput value={when} onChangeText={setWhen} placeholder="Tarih ve saat: 2026-12-31 20:00" placeholderTextColor={colors.sub}
        style={{ backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink }} />}
      <TextInput value={body} onChangeText={setBody} multiline maxLength={1500} placeholder="Ne söylemek istiyorsun?" placeholderTextColor={colors.sub}
        style={{ backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink, minHeight: 120, textAlignVertical: 'top' }} />
      {kind !== 'event' && <>
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 4 }}>Fotoğraflar ({uris.length}/{MAX_IMAGES})</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {uris.map((u, i) => (
            <View key={u} style={{ width: 84, height: 84 }}>
              <View style={{ position: 'absolute', left: 2, bottom: 2, zIndex: 2, flexDirection: 'row', gap: 2 }}>
                {i > 0 && <Pressable onPress={() => move(i, -1)} accessibilityLabel="Öne al" hitSlop={6} style={{ backgroundColor: '#000A', borderRadius: 10, paddingHorizontal: 6 }}><Text style={{ color: '#fff' }}>‹</Text></Pressable>}
                {i < uris.length - 1 && <Pressable onPress={() => move(i, 1)} accessibilityLabel="Arkaya al" hitSlop={6} style={{ backgroundColor: '#000A', borderRadius: 10, paddingHorizontal: 6 }}><Text style={{ color: '#fff' }}>›</Text></Pressable>}
              </View>
              <Image source={{ uri: u }} style={{ width: 84, height: 84, borderRadius: 10 }} contentFit="cover" />
              <Pressable onPress={() => setUris((x) => x.filter((y) => y !== u))} accessibilityRole="button" accessibilityLabel="Fotoğrafı kaldır" hitSlop={8}
                style={{ position: 'absolute', top: -6, right: -6, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={14} color={colors.onBrand} /></Pressable>
            </View>))}
          {uris.length < MAX_IMAGES && <Pressable onPress={addImages} accessibilityRole="button" accessibilityLabel="Fotoğraf ekle" style={{ width: 84, height: 84, borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}><Icon name="image" size={24} color={colors.brand} /></Pressable>}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button kind="ghost" title="Kamera" onPress={addCamera} disabled={uris.length >= MAX_IMAGES} />
          <Button kind="ghost" title="Kırparak ekle" onPress={addCropped} disabled={uris.length >= MAX_IMAGES} />
        </View>
        <TextInput value={place} onChangeText={setPlace} maxLength={60} placeholder="Yer adı (isteğe bağlı) — konum paylaşılmaz, yalnızca metin" placeholderTextColor={colors.sub} accessibilityLabel="Yer adı"
          style={{ backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink }} />
        <Text style={{ color: colors.ink, fontWeight: '700' }}>Kimler görebilir?</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>{([['everyone', 'Herkes'], ['followers', 'Yalnızca takipçiler']] as const).map(([k, l]) => <Button key={k} kind={vis === k ? 'primary' : 'ghost'} title={l} onPress={() => setVis(k)} />)}</View>
        <Pressable onPress={() => setCOff(!cOff)} accessibilityRole="checkbox" accessibilityState={{ checked: cOff }} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 40 }}><Text style={{ fontSize: 18 }}>{cOff ? '☑' : '☐'}</Text><Text style={{ color: colors.ink }}>Yorumları kapat</Text></Pressable>
        <TextInput value={tagName} onChangeText={setTagName} autoCapitalize="none" placeholder="Yazar etiketle (isteğe bağlı): kullanıcı adı" placeholderTextColor={colors.sub}
          style={{ backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink }} />
      </>}
      <Text style={{ color: colors.sub, fontSize: 12 }}>{body.length}/1500 · Günde en fazla 30 gönderi paylaşabilirsin.</Text>
      <Button title={busy ? 'Paylaşılıyor…' : 'Paylaş'} disabled={!body.trim() || busy} onPress={() => run(async () => { try { await send(); } catch (e) { Alert.alert('Paylaşılamadı', friendly(e)); } })} />
      {kind !== 'event' && <Button kind="ghost" title="Taslak olarak kaydet" disabled={!body.trim() || busy} onPress={() => run(async () => { try { await send(true); } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); } })} />}
      <Button kind="ghost" title="Taslaklarım" onPress={() => router.push('/post/drafts')} />
    </ScrollView>
  );
}
