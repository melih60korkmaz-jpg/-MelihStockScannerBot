import React, { useCallback } from 'react';
import { ScrollView, Text, Pressable, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Empty, ErrorState, H, Loading } from '../../src/components/ui';
import * as a3 from '../../src/lib/api3';
import { useAuth } from '../../src/lib/auth';
import { useAsync } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';

const fmt = (iso: string) => new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
/** Yayın takvimi: zamanlanmış bölümler ve son 30 günde yayımlananlar (gerçek bölüm kayıtlarından). */
export default function Calendar() {
  const { userId } = useAuth(); const router = useRouter();
  const cal = useAsync(() => a3.publishCalendar(userId!), [userId]);
  useFocusEffect(useCallback(() => { cal.reload(); }, [])); // eslint-disable-line
  if (cal.error) return <ErrorState message={cal.error} onRetry={cal.reload} />;
  if (cal.loading && !cal.data) return <Loading />;
  const up = (cal.data ?? []).filter((x) => x.status === 'scheduled'); const done = (cal.data ?? []).filter((x) => x.status === 'published');
  const row = (x: a3.CalendarItem) => (
    <Pressable key={x.id} onPress={() => router.push({ pathname: '/write/chapter', params: { id: x.id } })} accessibilityRole="button" style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 2, borderLeftWidth: 4, borderLeftColor: x.status === 'scheduled' ? colors.accent : colors.brand }}>
      <Text style={{ color: colors.sub, fontSize: 12 }}>{fmt(x.at)} · {x.book_title}</Text><Text style={{ color: colors.ink, fontWeight: '700' }}>{x.title}</Text>
    </Pressable>);
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 60 }}>
      <Text style={{ color: colors.sub, lineHeight: 19 }}>Zamanladığın bölümler yayın saatinde otomatik yayımlanır. Zamanlamak için bölüm düzenleyicisinde “Zamanla” düğmesini kullan.</Text>
      <H>Yaklaşan yayınlar</H>
      {!up.length && <Empty text="Zamanlanmış bölüm yok." />}
      {up.map(row)}
      <H>Son 30 günde yayımlananlar</H>
      {!done.length && <View><Empty text="Son 30 günde yayımlanan bölüm yok." /></View>}
      {done.map(row)}
    </ScrollView>
  );
}
