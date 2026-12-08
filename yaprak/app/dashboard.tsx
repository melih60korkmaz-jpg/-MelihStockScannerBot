import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ErrorState, H, Loading } from '../src/components/ui';
import * as a3 from '../src/lib/api3';
import { Bars, Tile, dayLabel } from '../src/components/Charts';
import { authorStats } from '../src/lib/api';
import { useAsync } from '../src/lib/useAsync';
import { colors } from '../src/lib/theme';
import { compact } from '../src/lib/format';

const RANGES: [number, string][] = [[7, '7 gün'], [14, '14 gün'], [30, '30 gün']];
export default function Dashboard() {
  const [days, setDays] = useState(7);
  const s = useAsync(() => authorStats(days), [days]);
  const bk = useAsync(a3.authorBookStats, []); const router = useRouter();
  if (s.error) return <ErrorState message={s.error} onRetry={s.reload} />;
  if (!s.data) return <Loading />;
  const d = s.data;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {RANGES.map(([n, l]) => <Pressable key={n} onPress={() => setDays(n)} style={{ paddingVertical: 6, paddingHorizontal: 14, borderRadius: 16, backgroundColor: days === n ? colors.brand : colors.card, borderWidth: 1, borderColor: days === n ? colors.brand : colors.line }}><Text style={{ color: days === n ? colors.onBrand : colors.ink }}>{l}</Text></Pressable>)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <Tile label="Bugün okunma" value={compact(d.reads_today)} /><Tile label="Haftalık okunma" value={compact(d.reads_week)} />
        <Tile label="Aylık okunma" value={compact(d.reads_month)} /><Tile label={`Son ${days} gün`} value={compact(d.reads_in_range)} />
        <Tile label="Takipçi" value={compact(d.followers)} /><Tile label="Beğeni" value={compact(d.likes)} />
        <Tile label="Yorum" value={compact(d.comments)} /><Tile label="Kitaplığa eklenme" value={compact(d.shelf_adds)} />
      </View>
      <H>Günlük okunma</H><Bars data={d.daily_reads.map((x) => ({ label: dayLabel(x.day), v: x.n }))} />
      <H>Yeni takipçi (günlük)</H><Bars data={d.daily_followers.map((x) => ({ label: dayLabel(x.day), v: x.n }))} />
      <H>En çok okunan bölümler</H>
      {d.top_chapters.length === 0 ? <Text style={{ marginHorizontal: 16, color: colors.sub }}>Henüz yayımlanmış bölüm yok.</Text> : d.top_chapters.map((c) => (
        <Text key={c.id} style={{ marginHorizontal: 16, marginBottom: 6, color: colors.ink }}>{c.book} · {c.title} — <Text style={{ fontWeight: '700' }}>{c.reads}</Text></Text>))}
      <H>Okuyucu tamamlama oranı</H>
      {d.completion.length === 0 ? <Text style={{ marginHorizontal: 16, color: colors.sub }}>Henüz kitabın yok.</Text> : d.completion.map((c) => {
        const rate = c.readers ? Math.round((c.completed / c.readers) * 100) : 0;
        return (
          <View key={c.id} style={{ marginHorizontal: 16, marginBottom: 10 }}>
            <Text style={{ color: colors.ink }} numberOfLines={1}>{c.title} — {c.readers} okuyucu, {c.completed} bitirdi (%{rate})</Text>
            <View style={{ height: 8, backgroundColor: colors.line, borderRadius: 4, marginTop: 4 }}><View style={{ height: 8, borderRadius: 4, backgroundColor: colors.brand, width: `${rate}%` }} /></View>
          </View>);
      })}
      <H>Kitap başına</H>
      {bk.error ? <Text style={{ marginHorizontal: 16, color: colors.danger }}>Kitap istatistikleri yüklenemedi.</Text> : !(bk.data ?? []).length ? <Text style={{ marginHorizontal: 16, color: colors.sub }}>Henüz kitabın yok.</Text> : bk.data!.map((b) => {
        const rate = b.readers ? Math.round((b.completed / b.readers) * 100) : 0;
        return (
          <Pressable key={b.id} onPress={() => router.push({ pathname: '/write/performance', params: { id: b.id } })} accessibilityRole="button" style={{ marginHorizontal: 16, marginBottom: 10, padding: 12, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }} numberOfLines={1}>{b.title}{b.visibility !== 'published' ? ' (taslak)' : ''}</Text>
            <Text style={{ color: colors.sub, fontSize: 13, marginTop: 2 }}>{compact(b.reads)} okunma · 7 gün {b.reads_7d} · 30 gün {b.reads_30d} · {b.readers} okuyucu · %{rate} tamamlama</Text>
            <Text style={{ color: colors.sub, fontSize: 13 }}>{b.likes} beğeni · {b.comments} yorum{b.rating_avg ? ` · ${Number(b.rating_avg).toFixed(1)} puan` : ''} · {compact(b.words)} kelime{b.writing_seconds >= 60 ? ` · ${Math.round(b.writing_seconds / 60)} dk yazım` : ''}</Text>
          </Pressable>);
      })}
      {d.top_book && d.top_book.reads > 0 && <Text style={{ margin: 16, color: colors.ink }}>En popüler kitabın: <Text style={{ fontWeight: '700' }}>{d.top_book.title}</Text> ({d.top_book.reads} okunma)</Text>}
      <Text style={{ color: colors.sub, fontSize: 12, marginTop: 8 }}>Tüm sayılar veritabanındaki gerçek kayıtlardan hesaplanır. “Okunma”, bir okurun bir bölümü ilk kez açmasıdır (tekrar açmalar sayılmaz).</Text>
    </ScrollView>
  );
}
