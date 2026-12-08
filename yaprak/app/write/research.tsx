import React, { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Button, Cover, Empty, ErrorState, Field, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import * as a3 from '../../src/lib/api3';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

const CATS = ['Genel', 'Karakter', 'Mekân', 'Tarih', 'Kültür', 'Bilim', 'Kaynak'];
const chip = (on: boolean) => ({ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: on ? colors.brand : colors.line, backgroundColor: on ? colors.brand : colors.card } as const);
type Draft = Partial<a3.ResearchNote> & { title: string; category: string; body: string };

export default function Research() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { userId } = useAuth();
  const book = useAsync(() => api.getBook(id), [id]);
  const notes = useAsync(() => a3.researchNotes(id), [id]);
  const chars = useAsync(() => v2.characters(id), [id]);
  const chaps = useAsync(() => api.listChapters(id, false), [id]);
  const [cat, setCat] = useState<string | null>(null); const [d, setD] = useState<Draft | null>(null); const [busy, setBusy] = useState(false);
  useFocusEffect(useCallback(() => { notes.reload(); chars.reload(); chaps.reload(); }, [])); // eslint-disable-line
  if (book.loading && !book.data) return <Loading />;
  if (!book.data || book.data.author_id !== userId) return <ErrorState message="Araştırma defterini yalnızca kitabın sahibi görür." />;
  if (notes.error) return <ErrorState message={notes.error} onRetry={notes.reload} />;
  if (notes.loading && !notes.data) return <Loading />;
  const all = notes.data ?? []; const cats = Array.from(new Set([...CATS.filter((c) => all.some((n) => n.category === c)), ...all.map((n) => n.category)]));
  const shown = cat ? all.filter((n) => n.category === cat) : all;
  const set = (p: Partial<Draft>) => setD((x) => (x ? { ...x, ...p } : x));
  const toggle = (k: 'character_ids' | 'chapter_ids', v: string) => setD((x) => (x ? { ...x, [k]: (x[k] ?? []).includes(v) ? (x[k] ?? []).filter((y) => y !== v) : [...(x[k] ?? []), v] } : x));
  async function pickImage() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 }); if (r.canceled) return;
    try { set({ image_url: await api.uploadImage('chapter-images', userId!, r.assets[0].uri) }); } catch (e) { Alert.alert('Görsel yüklenemedi', friendly(e)); }
  }
  async function save() { if (!d) return; setBusy(true); try { await a3.saveResearchNote(id, d); setD(null); await notes.reload(); } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); } finally { setBusy(false); } }
  function remove() { if (!d?.id) return; Alert.alert('Not silinsin mi?', 'Bu işlem geri alınamaz.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: async () => { try { await a3.deleteResearchNote(d.id!); setD(null); await notes.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); } } }]); }
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }}>
        <Text style={{ color: colors.sub, lineHeight: 19 }}>Araştırma notların, kaynak bağlantıların ve görsellerin burada durur. Notlar karakterlere ve bölümlere bağlanabilir. Yalnızca sen görürsün.</Text>
        <Button title="+ Not ekle" onPress={() => setD({ title: '', category: cat ?? 'Genel', body: '', character_ids: [], chapter_ids: [], world_ids: [] })} />
        {!!cats.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <Pressable onPress={() => setCat(null)} style={chip(!cat)}><Text style={{ color: !cat ? colors.onBrand : colors.ink }}>Tümü ({all.length})</Text></Pressable>
          {cats.map((c) => <Pressable key={c} onPress={() => setCat(cat === c ? null : c)} style={chip(cat === c)}><Text style={{ color: cat === c ? colors.onBrand : colors.ink }}>{c}</Text></Pressable>)}
        </ScrollView>}
        {!shown.length && <Empty text="Henüz not yok." />}
        {shown.map((n) => (
          <Pressable key={n.id} onPress={() => setD({ ...n })} accessibilityRole="button" style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 4, flexDirection: 'row' }}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: colors.brand, fontSize: 12 }}>{n.category}</Text>
              <Text style={{ color: colors.ink, fontWeight: '700' }}>{n.title}</Text>
              {!!n.body && <Text style={{ color: colors.sub }} numberOfLines={3}>{n.body}</Text>}
              {(!!n.character_ids.length || !!n.chapter_ids.length) && <Text style={{ color: colors.sub, fontSize: 12 }}>{n.character_ids.length ? `${n.character_ids.length} karakter` : ''}{n.character_ids.length && n.chapter_ids.length ? ' · ' : ''}{n.chapter_ids.length ? `${n.chapter_ids.length} bölüm` : ''} bağlı</Text>}
              {!!n.source_url && <Text style={{ color: colors.brand, fontSize: 12 }} numberOfLines={1} onPress={() => Linking.openURL(n.source_url!).catch(() => {})}>🔗 {n.source_url}</Text>}
            </View>
            {!!n.image_url && <Cover url={n.image_url} title={n.title} w={48} />}
          </Pressable>))}
      </ScrollView>
      <Modal visible={!!d} animationType="slide" onRequestClose={() => setD(null)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingTop: 48, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
            <Text style={{ fontWeight: '800', fontSize: 18, color: colors.ink }}>{d?.id ? 'Notu düzenle' : 'Yeni not'}</Text>
            <Field label="Başlık" value={d?.title ?? ''} onChangeText={(t) => set({ title: t })} maxLength={160} />
            <Text style={{ color: colors.sub, fontSize: 13 }}>Kategori</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{CATS.map((c) => <Pressable key={c} onPress={() => set({ category: c })} style={chip(d?.category === c)}><Text style={{ color: d?.category === c ? colors.onBrand : colors.ink }}>{c}</Text></Pressable>)}</View>
            <Text style={{ color: colors.sub, fontSize: 13 }}>Not</Text>
            <TextInput value={d?.body ?? ''} onChangeText={(t) => set({ body: t })} multiline maxLength={20000} placeholder="Araştırma notun…" placeholderTextColor={colors.sub} style={{ minHeight: 140, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line, padding: 10, color: colors.ink, textAlignVertical: 'top' }} />
            <Field label="Kaynak bağlantısı (https://…)" value={d?.source_url ?? ''} onChangeText={(t) => set({ source_url: t })} autoCapitalize="none" keyboardType="url" maxLength={500} />
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Button kind="ghost" title={d?.image_url ? 'Görseli değiştir' : '+ Görsel ekle'} onPress={pickImage} />
              {!!d?.image_url && <Pressable onPress={() => set({ image_url: null })}><Text style={{ color: colors.danger }}>Görseli kaldır</Text></Pressable>}
            </View>
            {!!d?.image_url && <Cover url={d.image_url} title={d.title} w={90} />}
            {!!(chars.data ?? []).length && <><Text style={{ color: colors.sub, fontSize: 13 }}>İlgili karakterler</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{(chars.data ?? []).map((c) => { const on = d?.character_ids?.includes(c.id); return <Pressable key={c.id} onPress={() => toggle('character_ids', c.id)} style={chip(!!on)}><Text style={{ color: on ? colors.onBrand : colors.ink }}>{c.name}</Text></Pressable>; })}</View></>}
            {!!(chaps.data ?? []).length && <><Text style={{ color: colors.sub, fontSize: 13 }}>İlgili bölümler</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{(chaps.data ?? []).map((c) => { const on = d?.chapter_ids?.includes(c.id); return <Pressable key={c.id} onPress={() => toggle('chapter_ids', c.id)} style={chip(!!on)}><Text style={{ color: on ? colors.onBrand : colors.ink }}>{c.position}. {c.title}</Text></Pressable>; })}</View></>}
            <Button title={busy ? 'Kaydediliyor…' : 'Kaydet'} disabled={busy} onPress={save} />
            {!!d?.id && <Button kind="ghost" title="Sil" onPress={remove} />}
            <Button kind="ghost" title="Kapat" onPress={() => setD(null)} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
