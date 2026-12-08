import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Button, Cover, ErrorState, H, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as a3 from '../../src/lib/api3';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';

const inp = { backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink } as const;

// Seri yönetimi: seri oluştur/düzenle, kitapları seriye ata ve yayın sırasını belirle.
export default function SeriesManager() {
  const { userId } = useAuth(); const router = useRouter();
  const series = useAsync(() => a3.mySeries(userId!), [userId]);
  const books = useAsync(() => api.myBooks(userId!), [userId]);
  const [f, setF] = useState<Partial<a3.Series>>({}); const [sel, setSel] = useState<string | null>(null);
  const [busy, run] = useBusy();
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (series.error) return <ErrorState message={series.error} onRetry={series.reload} />;
  if ((series.loading && !series.data) || (books.loading && !books.data)) return <Loading />;
  const all = series.data ?? []; const mine = books.data ?? [];
  const cur = all.find((s) => s.id === sel) ?? null;
  const inSeries = cur ? mine.filter((b) => b.series_id === cur.id).sort((a, b) => (a.series_order ?? 99) - (b.series_order ?? 99)) : [];
  const free = mine.filter((b) => !b.series_id);
  async function pickCover() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [2, 3], quality: 0.7 });
    if (r.canceled) return;
    await guard(async () => { const url = await api.uploadImage('covers', userId!, r.assets[0].uri); setF((p) => ({ ...p, cover_url: url })); });
  }
  const assign = (bookId: string, seriesId: string | null, order: number | null) => run(() => guard(async () => {
    await api.updateRow('books', bookId, { series_id: seriesId, series_order: order }); await books.reload();
  }));
  const reorder = (i: number, d: -1 | 1) => run(() => guard(async () => {
    const a = inSeries[i], b = inSeries[i + d]; if (!a || !b) return;
    // Tekil sıra kısıtı olmadığı için iki kitabın sırası doğrudan takas edilir
    const oa = a.series_order ?? i + 1, ob = b.series_order ?? i + d + 1;
    await api.updateRow('books', a.id, { series_order: ob === oa ? ob + d : ob }); await api.updateRow('books', b.id, { series_order: oa }); await books.reload();
  }));
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <H>{f.id ? 'Seriyi düzenle' : 'Yeni seri'}</H>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Cover url={f.cover_url ?? null} title={f.title || 'Seri'} w={90} h={130} />
          <Button kind="ghost" title="Seri kapağı yükle" onPress={pickCover} />
        </View>
        <TextInput style={inp} placeholder="Seri adı (örn. Karanlık Şehir)" placeholderTextColor={colors.sub} maxLength={120} value={f.title ?? ''} onChangeText={(t) => setF((p) => ({ ...p, title: t }))} accessibilityLabel="Seri adı" />
        <TextInput style={[inp, { minHeight: 80, textAlignVertical: 'top' }]} placeholder="Seri açıklaması" placeholderTextColor={colors.sub} maxLength={2000} multiline value={f.description ?? ''} onChangeText={(t) => setF((p) => ({ ...p, description: t }))} accessibilityLabel="Seri açıklaması" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button style={{ flex: 1 }} title={f.id ? 'Güncelle' : 'Seri oluştur'} disabled={!(f.title ?? '').trim() || busy} onPress={() => run(() => guard(async () => {
            const sid = await a3.saveSeries(userId!, { id: f.id, title: f.title ?? '', description: f.description ?? '', cover_url: f.cover_url }); setF({}); setSel(sid); await series.reload(); }))} />
          {!!f.id && <Button kind="ghost" title="Vazgeç" onPress={() => setF({})} />}
        </View>
        <H>Serilerim</H>
        {!all.length && <Text style={{ color: colors.sub }}>Henüz seri yok. Birbirine bağlı kitaplarını bir seride topla.</Text>}
        {all.map((s) => (
          <Pressable key={s.id} onPress={() => setSel(sel === s.id ? null : s.id)} accessibilityRole="button" style={{ backgroundColor: colors.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: sel === s.id ? colors.brand : colors.line }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>{s.title}</Text>
            <Text style={{ color: colors.sub, fontSize: 12 }}>{mine.filter((b) => b.series_id === s.id).length} kitap</Text>
          </Pressable>))}
        {cur && <View style={{ gap: 8 }}>
          <H>{cur.title}</H>
          <Button kind="ghost" icon="network" title="Seri dünyası (karakter, mekân, olaylar)" onPress={() => router.push({ pathname: '/write/seriesworld', params: { id: cur.id } })} />
          {inSeries.map((b, i) => (
            <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 6 }}>
              <Text style={{ flex: 1, color: colors.ink }}>Kitap {i + 1} · {b.title}{b.visibility !== 'published' ? ' (taslak)' : ''}</Text>
              <Button kind="ghost" icon="up" title="" disabled={i === 0 || busy} onPress={() => reorder(i, -1)} />
              <Button kind="ghost" icon="down" title="" disabled={i === inSeries.length - 1 || busy} onPress={() => reorder(i, 1)} />
              <Button kind="ghost" title="Çıkar" disabled={busy} onPress={() => assign(b.id, null, null)} />
            </View>))}
          {!inSeries.length && <Text style={{ color: colors.sub }}>Bu seride henüz kitap yok.</Text>}
          {free.length > 0 && <><Text style={{ color: colors.ink, fontWeight: '700' }}>Seriye kitap ekle</Text>
            {free.map((b) => <Button key={b.id} kind="ghost" title={`+ ${b.title}`} disabled={busy} onPress={() => assign(b.id, cur.id, inSeries.length + 1)} />)}</>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button kind="ghost" title="Düzenle" onPress={() => setF(cur)} />
            <Button kind="ghost" title="Seri sayfası" onPress={() => router.push(`/series/${cur.id}`)} />
            <Button kind="ghost" title="Seriyi sil" onPress={() => Alert.alert('Seri silinsin mi?', 'Kitaplar silinmez, yalnızca seriden çıkarılır.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: () => guard(async () => { await a3.deleteSeries(cur.id); setSel(null); await series.reload(); await books.reload(); }) }])} />
          </View>
        </View>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
