import React, { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Button, Empty, ErrorState, Field, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as a3 from '../../src/lib/api3';
import { countWords } from '../../src/lib/format';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

const chip = (on: boolean) => ({ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: on ? colors.brand : colors.line, backgroundColor: on ? colors.brand : colors.card } as const);
const kindName = (k: string) => a3.ALT_KINDS.find((x) => x[0] === k)?.[1] ?? k;

/** Alternatif içerik: alternatif bölüm/final, silinmiş sahne, ek bölüm, yazar notu. Varsayılan özel; istenirse bonus olarak yayımlanır. */
export default function Alt() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { userId } = useAuth();
  const book = useAsync(() => api.getBook(id), [id]);
  const list = useAsync(() => a3.altContents(id), [id]);
  const chaps = useAsync(() => api.listChapters(id, false), [id]);
  const [d, setD] = useState<Partial<a3.AltContent> | null>(null); const [busy, setBusy] = useState(false);
  useFocusEffect(useCallback(() => { list.reload(); chaps.reload(); }, [])); // eslint-disable-line
  if (book.loading && !book.data) return <Loading />;
  if (!book.data || book.data.author_id !== userId) return <ErrorState message="Alternatif içerikleri yalnızca kitabın sahibi yönetir." />;
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (list.loading && !list.data) return <Loading />;
  const set = (p: Partial<a3.AltContent>) => setD((x) => ({ ...x, ...p }));
  async function save(bonusOk = false) {
    if (!d) return;
    if (d.is_bonus && !bonusOk && book.data!.visibility !== 'published') return Alert.alert('Önce kitabı yayımla', 'Bonus içerik okurlara kitap yayımlandığında görünür. Şimdilik özel kaydedebilirsin.');
    if (d.is_bonus && !bonusOk) return Alert.alert('Okurlara açılsın mı?', 'Bonus olarak işaretlenen içerik kitabın sayfasında herkese görünür. Özel kalması için anahtarı kapat.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Bonus olarak yayımla', onPress: () => save(true) }]);
    setBusy(true);
    try { await a3.saveAlt(id, d); setD(null); await list.reload(); } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); } finally { setBusy(false); }
  }
  function remove() { if (!d?.id) return; Alert.alert('Silinsin mi?', 'Bu işlem geri alınamaz.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: async () => { try { await a3.deleteAlt(d.id!); setD(null); await list.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); } } }]); }
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }}>
        <Text style={{ color: colors.sub, lineHeight: 19 }}>Alternatif bölümler, finaller, silinmiş sahneler ve ek bölümler burada özel kalır. İstersen birini “bonus içerik” olarak okurlara açabilirsin.</Text>
        <Button title="+ Yeni içerik" onPress={() => setD({ kind: 'alt_chapter', title: '', content: '', is_bonus: false })} />
        {!(list.data ?? []).length && <Empty text="Henüz içerik yok." />}
        {(list.data ?? []).map((a) => (
          <Pressable key={a.id} onPress={() => setD({ ...a })} accessibilityRole="button" style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 3 }}>
            <Text style={{ color: a.is_bonus ? colors.sageText : colors.blushText, fontSize: 12 }}>{kindName(a.kind)} · {a.is_bonus ? 'Bonus (okurlara açık)' : 'Özel'} · {countWords(a.content)} kelime</Text>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>{a.title}</Text>
            {!!a.content && <Text style={{ color: colors.sub }} numberOfLines={2}>{a.content}</Text>}
          </Pressable>))}
      </ScrollView>
      <Modal visible={!!d} animationType="slide" onRequestClose={() => setD(null)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingTop: 48, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
            <Text style={{ fontWeight: '800', fontSize: 18, color: colors.ink }}>{d?.id ? 'İçeriği düzenle' : 'Yeni içerik'}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{a3.ALT_KINDS.map(([k, l]) => <Pressable key={k} onPress={() => set({ kind: k })} style={chip(d?.kind === k)}><Text style={{ color: d?.kind === k ? colors.onBrand : colors.ink }}>{l}</Text></Pressable>)}</View>
            <Field label="Başlık" value={d?.title ?? ''} onChangeText={(t) => set({ title: t })} maxLength={160} />
            <TextInput value={d?.content ?? ''} onChangeText={(t) => set({ content: t })} multiline placeholder="Metin…" placeholderTextColor={colors.sub} style={{ minHeight: 260, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line, padding: 10, color: colors.ink, textAlignVertical: 'top', fontSize: 16, lineHeight: 24 }} />
            <Text style={{ color: colors.sub, fontSize: 12 }}>{countWords(d?.content ?? '')} kelime</Text>
            {!!(chaps.data ?? []).length && <><Text style={{ color: colors.sub, fontSize: 13 }}>Hangi bölümle ilgili? (isteğe bağlı)</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Pressable onPress={() => set({ related_chapter_id: null })} style={chip(!d?.related_chapter_id)}><Text style={{ color: !d?.related_chapter_id ? colors.onBrand : colors.ink }}>Yok</Text></Pressable>
                {(chaps.data ?? []).map((c) => <Pressable key={c.id} onPress={() => set({ related_chapter_id: c.id })} style={chip(d?.related_chapter_id === c.id)}><Text style={{ color: d?.related_chapter_id === c.id ? colors.onBrand : colors.ink }}>{c.position}. {c.title}</Text></Pressable>)}
              </View></>}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
              <Switch value={!!d?.is_bonus} onValueChange={(v) => set({ is_bonus: v })} />
              <Text style={{ flex: 1, color: colors.ink }}>Bonus içerik olarak okurlara aç</Text>
            </View>
            <Button title={busy ? 'Kaydediliyor…' : 'Kaydet'} disabled={busy} onPress={() => save()} />
            {!!d?.id && <Button kind="ghost" title="Sil" onPress={remove} />}
            <Button kind="ghost" title="Kapat" onPress={() => setD(null)} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
