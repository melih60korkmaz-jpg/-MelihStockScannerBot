import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ErrorState, H, Loading } from '../src/components/ui';
import { Bars, Tile, dayLabel } from '../src/components/Charts';
import { getProfile, readerStats } from '../src/lib/api';
import { useAsync } from '../src/lib/useAsync';
import { useAuth } from '../src/lib/auth';
import { colors } from '../src/lib/theme';

const mins = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} sa ${Math.floor((s % 3600) / 60)} dk` : `${Math.floor(s / 60)} dk`);
export default function Stats() {
  const { userId } = useAuth();
  const s = useAsync(readerStats, []);
  const p = useAsync(() => getProfile(userId!), [userId]);
  if (s.error) return <ErrorState message={s.error} onRetry={s.reload} />;
  if (!s.data) return <Loading />;
  const d = s.data; const goal = p.data?.weekly_goal_minutes ?? 0;
  const pctGoal = goal > 0 ? Math.min(100, Math.round((d.week_seconds / 60 / goal) * 100)) : 0;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <Tile label="Toplam okuma süresi" value={mins(d.total_seconds)} /><Tile label="Okuma serisi" value={`${d.streak} gün`} />
        <Tile label="Bitirilen kitap" value={d.books_completed} /><Tile label="Okunan bölüm" value={d.chapters_read} />
      </View>
      <H>Son 14 gün (dakika)</H><Bars data={d.daily.map((x) => ({ label: dayLabel(x.day), v: Math.round(x.seconds / 60) }))} unit=" dk" />
      <H>Haftalık hedef</H>
      {goal > 0 ? (
        <View style={{ marginHorizontal: 16 }}>
          <Text style={{ color: colors.ink }}>{mins(d.week_seconds)} / {goal} dk (%{pctGoal}){pctGoal >= 100 ? ' · Hedef tamam 🎉' : ''}</Text>
          <View style={{ height: 10, backgroundColor: colors.line, borderRadius: 5, marginTop: 6 }}><View style={{ height: 10, borderRadius: 5, backgroundColor: colors.brand, width: `${pctGoal}%` }} /></View>
        </View>
      ) : <Text style={{ marginHorizontal: 16, color: colors.sub }}>Hedef belirlenmemiş. Profil sekmesinden isteğe bağlı bir haftalık okuma hedefi koyabilirsin.</Text>}
      <Text style={{ color: colors.sub, fontSize: 12, margin: 16 }}>Süre, okuyucu ekranı açıkken ölçülür. Seri için bir günde en az 1 dakika okumak gerekir.</Text>
    </ScrollView>
  );
}
