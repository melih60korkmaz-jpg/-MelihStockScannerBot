import React, { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorState, Loading } from '../../src/components/ui';
import { BadgeCelebrate } from '../../src/components/BadgeCelebrate';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';
import { SERIF_BOLD } from '../../src/lib/fonts';

export default function LessonPage() {
  const { slug } = useLocalSearchParams<{ slug: string }>(); const { userId } = useAuth(); const router = useRouter();
  const ls = useAsync(v2.lessons, []); const done = useAsync(() => v2.lessonProgress(userId!), [userId]);
  const [busy, run] = useBusy(); const [fresh, setFresh] = useState<api.BadgeRow[]>([]); const [draft, setDraft] = useState('');
  if (ls.error) return <ErrorState message={ls.error} onRetry={ls.reload} />;
  if (!ls.data) return <Loading />;
  const idx = ls.data.findIndex((l) => l.slug === slug); const l = ls.data[idx];
  if (!l) return <ErrorState message="Ders bulunamadı" />;
  const isDone = !!done.data?.includes(l.id); const next = ls.data[idx + 1];
  const toggle = () => run(async () => {
    try {
      await v2.setLessonDone(userId!, l.id, !isDone); await done.reload();
      if (!isDone) { const keys = await api.awardBadges(); if (keys.length) { const all = await api.allBadges(); setFresh(all.filter((b) => keys.includes(b.key))); } }
    } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); }
  });
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Yazar Akademisi' }} />
      <Text style={{ color: colors.sub, fontSize: 12 }}>Ders {idx + 1} / {ls.data.length} · ~{l.minutes} dk</Text>
      <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 26, fontFamily: SERIF_BOLD, marginTop: 4, marginBottom: 12 }}>{l.title}</Text>
      {l.body.split('\n\n').map((p, i) => <Text key={i} style={{ color: colors.ink, fontSize: 16, lineHeight: 25, marginBottom: 12 }}>{p}</Text>)}
      {!!l.exercise && (
        <View style={{ backgroundColor: colors.tint, borderRadius: 14, padding: 14, marginTop: 8 }}>
          <Text style={{ color: colors.brandDark, fontWeight: '700', marginBottom: 4 }}>✎ Uygulama</Text>
          <Text style={{ color: colors.ink, lineHeight: 22 }}>{l.exercise}</Text>
          <TextInput value={draft} onChangeText={setDraft} multiline placeholder="Alıştırmanı buraya yazabilirsin (kaydedilmez, yalnızca sana özel çalışma alanı)…" placeholderTextColor={colors.sub}
            style={{ marginTop: 10, minHeight: 100, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line, padding: 10, color: colors.ink, textAlignVertical: 'top' }} />
        </View>)}
      <View style={{ gap: 10, marginTop: 20 }}>
        <Button title={busy ? 'Bekleyin…' : isDone ? '✓ Tamamlandı (geri al)' : 'Dersi tamamladım'} kind={isDone ? 'ghost' : 'primary'} onPress={toggle} disabled={busy} />
        {next && <Button kind="ghost" title={`Sonraki: ${next.title} ›`} onPress={() => router.replace(`/academy/${next.slug}`)} />}
        <Button kind="ghost" title="Kitabımı yazmaya git" onPress={() => router.push('/write/book')} />
      </View>
      <BadgeCelebrate badges={fresh} onClose={() => setFresh([])} />
    </ScrollView>
  );
}
