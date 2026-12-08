import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorState, Field, H, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';
import { PHASE } from './index';

export default function ContestPage() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { userId } = useAuth(); const router = useRouter();
  const c = useAsync(() => v2.getContest(id), [id]);
  const res = useAsync(() => v2.contestResults(id), [id]);
  const mine = useAsync(() => v2.myVote(id), [id]);
  const entry = useAsync(() => v2.myEntry(id, userId!), [id, userId]);
  const books = useAsync(() => api.myBooks(userId!), [userId]);
  const role = useAsync(() => api.myRole(userId!), [userId]);
  const [pickBook, setPickBook] = useState<string | null>(null); const [stmt, setStmt] = useState(''); const [busy, run] = useBusy();
  const [score, setScore] = useState<Record<string, string>>({});
  if (c.error) return <ErrorState message={c.error} onRetry={c.reload} />;
  if (!c.data) return <Loading />;
  const k = c.data; const ph = v2.contestPhase(k); const staff = role.data === 'admin' || role.data === 'moderator';
  const reloadAll = () => Promise.all([c.reload(), res.reload(), mine.reload(), entry.reload()]);
  const act = (fn: () => Promise<unknown>, okMsg?: string) => run(async () => { try { await fn(); await reloadAll(); if (okMsg) Alert.alert(okMsg); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } });
  const eligible = (books.data ?? []).filter((b) => b.visibility === 'published' && b.chapter_count >= k.min_chapters && (!k.category_id || b.category_id === k.category_id));
  const shown = res.data ?? [];
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: colors.brand, fontWeight: '700', fontSize: 12 }}>{v2.CONTEST_KINDS[k.kind]} · {k.announced ? 'Sonuçlar açıklandı' : PHASE[ph]}</Text>
      <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 22, fontWeight: '800', marginTop: 2 }}>{k.title}</Text>
      {!!k.description && <Text style={{ color: colors.ink, marginTop: 8, lineHeight: 21 }}>{k.description}</Text>}
      <H>Takvim ve kurallar</H>
      <View style={{ backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 4 }}>
        <Text style={{ color: colors.ink }}>Başvurular: {dateTR(k.starts_at)} – {dateTR(k.entries_close_at)}</Text>
        <Text style={{ color: colors.ink }}>Oylama: {dateTR(k.entries_close_at)} – {dateTR(k.voting_ends_at)}</Text>
        <Text style={{ color: colors.ink }}>Katılım: yayımlanmış kitap, en az {k.min_chapters} yayımlı bölüm{k.category_id ? ', yarışma kategorisinde' : ''}.</Text>
        <Text style={{ color: colors.ink }}>Puanlama: %{100 - k.editor_weight} okuyucu oyu + %{k.editor_weight} editör değerlendirmesi.</Text>
        <Text style={{ color: colors.sub, fontSize: 13, lineHeight: 19, marginTop: 4 }}>Oy kuralları: her hesabın bu yarışmada tek oyu vardır (oylama bitene dek değiştirilebilir). Oy vermek için kitabı okumuş olmalısın; kendi veya ortak yazarı olduğun kitaba oy veremezsin. Oy sayıları sonuçlar açıklanana kadar gizlidir.</Text>
        {!!k.rules && <Text style={{ color: colors.ink, lineHeight: 20, marginTop: 6 }}>{k.rules}</Text>}
      </View>

      {ph === 'entries' && (<>
        <H>Başvuru</H>
        {entry.data ? <View><Text style={{ color: colors.brand, marginBottom: 8 }}>✓ Başvurun alındı.</Text><Button kind="ghost" title="Başvuruyu geri çek" disabled={busy} onPress={() => act(() => v2.withdrawEntry(entry.data!.id), 'Başvuru geri çekildi')} /></View> : (
          eligible.length ? <View>
            <Text style={{ color: colors.sub, marginBottom: 6 }}>Katılacak kitabını seç:</Text>
            {eligible.map((b) => <Pressable key={b.id} onPress={() => setPickBook(b.id)} style={{ padding: 12, borderRadius: 10, borderWidth: 1.5, borderColor: pickBook === b.id ? colors.brand : colors.line, backgroundColor: colors.card, marginBottom: 6 }}><Text style={{ color: colors.ink }}>{b.title}</Text></Pressable>)}
            <Field label="Kısa tanıtım (isteğe bağlı)" value={stmt} onChangeText={setStmt} maxLength={300} multiline />
            <Button title={busy ? 'Bekleyin…' : 'Yarışmaya başvur'} disabled={!pickBook || busy} onPress={() => act(() => v2.enterContest(id, pickBook!, userId!, stmt), 'Başvurun alındı')} />
          </View> : <Text style={{ color: colors.sub }}>Başvuru için koşulları sağlayan yayımlanmış bir kitabın yok.</Text>)}
      </>)}

      <H>{k.announced ? 'Sonuçlar' : ph === 'voting' ? 'Oylama' : 'Başvurular'}</H>
      {res.loading && !res.data ? <Text style={{ color: colors.sub }}>Yükleniyor…</Text> : shown.length === 0 ? <Text style={{ color: colors.sub }}>Henüz başvuru yok.</Text> : shown.map((e) => (
        <View key={e.entry_id} style={{ backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: e.rank === 1 && k.announced ? colors.accent : colors.line, padding: 12, marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Pressable onPress={() => router.push(`/book/${e.book_id}`)} style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: '700' }}>{e.rank ? `#${e.rank} ` : ''}{e.title}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>@{e.author}</Text></Pressable>
            {e.final_score !== null && <Text style={{ color: colors.brand, fontWeight: '800' }}>{e.final_score}</Text>}
          </View>
          {!!e.statement && <Text style={{ color: colors.ink, marginTop: 6 }}>{e.statement}</Text>}
          {e.votes !== null && <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>{e.votes} oy{e.editor_score !== null ? ` · editör puanı ${e.editor_score}` : ''}{e.editor_note ? ` — “${e.editor_note}”` : ''}</Text>}
          {ph === 'voting' && e.author_id !== userId && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <Button kind="ghost" title="Kitabı oku" onPress={() => router.push(`/book/${e.book_id}`)} />
              <Button title={mine.data === e.entry_id ? '✓ Oyun bu' : 'Oy ver'} disabled={busy || mine.data === e.entry_id} onPress={() => act(() => v2.castVote(e.entry_id), 'Oyun kaydedildi')} />
            </View>)}
          {staff && !k.announced && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
              <TextInput value={score[e.entry_id] ?? (e.editor_score !== null ? String(e.editor_score) : '')} onChangeText={(t) => setScore({ ...score, [e.entry_id]: t })} keyboardType="number-pad" placeholder="Editör puanı 0-100" placeholderTextColor={colors.sub}
                style={{ flex: 1, backgroundColor: colors.bg, borderRadius: 8, borderWidth: 1, borderColor: colors.line, padding: 8, color: colors.ink }} />
              <Button kind="ghost" title="Puanla" disabled={busy} onPress={() => { const n = parseInt(score[e.entry_id] ?? '', 10); if (isNaN(n) || n < 0 || n > 100) return Alert.alert('0 ile 100 arası bir puan girin'); act(() => v2.scoreEntry(e.entry_id, n, ''), 'Puan kaydedildi'); }} />
            </View>)}
        </View>))}
      {ph === 'voting' && !mine.data && <Text style={{ color: colors.sub, fontSize: 12 }}>Henüz oy kullanmadın.</Text>}
      {staff && ph === 'ended' && !k.announced && <Button title="Sonuçları açıkla" disabled={busy} onPress={() => Alert.alert('Sonuçlar açıklansın mı?', 'İlk üçteki yazarlara bildirim gider; puanlar kilitlenir.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Açıkla', onPress: () => act(() => v2.announceContest(id), 'Sonuçlar açıklandı') }])} />}
    </ScrollView>
  );
}
