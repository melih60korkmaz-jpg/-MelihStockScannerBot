import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, ErrorState, H, Loading } from '../../src/components/ui';
import { Chip } from '../../src/components/kit';
import * as api from '../../src/lib/api';
import * as a3 from '../../src/lib/api3';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';

const inp = { backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink } as const;

// Dünya ve mekân oluşturucu: her kayıt varsayılan olarak GİZLİDİR; yazar "okura göster" derse kitap sayfasında yayımlanır.
export default function World() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const book = useAsync(() => api.getBook(id), [id]);
  const list = useAsync(() => a3.worldEntries(id), [id]);
  const [f, setF] = useState<Partial<a3.WorldEntry>>({ kind: 'place', is_public: false });
  const [busy, run] = useBusy();
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (book.loading && !book.data) return <Loading />;
  if (book.error || !book.data) return <ErrorState message={book.error ?? 'Kitap bulunamadı'} onRetry={book.reload} />;
  if (book.data.author_id !== userId) return <ErrorState message="Dünyayı yalnızca kitabın sahibi düzenler." />;
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  const items = list.data ?? [];
  const reset = () => setF({ kind: 'place', is_public: false });
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: colors.sub, lineHeight: 20 }}>Şehirlerini, ülkelerini, kurallarını ve kültürlerini burada topla. Kayıtlar yalnızca sana görünür; “Okura göster”i açtığın kayıtlar kitap sayfasında yayımlanır.</Text>
        <H>{f.id ? 'Kaydı düzenle' : 'Yeni kayıt'}</H>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {a3.WORLD_KINDS.map((k) => <Chip key={k.k} label={k.label} on={f.kind === k.k} onPress={() => setF((p) => ({ ...p, kind: k.k }))} />)}
        </View>
        <TextInput style={inp} placeholder="Ad" placeholderTextColor={colors.sub} maxLength={80} value={f.name ?? ''} onChangeText={(t) => setF((p) => ({ ...p, name: t }))} accessibilityLabel="Kayıt adı" />
        <TextInput style={[inp, { minHeight: 100, textAlignVertical: 'top' }]} placeholder="Açıklama" placeholderTextColor={colors.sub} maxLength={4000} multiline value={f.description ?? ''} onChangeText={(t) => setF((p) => ({ ...p, description: t }))} accessibilityLabel="Kayıt açıklaması" />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: colors.ink }}>Okura göster</Text>
          <Switch value={!!f.is_public} onValueChange={(v) => setF((p) => ({ ...p, is_public: v }))} accessibilityLabel="Okura göster" />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button style={{ flex: 1 }} title={f.id ? 'Güncelle' : 'Ekle'} disabled={!(f.name ?? '').trim() || busy} onPress={() => run(() => guard(async () => { await a3.saveWorldEntry(id, f); reset(); await list.reload(); }))} />
          {!!f.id && <Button kind="ghost" title="Vazgeç" onPress={reset} />}
        </View>
        <H>Kayıtlar</H>
        {!items.length && <Text style={{ color: colors.sub }}>Henüz kayıt yok.</Text>}
        {a3.WORLD_KINDS.map((k) => {
          const rows = items.filter((e) => e.kind === k.k); if (!rows.length) return null;
          return <View key={k.k} style={{ gap: 6 }}>
            <Text style={{ color: colors.brand, fontWeight: '800', marginTop: 6 }}>{k.label}</Text>
            {rows.map((e) => (
              <View key={e.id} style={{ backgroundColor: colors.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.line, gap: 4 }}>
                <Text style={{ color: colors.ink, fontWeight: '700' }}>{e.name}</Text>
                <Text style={{ color: e.is_public ? colors.brand : colors.sub, fontSize: 12 }}>{e.is_public ? 'Okura gösteriliyor' : 'Yalnızca sen görürsün'}</Text>
                {!!e.description && <Text style={{ color: colors.sub }} numberOfLines={3}>{e.description}</Text>}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button kind="ghost" title="Düzenle" onPress={() => setF(e)} />
                  <Button kind="ghost" title="Sil" onPress={() => Alert.alert('Kayıt silinsin mi?', e.name, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: () => guard(async () => { await a3.deleteWorldEntry(e.id); await list.reload(); }) }])} />
                </View>
              </View>))}
          </View>;
        })}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
