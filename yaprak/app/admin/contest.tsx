import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Field } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';

/** Yönetici: yarışma oluşturur (yetki sunucuda RLS ile de denetlenir). */
export default function NewContest() {
  const { userId } = useAuth(); const router = useRouter(); const cats = useAsync(api.listCategories, []);
  const [kind, setKind] = useState('book_of_week'); const [title, setTitle] = useState(''); const [desc, setDesc] = useState(''); const [rules, setRules] = useState('');
  const [cat, setCat] = useState<number | null>(null); const [minCh, setMinCh] = useState('3'); const [w, setW] = useState('50'); const [entryDays, setEntryDays] = useState('7'); const [voteDays, setVoteDays] = useState('7');
  const [busy, run] = useBusy();
  const create = () => run(async () => {
    const e = parseInt(entryDays, 10), v = parseInt(voteDays, 10), m = parseInt(minCh, 10), ew = parseInt(w, 10);
    if (title.trim().length < 3) return void Alert.alert('Başlık en az 3 karakter olmalı');
    if ([e, v, m, ew].some((x) => isNaN(x)) || e < 1 || v < 0 || m < 1 || ew < 0 || ew > 100) return void Alert.alert('Geçersiz değer', 'Gün sayıları pozitif, editör ağırlığı 0-100 olmalı.');
    const now = Date.now(); const iso = (d: number) => new Date(now + d * 86400000).toISOString();
    try { await v2.createContest(userId!, { kind, title: title.trim(), description: desc, rules, category_id: cat, min_chapters: m, editor_weight: ew, starts_at: new Date(now - 60000).toISOString(), entries_close_at: iso(e), voting_ends_at: iso(e + Math.max(v, 1)) }); Alert.alert('Yarışma oluşturuldu'); router.back(); }
    catch (er) { Alert.alert('Oluşturulamadı', friendly(er)); }
  });
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: colors.ink, fontWeight: '700', marginBottom: 8 }}>Tür</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{Object.entries(v2.CONTEST_KINDS).map(([k, l]) => <Pressable key={k} onPress={() => setKind(k)} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, backgroundColor: kind === k ? colors.brand : colors.card, borderWidth: 1, borderColor: kind === k ? colors.brand : colors.line }}><Text style={{ color: kind === k ? colors.onBrand : colors.ink }}>{l}</Text></Pressable>)}</View>
      <Field label="Başlık" value={title} onChangeText={setTitle} maxLength={100} />
      <Field label="Açıklama" value={desc} onChangeText={setDesc} multiline maxLength={1000} />
      <Field label="Kurallar (herkese gösterilir)" value={rules} onChangeText={setRules} multiline maxLength={3000} />
      <Text style={{ color: colors.ink, fontWeight: '700', marginBottom: 8 }}>Kategori kısıtı (isteğe bağlı)</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{[{ id: null as number | null, name: 'Tümü' }, ...(cats.data ?? []).filter((c) => !c.parent_id)].map((c) => <Pressable key={String(c.id)} onPress={() => setCat(c.id)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 14, backgroundColor: cat === c.id ? colors.brand : colors.card, borderWidth: 1, borderColor: colors.line }}><Text style={{ color: cat === c.id ? colors.onBrand : colors.ink }}>{c.name}</Text></Pressable>)}</View>
      <Field label="En az yayımlı bölüm" value={minCh} onChangeText={setMinCh} keyboardType="number-pad" />
      <Field label="Editör değerlendirmesi ağırlığı (%0-100)" value={w} onChangeText={setW} keyboardType="number-pad" />
      <Field label="Başvuru süresi (gün)" value={entryDays} onChangeText={setEntryDays} keyboardType="number-pad" />
      <Field label="Oylama süresi (gün)" value={voteDays} onChangeText={setVoteDays} keyboardType="number-pad" />
      <Button title={busy ? 'Bekleyin…' : 'Yarışmayı başlat'} onPress={create} disabled={busy} />
    </ScrollView>
  );
}
