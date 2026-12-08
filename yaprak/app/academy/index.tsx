import React, { useCallback } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ErrorState } from '../../src/components/ui';
import { FadeIn, ListSkeleton, PressableScale } from '../../src/components/Motion';
import * as v2 from '../../src/lib/api2';
import { useAsync } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

export default function Academy() {
  const { userId } = useAuth(); const router = useRouter();
  const ls = useAsync(v2.lessons, []); const done = useAsync(() => v2.lessonProgress(userId!), [userId]);
  useFocusEffect(useCallback(() => { done.reload(); }, [])); // eslint-disable-line
  if (ls.error) return <ErrorState message={ls.error} onRetry={ls.reload} />;
  if (!ls.data) return <ListSkeleton rows={6} />;
  const set = new Set(done.data ?? []); const n = ls.data.filter((l) => set.has(l.id)).length; const pct = ls.data.length ? Math.round((n / ls.data.length) * 100) : 0;
  return (
    <FlatList data={ls.data} keyExtractor={(l) => l.id} contentContainerStyle={{ padding: 16, gap: 10 }}
      ListHeaderComponent={<View style={{ marginBottom: 6 }}>
        <Text style={{ color: colors.ink, fontSize: 15, lineHeight: 22 }}>Kısa dersler ve uygulamalı alıştırmalarla yazarlığa adım at. Tüm dersleri bitirince “Akademi Mezunu” rozetini kazanırsın.</Text>
        <View style={{ height: 8, backgroundColor: colors.line, borderRadius: 4, marginTop: 12 }}><View style={{ height: 8, borderRadius: 4, backgroundColor: colors.brand, width: `${pct}%` }} /></View>
        <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>{n} / {ls.data.length} ders tamamlandı</Text>
      </View>}
      renderItem={({ item: l, index }) => (
        <FadeIn delay={Math.min(index, 8) * 40}><PressableScale onPress={() => router.push(`/academy/${l.slug}`)} accessibilityRole="button" accessibilityLabel={l.title}
          style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: set.has(l.id) ? colors.brand : colors.line, padding: 14 }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: set.has(l.id) ? colors.brand : colors.tint, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: set.has(l.id) ? colors.onBrand : colors.brand, fontWeight: '700' }}>{set.has(l.id) ? 'Bitti' : index + 1}</Text></View>
          <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: '700' }}>{l.title}</Text><Text style={{ color: colors.sub, fontSize: 13 }} numberOfLines={2}>{l.summary}</Text><Text style={{ color: colors.sub, fontSize: 11, marginTop: 2 }}>~{l.minutes} dk</Text></View>
        </PressableScale></FadeIn>)} />
  );
}
