import React, { useState } from 'react';
import { ScrollView, Text, View, Pressable } from 'react-native';
import { ErrorState, H, Loading } from '../src/components/ui';
import { authorStats } from '../src/lib/api';
import { useAsync } from '../src/lib/useAsync';
import { useAuth } from '../src/lib/auth';
import { colors } from '../src/lib/theme';
import { compact } from '../src/lib/format';

const RANGES: [number, string][] = [[1, 'Bugün'], [7, '7 gün'], [30, '30 gün']];
export default function Dashboard() {
  const { userId } = useAuth();
  const [days, setDays] = useState(7);
  const s = useAsync(() => authorStats(userId!, days), [userId, days]);
  if (s.error) return <ErrorState message={s.error} onRetry={s.reload} />;
  if (!s.data) return <Loading />;
  const d = s.data;
  const tile = (l: string, v: number) => (
    <View key={l} style={{ width: '48%', backgroundColor: colors.card, borderRadius: 12, padding: 14, marginBottom: 10 }}>
      <Text style={{ color: colors.sub, fontSize: 12 }}>{l}</Text><Text style={{ fontSize: 24, fontWeight: '800', color: colors.ink }}>{compact(v)}</Text></View>);
  const max = Math.max(1, ...d.books.map((b) => b.read_count));
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {RANGES.map(([n, l]) => <Pressable key={n} onPress={() => setDays(n)} style={{ paddingVertical: 6, paddingHorizontal: 14, borderRadius: 16, backgroundColor: days === n ? colors.brand : colors.card }}><Text style={{ color: days === n ? '#fff' : colors.ink }}>{l}</Text></Pressable>)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        {tile('Toplam okunma', d.totalReads)}{tile(`Seçili aralıkta okunma`, d.readsInRange)}{tile('Takipçi', d.followers)}{tile('Beğeni', d.likes)}{tile('Yorum', d.comments)}{tile('Kitaplığa eklenme', d.shelfAdds)}
      </View>
      <H>Kitap başına okunma</H>
      {d.books.length === 0 && <Text style={{ marginHorizontal: 16, color: colors.sub }}>Henüz kitabın yok.</Text>}
      {d.books.map((b) => (
        <View key={b.id} style={{ marginHorizontal: 16, marginBottom: 10 }}>
          <Text style={{ color: colors.ink }} numberOfLines={1}>{b.title} — {b.read_count}</Text>
          <View style={{ height: 8, backgroundColor: colors.line, borderRadius: 4, marginTop: 4 }}><View style={{ height: 8, borderRadius: 4, backgroundColor: colors.brand, width: `${(b.read_count / max) * 100}%` }} /></View>
        </View>
      ))}
      {d.top && d.top.read_count > 0 && <Text style={{ margin: 16, color: colors.ink }}>En popüler kitabın: <Text style={{ fontWeight: '700' }}>{d.top.title}</Text></Text>}
      <Text style={{ color: colors.sub, fontSize: 12, marginTop: 8 }}>Tüm sayılar veritabanındaki gerçek kayıtlardan hesaplanır. Günlük grafik ve bölüm tamamlama oranı sonraki aşamada eklenecek.</Text>
    </ScrollView>
  );
}
