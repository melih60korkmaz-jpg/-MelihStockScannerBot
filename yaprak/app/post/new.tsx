import React, { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../src/components/ui';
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
  const mine = useAsync(() => api.myBooks(userId!), [userId]);
  const [busy, run] = useBusy();
  const def = KINDS.find((x) => x.k === kind)!;
  const pub = (mine.data ?? []).filter((b) => b.visibility === 'published');
  async function send() {
    let event_at: string | null = null;
    if (kind === 'event') { const d = new Date(when.trim().replace(' ', 'T')); if (isNaN(+d)) throw new Error('Tarih biçimi: 2026-12-31 20:00'); event_at = d.toISOString(); }
    if (def.needsBook && !book) throw new Error('Bir kitap seçmelisin.');
    await v2.createPost(userId!, { kind, body, book_id: book, event_at });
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
      <Text style={{ color: colors.sub, fontSize: 12 }}>{body.length}/1500 · Günde en fazla 30 gönderi paylaşabilirsin.</Text>
      <Button title={busy ? 'Paylaşılıyor…' : 'Paylaş'} disabled={!body.trim() || busy} onPress={() => run(async () => { try { await send(); } catch (e) { Alert.alert('Paylaşılamadı', friendly(e)); } })} />
    </ScrollView>
  );
}
