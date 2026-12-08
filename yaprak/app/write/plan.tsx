import React, { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, ErrorState, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as a3 from '../../src/lib/api3';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

// Hikâye planlayıcı: tüm alanlar isteğe bağlıdır; yalnızca yazar görür, okura asla gösterilmez.
export default function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const book = useAsync(() => api.getBook(id), [id]);
  const plan = useAsync(() => a3.getPlan(id), [id]);
  const [f, setF] = useState<Partial<a3.Plan>>({}); const [dirty, setDirty] = useState(false);
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle'); const [saved, setSaved] = useState(false);
  const loaded = useRef(false); const latest = useRef(f); latest.current = f;
  useEffect(() => { if (!plan.loading && !loaded.current) { loaded.current = true; setF(plan.data ?? {}); } }, [plan.loading, plan.data]);
  const save = async () => {
    setState('saving');
    try { await a3.savePlan(id, latest.current); setState('idle'); setSaved(true); setDirty(false); } catch { setState('error'); }
  };
  useEffect(() => { if (!dirty) return; const t = setTimeout(save, 1500); return () => clearTimeout(t); }, [f, dirty]); // eslint-disable-line
  if (book.loading && !book.data) return <Loading />;
  if (book.error || !book.data) return <ErrorState message={book.error ?? 'Kitap bulunamadı'} onRetry={book.reload} />;
  if (book.data.author_id !== userId) return <ErrorState message="Hikâye planını yalnızca kitabın sahibi görür." />;
  if (plan.error) return <ErrorState message={plan.error} onRetry={plan.reload} />;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: colors.sub, lineHeight: 20 }}>Planlama tamamen isteğe bağlıdır; istediğin alanı doldur, gerisini boş bırak. Bu notları yalnızca sen görürsün, okurlara gösterilmez. Değişiklikler kendiliğinden kaydedilir.</Text>
        {a3.PLAN_FIELDS.map((p) => (
          <View key={p.k} style={{ gap: 4 }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>{p.label}</Text>
            <TextInput accessibilityLabel={p.label} placeholder={p.hint} placeholderTextColor={colors.sub} multiline maxLength={p.max}
              value={(f[p.k] as string) ?? ''} onChangeText={(t) => { setF((x) => ({ ...x, [p.k]: t })); setDirty(true); setSaved(false); }}
              style={{ backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink, minHeight: p.max <= 300 ? 44 : 90, textAlignVertical: 'top' }} />
          </View>))}
        <Text style={{ color: state === 'error' ? colors.danger : colors.sub, fontSize: 12 }}>
          {state === 'saving' ? 'Kaydediliyor…' : state === 'error' ? 'Kaydedilemedi. Aşağıdaki düğmeyle tekrar dene.' : dirty ? 'Kaydedilmedi' : saved ? 'Kaydedildi' : ''}</Text>
        {state === 'error' && <Button title="Tekrar dene" onPress={() => save().catch((e) => Alert.alert('Hata', friendly(e)))} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
