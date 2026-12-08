import React, { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, ErrorState, H, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import * as a3 from '../../src/lib/api3';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';

const inp = { backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink } as const;

export default function Characters() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const book = useAsync(() => api.getBook(id), [id]);
  const chars = useAsync(() => v2.characters(id), [id]);
  const priv = useAsync(() => a3.characterPrivate(id), [id]);
  const rels = useAsync(() => v2.relations(id), [id]);
  const [f, setF] = useState<Partial<v2.Character> & { fears?: string; secrets?: string }>({});
  const [ra, setRa] = useState<string | null>(null); const [rb, setRb] = useState<string | null>(null); const [rl, setRl] = useState('');
  const [busy, run] = useBusy();
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (book.loading && !book.data) return <Loading />;
  if (book.error || !book.data) return <ErrorState message={book.error ?? 'Kitap bulunamadı'} onRetry={book.reload} />;
  if (book.data.author_id !== userId) return <ErrorState message="Karakterleri yalnızca kitabın sahibi düzenler." />;
  const cs = chars.data ?? []; const name = (cid: string) => cs.find((c) => c.id === cid)?.name ?? '?';
  const set = (k: keyof v2.Character | 'fears' | 'secrets') => (t: string) => setF((p) => ({ ...p, [k]: t }));
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: colors.sub, lineHeight: 20 }}>Karakterler kitap sayfasında okurlara gösterilir. “Görünür olduğu bölüm” doldurulursa okur o bölüme gelene kadar karakteri görmez (spoiler korunur).</Text>
      <H>{f.id ? 'Karakteri düzenle' : 'Yeni karakter'}</H>
      <TextInput style={inp} placeholder="Ad" placeholderTextColor={colors.sub} maxLength={60} value={f.name ?? ''} onChangeText={set('name')} />
      <TextInput style={inp} placeholder="Rol (örn. kahraman, düşman)" placeholderTextColor={colors.sub} maxLength={60} value={f.role ?? ''} onChangeText={set('role')} />
      <TextInput style={inp} placeholder="Yaş" placeholderTextColor={colors.sub} maxLength={20} value={f.age ?? ''} onChangeText={set('age')} />
      <TextInput style={inp} placeholder="Fiziksel özellikler" placeholderTextColor={colors.sub} maxLength={500} multiline value={f.appearance ?? ''} onChangeText={set('appearance')} accessibilityLabel="Fiziksel özellikler" />
      <TextInput style={inp} placeholder="Kişilik" placeholderTextColor={colors.sub} maxLength={500} multiline value={f.personality ?? ''} onChangeText={set('personality')} accessibilityLabel="Kişilik" />
      <TextInput style={inp} placeholder="Hedefleri" placeholderTextColor={colors.sub} maxLength={500} multiline value={f.goals ?? ''} onChangeText={set('goals')} accessibilityLabel="Hedefleri" />
      <TextInput style={inp} placeholder="Özellikler" placeholderTextColor={colors.sub} maxLength={300} multiline value={f.traits ?? ''} onChangeText={set('traits')} />
      <TextInput style={[inp, { minHeight: 80 }]} placeholder="Geçmiş hikâyesi" placeholderTextColor={colors.sub} maxLength={1500} multiline value={f.backstory ?? ''} onChangeText={set('backstory')} />
      <TextInput style={inp} placeholder="Görünür olduğu bölüm no (boş = hep görünür)" placeholderTextColor={colors.sub} keyboardType="number-pad" maxLength={4}
        value={f.reveal_position != null ? String(f.reveal_position) : ''} onChangeText={(t) => setF((p) => ({ ...p, reveal_position: t ? Number(t.replace(/\D/g, '')) || null : null }))} />
      <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>Aşağıdaki iki alan yalnızca sana görünür; okurlara asla gösterilmez.</Text>
      <TextInput style={inp} placeholder="Korkuları (özel)" placeholderTextColor={colors.sub} maxLength={500} multiline value={f.fears ?? ''} onChangeText={set('fears')} accessibilityLabel="Korkuları" />
      <TextInput style={[inp, { minHeight: 60 }]} placeholder="Sırları (özel)" placeholderTextColor={colors.sub} maxLength={2000} multiline value={f.secrets ?? ''} onChangeText={set('secrets')} accessibilityLabel="Sırları" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button style={{ flex: 1 }} title={f.id ? 'Güncelle' : 'Ekle'} disabled={!(f.name ?? '').trim() || busy} onPress={() => run(() => guard(async () => { await a3.saveCharacterFull(id, { ...f, name: f.name ?? '' }); setF({}); await Promise.all([chars.reload(), priv.reload()]); }))} />
        {!!f.id && <Button kind="ghost" title="Vazgeç" onPress={() => setF({})} />}
      </View>
      <H>Karakterler</H>
      {!cs.length && <Text style={{ color: colors.sub }}>Henüz karakter yok.</Text>}
      {cs.map((c) => (
        <View key={c.id} style={{ backgroundColor: colors.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.line, gap: 4 }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{c.name}{c.role ? ` · ${c.role}` : ''}</Text>
          {!!c.reveal_position && <Text style={{ color: colors.sub, fontSize: 12 }}>{c.reveal_position}. bölümde görünür</Text>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button kind="ghost" title="Düzenle" onPress={() => { const p = (priv.data ?? []).find((x) => x.character_id === c.id); setF({ ...c, fears: p?.fears ?? '', secrets: p?.secrets ?? '' }); }} />
            <Button kind="ghost" title="Sil" onPress={() => Alert.alert('Karakter silinsin mi?', c.name, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: () => guard(async () => { await v2.deleteCharacter(c.id); await Promise.all([chars.reload(), rels.reload()]); }) }])} />
          </View>
        </View>))}
      {cs.length > 1 && <>
        <H>İlişki ekle</H>
        <Text style={{ color: colors.ink }}>Birinci karakter:</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{cs.map((c) => <Button key={c.id} kind={ra === c.id ? 'primary' : 'ghost'} title={c.name} onPress={() => setRa(c.id)} />)}</View>
        <Text style={{ color: colors.ink }}>İkinci karakter:</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{cs.map((c) => <Button key={c.id} kind={rb === c.id ? 'primary' : 'ghost'} title={c.name} onPress={() => setRb(c.id)} />)}</View>
        <TextInput style={inp} placeholder="İlişki (örn. kardeşi, rakibi)" placeholderTextColor={colors.sub} maxLength={60} value={rl} onChangeText={setRl} />
        <Button title="İlişkiyi ekle" disabled={!ra || !rb || ra === rb || !rl.trim() || busy} onPress={() => run(() => guard(async () => { await v2.addRelation(id, ra!, rb!, rl); setRl(''); await rels.reload(); }))} />
      </>}
      {!!rels.data?.length && <H>İlişkiler</H>}
      {(rels.data ?? []).map((r) => (
        <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, color: colors.ink }}>{name(r.a_id)} — {r.label} — {name(r.b_id)}</Text>
          <Button kind="ghost" title="Sil" onPress={() => guard(async () => { await v2.deleteRelation(r.id); await rels.reload(); })} />
        </View>))}
    </ScrollView>
  );
}
