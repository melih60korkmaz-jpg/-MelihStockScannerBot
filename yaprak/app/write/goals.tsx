import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button, ErrorState, Field, H, Loading } from '../../src/components/ui';
import { Bars, Tile, dayLabel } from '../../src/components/Charts';
import * as a3 from '../../src/lib/api3';
import { useAuth } from '../../src/lib/auth';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';

function Bar({ label, now, goal }: { label: string; now: number; goal: number }) {
  const p = goal > 0 ? Math.min(100, Math.round((now / goal) * 100)) : 0;
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: colors.ink, fontWeight: '600' }}>{label}</Text>
        <Text style={{ color: colors.sub }}>{goal > 0 ? `${now} / ${goal} kelime${p >= 100 ? ' · hedef tamam' : ''}` : `${now} kelime · hedef yok`}</Text></View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.line, marginTop: 4 }}><View style={{ width: `${p}%`, height: 8, borderRadius: 4, backgroundColor: colors.brand }} /></View>
    </View>);
}
const num = (s: string) => Math.max(0, Math.min(1000000, parseInt(s.replace(/\D/g, ''), 10) || 0));

export default function WritingGoals() {
  const { userId } = useAuth();
  const ov = useAsync(a3.writingOverview, []);
  const [d, setD] = useState(''); const [w, setW] = useState(''); const [m, setM] = useState('');
  useFocusEffect(useCallback(() => { ov.reload(); }, [])); // eslint-disable-line
  useEffect(() => { if (ov.data) { setD(String(ov.data.daily_goal)); setW(String(ov.data.weekly_goal)); setM(String(ov.data.monthly_goal)); } }, [ov.data?.daily_goal, ov.data?.weekly_goal, ov.data?.monthly_goal]); // eslint-disable-line
  if (ov.error) return <ErrorState message={ov.error} onRetry={ov.reload} />;
  if (!ov.data) return <Loading />;
  const o = ov.data;
  async function save() {
    try { await a3.saveWritingGoals(userId!, { daily_words: num(d), weekly_words: num(w), monthly_words: num(m) }); await ov.reload(); Alert.alert('Hedeflerin kaydedildi'); }
    catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); }
  }
  // Son 30 günün tamamı çizilsin (veri olmayan gün 0)
  const map = new Map(o.days.map((x) => [x.day, x.words]));
  const bars = Array.from({ length: 14 }, (_, i) => { const dt = new Date(Date.now() - (13 - i) * 864e5); const iso = dt.toISOString().slice(0, 10); return { label: dayLabel(iso), v: map.get(iso) ?? 0 }; });
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <H>Yazma hedeflerim</H>
      <Bar label="Bugün" now={o.today} goal={o.daily_goal} /><Bar label="Bu hafta (son 7 gün)" now={o.week} goal={o.weekly_goal} /><Bar label="Bu ay" now={o.month} goal={o.monthly_goal} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 8 }}>
        <Tile label="Yazma serisi (gün)" value={o.streak} /><Tile label="Toplam yazılan kelime" value={o.total} />
        <Tile label="Bölüm (yayımlı / tümü)" value={`${o.chapters_published} / ${o.chapters_total}`} /><Tile label="Kitap (süren / biten)" value={`${o.books_ongoing} / ${o.books_completed}`} />
      </View>
      <H>Son 14 gün</H>
      <Bars data={bars} unit=" kelime" />
      <Text style={{ color: colors.sub, fontSize: 12, margin: 16, lineHeight: 18 }}>Sayılar, bölümleri kaydederken eklediğin yeni kelimelerden gelir; silme kelime sayısını düşürmez. Kayıt başlangıcından önceki yazılar sayılmaz.</Text>
      <H>Hedefleri belirle (0 = hedef yok)</H>
      <Field label="Günlük kelime hedefi" value={d} onChangeText={setD} keyboardType="number-pad" />
      <Field label="Haftalık kelime hedefi" value={w} onChangeText={setW} keyboardType="number-pad" />
      <Field label="Aylık kelime hedefi" value={m} onChangeText={setM} keyboardType="number-pad" />
      <Button title="Hedefleri kaydet" onPress={save} />
    </ScrollView>
  );
}
