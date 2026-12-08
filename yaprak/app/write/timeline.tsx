import React, { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Button, Empty, ErrorState, Field, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import * as a3 from '../../src/lib/api3';
import { characterPath, findConflicts, fmtMin, parseHM, sortEvents } from '../../src/lib/timeline';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

const chip = (on: boolean) => ({ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: on ? colors.brand : colors.line, backgroundColor: on ? colors.brand : colors.card } as const);
type Draft = { id?: string; title: string; story_date: string; day: string; start: string; end: string; place: string; description: string; chars: string[]; after: string | null };
const blank: Draft = { title: '', story_date: '', day: '1', start: '', end: '', place: '', description: '', chars: [], after: null };

export default function Timeline() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { userId } = useAuth();
  const book = useAsync(() => api.getBook(id), [id]);
  const ev = useAsync(() => a3.timelineEvents(id), [id]);
  const chars = useAsync(() => v2.characters(id), [id]);
  const [d, setD] = useState<Draft | null>(null); const [busy, setBusy] = useState(false); const [who, setWho] = useState<string | null>(null);
  useFocusEffect(useCallback(() => { ev.reload(); chars.reload(); }, [])); // eslint-disable-line
  if (book.loading && !book.data) return <Loading />;
  if (!book.data || book.data.author_id !== userId) return <ErrorState message="Zaman çizelgesini yalnızca kitabın sahibi görür." />;
  if (ev.error) return <ErrorState message={ev.error} onRetry={ev.reload} />;
  if (ev.loading && !ev.data) return <Loading />;
  const list = sortEvents(ev.data ?? []); const cs = chars.data ?? []; const name = (cid: string) => cs.find((c) => c.id === cid)?.name ?? 'Silinmiş karakter';
  const conflicts = findConflicts(list);
  const shown = who ? characterPath(list, who) : list;
  async function save() {
    if (!d) return;
    const s = parseHM(d.start), e = parseHM(d.end), day = parseInt(d.day, 10);
    if (!d.title.trim()) return Alert.alert('Olay adı gerekli');
    if (s === undefined || e === undefined) return Alert.alert('Saat biçimi', 'SS:DD şeklinde yaz (ör. 14:30) ya da boş bırak.');
    if (Number.isNaN(day)) return Alert.alert('Gün numarası', 'Gün numarası bir sayı olmalı (ör. 1).');
    setBusy(true);
    try { await a3.saveTimelineEvent(id, { id: d.id, title: d.title, story_date: d.story_date, day_index: day, start_min: s, end_min: e, place: d.place, description: d.description, character_ids: d.chars, after_id: d.after }); setD(null); await ev.reload(); }
    catch (er) { Alert.alert('Kaydedilemedi', friendly(er)); } finally { setBusy(false); }
  }
  function remove() { if (!d?.id) return; Alert.alert('Olay silinsin mi?', 'Bu işlem geri alınamaz.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: async () => { try { await a3.deleteTimelineEvent(d.id!); setD(null); await ev.reload(); } catch (er) { Alert.alert('Hata', friendly(er)); } } }]); }
  const set = (p: Partial<Draft>) => setD((x) => (x ? { ...x, ...p } : x));
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }}>
        <Text style={{ color: colors.sub, lineHeight: 19 }}>Romanın olaylarını kurgudaki zamana göre sırala. Gün numarası sıralamayı belirler; saat ve mekân girersen karakterlerin çelişen yerlerde görünüp görünmediğine bakılır. Bu liste yalnızca sana görünür.</Text>
        <Button title="+ Olay ekle" onPress={() => setD({ ...blank, day: String((list.at(-1)?.day_index ?? 0) + 1) })} />
        {!!cs.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <Pressable onPress={() => setWho(null)} style={chip(!who)}><Text style={{ color: !who ? colors.onBrand : colors.ink }}>Tüm olaylar</Text></Pressable>
          {cs.map((c) => <Pressable key={c.id} onPress={() => setWho(who === c.id ? null : c.id)} style={chip(who === c.id)}><Text style={{ color: who === c.id ? colors.onBrand : colors.ink }}>{c.name}</Text></Pressable>)}
        </ScrollView>}
        {!!conflicts.length && <View style={{ backgroundColor: colors.blushTint, borderRadius: 12, padding: 12, gap: 6, borderWidth: 1, borderColor: colors.blush }}>
          <Text style={{ color: colors.ink, fontWeight: '800' }}>İnceleme önerileri ({conflicts.length})</Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>Bunlar otomatik tahmindir, kesin hata değildir; hikâyeni sen bilirsin.</Text>
          {conflicts.slice(0, 12).map((c, i) => <Text key={i} style={{ color: colors.ink, fontSize: 13, lineHeight: 18 }}>{c.characterId ? `${name(c.characterId)}: ` : ''}{c.note} ({c.a.title} ve {c.b.title})</Text>)}
        </View>}
        {!list.length && <Empty text="Henüz olay yok. İlk olayı ekle." />}
        {shown.map((e) => (
          <Pressable key={e.id} onPress={() => setD({ id: e.id, title: e.title, story_date: e.story_date, day: String(e.day_index), start: fmtMin(e.start_min), end: fmtMin(e.end_min), place: e.place, description: e.description, chars: e.character_ids, after: e.after_id })}
            accessibilityRole="button" style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 3, borderLeftWidth: 4, borderLeftColor: colors.brand }}>
            <Text style={{ color: colors.sub, fontSize: 12 }}>{e.story_date || `Gün ${e.day_index}`}{e.start_min != null ? ` · ${fmtMin(e.start_min)}${e.end_min != null ? `–${fmtMin(e.end_min)}` : ''}` : ''}{e.place ? ` · ${e.place}` : ''}</Text>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>{e.title}</Text>
            {!!e.character_ids.length && <Text style={{ color: colors.brand, fontSize: 12 }}>{e.character_ids.map(name).join(', ')}</Text>}
            {!!e.after_id && <Text style={{ color: colors.sub, fontSize: 12 }}>Önceki olay: “{list.find((x) => x.id === e.after_id)?.title ?? 'silinmiş olay'}” olayından sonra</Text>}
            {!!e.description && <Text style={{ color: colors.sub, fontSize: 13 }} numberOfLines={3}>{e.description}</Text>}
          </Pressable>))}
      </ScrollView>
      <Modal visible={!!d} animationType="slide" onRequestClose={() => setD(null)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingTop: 48, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
            <Text style={{ fontWeight: '800', fontSize: 18, color: colors.ink }}>{d?.id ? 'Olayı düzenle' : 'Yeni olay'}</Text>
            <Field label="Olay adı" value={d?.title ?? ''} onChangeText={(t) => set({ title: t })} maxLength={160} />
            <Field label="Kurgudaki tarih (serbest, ör. 12 Mart 1890)" value={d?.story_date ?? ''} onChangeText={(t) => set({ story_date: t })} maxLength={60} />
            <Field label="Gün numarası (sıralama için)" value={d?.day ?? ''} onChangeText={(t) => set({ day: t.replace(/[^0-9-]/g, '') })} keyboardType="numbers-and-punctuation" />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Field label="Başlangıç (SS:DD)" value={d?.start ?? ''} onChangeText={(t) => set({ start: t })} keyboardType="numbers-and-punctuation" maxLength={5} /></View>
              <View style={{ flex: 1 }}><Field label="Bitiş (SS:DD)" value={d?.end ?? ''} onChangeText={(t) => set({ end: t })} keyboardType="numbers-and-punctuation" maxLength={5} /></View>
            </View>
            <Field label="Mekân" value={d?.place ?? ''} onChangeText={(t) => set({ place: t })} maxLength={120} />
            <Text style={{ color: colors.sub, fontSize: 13 }}>İlgili karakterler</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {cs.length === 0 && <Text style={{ color: colors.sub }}>Önce karakter ekle.</Text>}
              {cs.map((c) => { const on = d?.chars.includes(c.id); return <Pressable key={c.id} onPress={() => set({ chars: on ? d!.chars.filter((x) => x !== c.id) : [...(d?.chars ?? []), c.id] })} style={chip(!!on)}><Text style={{ color: on ? colors.onBrand : colors.ink }}>{c.name}</Text></Pressable>; })}
            </View>
            <Text style={{ color: colors.sub, fontSize: 13 }}>Hangi olaydan sonra? (isteğe bağlı)</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Pressable onPress={() => set({ after: null })} style={chip(!d?.after)}><Text style={{ color: !d?.after ? colors.onBrand : colors.ink }}>Yok</Text></Pressable>
              {list.filter((x) => x.id !== d?.id).map((x) => <Pressable key={x.id} onPress={() => set({ after: x.id })} style={chip(d?.after === x.id)}><Text style={{ color: d?.after === x.id ? colors.onBrand : colors.ink }} numberOfLines={1}>{x.title}</Text></Pressable>)}
            </View>
            <Text style={{ color: colors.sub, fontSize: 13 }}>Açıklama</Text>
            <TextInput value={d?.description ?? ''} onChangeText={(t) => set({ description: t })} multiline maxLength={4000} placeholder="Ne oldu?" placeholderTextColor={colors.sub} style={{ minHeight: 90, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line, padding: 10, color: colors.ink, textAlignVertical: 'top' }} />
            <Button title={busy ? 'Kaydediliyor…' : 'Kaydet'} disabled={busy} onPress={save} />
            {!!d?.id && <Button kind="ghost" title="Sil" onPress={remove} />}
            <Button kind="ghost" title="Kapat" onPress={() => setD(null)} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
