import React, { useCallback } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, ErrorState } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { FadeIn, ListSkeleton, PressableScale } from '../../src/components/Motion';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

export const PHASE: Record<string, string> = { upcoming: 'Yakında', entries: 'Başvurular açık', voting: 'Oylama', ended: 'Bitti' };
export default function Contests() {
  const { userId } = useAuth(); const router = useRouter();
  const list = useAsync(v2.contests, []); const role = useAsync(() => api.myRole(userId!), [userId]);
  useFocusEffect(useCallback(() => { list.reload(); }, [])); // eslint-disable-line
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (!list.data) return <ListSkeleton rows={4} />;
  return (
    <FlatList data={list.data} keyExtractor={(c) => c.id} contentContainerStyle={{ padding: 16, gap: 12 }}
      ListHeaderComponent={<View style={{ gap: 8, marginBottom: 4 }}>
        <Text style={{ color: colors.sub, lineHeight: 20 }}>Yarışma kuralları herkese açıktır. Oylamaya yalnızca kitabı gerçekten okuyanlar katılır; her hesabın bir yarışmada tek oyu vardır.</Text>
        {(role.data === 'admin' || role.data === 'moderator') && <Button kind="ghost" title="+ Yeni yarışma oluştur (yönetici)" onPress={() => router.push('/admin/contest')} />}
      </View>}
      ListEmptyComponent={<EmptyArt kind="club" title="Şu an yarışma yok" text="Yeni yarışmalar duyurulduğunda burada görünecek; başvuru için en az bir yayımlanmış kitabın olmalı." />}
      renderItem={({ item: c, index }) => { const ph = v2.contestPhase(c); return (
        <FadeIn delay={Math.min(index, 6) * 50}><PressableScale onPress={() => router.push(`/contests/${c.id}`)} accessibilityRole="button" accessibilityLabel={c.title}
          style={{ backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 14 }}>
          <Text style={{ color: colors.brand, fontSize: 12, fontWeight: '700' }}>{v2.CONTEST_KINDS[c.kind] ?? c.kind} · {c.announced ? 'Sonuçlar açıklandı' : PHASE[ph]}</Text>
          <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 16, marginTop: 2 }}>{c.title}</Text>
          <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>Başvuru: {dateTR(c.starts_at)} – {dateTR(c.entries_close_at)} · Oylama bitişi: {dateTR(c.voting_ends_at)}</Text>
        </PressableScale></FadeIn>); }} />
  );
}
