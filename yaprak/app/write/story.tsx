import React, { useState } from 'react';
import { Alert, ScrollView, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { Button, ErrorState, H, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';

export default function StoryEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth(); const router = useRouter(); const { width } = useWindowDimensions();
  const book = useAsync(() => api.getBook(id), [id]);
  const chs = useAsync(() => v2.storyChapters(id), [id]);
  const choices = useAsync(() => v2.bookChoices(id), [id]);
  const inter = useAsync(() => v2.bookIsInteractive(id), [id]);
  const stats = useAsync(() => v2.choiceStats(id), [id]);
  const [from, setFrom] = useState<string | null>(null); const [to, setTo] = useState<string | null>(null); const [label, setLabel] = useState('');
  const [busy, run] = useBusy();
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (book.loading && !book.data) return <Loading />;
  if (book.error || !book.data) return <ErrorState message={book.error ?? 'Kitap bulunamadı'} onRetry={book.reload} />;
  if (book.data.author_id !== userId) return <ErrorState message="Seçimli hikâyeyi yalnızca kitabın sahibi düzenler." />;
  const list = chs.data ?? []; const cs = choices.data ?? [];
  const H_ = Math.max(120, list.length * 56 + 20); const pos = new Map(list.map((c, i) => [c.id, { x: i % 2 ? width * 0.7 : width * 0.3, y: 30 + i * 56 }]));
  const reload = () => Promise.all([choices.reload(), chs.reload(), stats.reload()]);
  const title = (cid: string) => list.find((c) => c.id === cid)?.title ?? '?';
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
      <Text style={{ color: colors.sub, lineHeight: 20 }}>Seçimli hikâyede okur, bölüm sonunda seçtiği yola göre ilerler. Hikâye akışını aşağıdaki şemada görürsün. Seçim eklemek için “nereden” ve “nereye” bölümünü seç.</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ flex: 1, color: colors.ink, fontWeight: '600' }}>Bu kitap seçimli (etkileşimli)</Text>
        <Switch value={!!inter.data} onValueChange={(v) => guard(async () => { await v2.setInteractive(id, v); await inter.reload(); })} />
      </View>
      <H>Akış şeması</H>
      {list.length === 0 ? <Text style={{ color: colors.sub }}>Önce bölüm ekle.</Text> : (
        <View style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line }}>
          <Svg width={width - 32} height={H_} viewBox={`0 0 ${width} ${H_}`}>
            {cs.map((c) => { const a = pos.get(c.from_chapter_id); const b = pos.get(c.to_chapter_id); if (!a || !b) return null; return <Line key={c.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colors.brand} strokeWidth={2} opacity={0.6} />; })}
            {list.map((c, i) => { const p = pos.get(c.id)!; return (<React.Fragment key={c.id}>
              <Circle cx={p.x} cy={p.y} r={14} fill={c.is_ending ? colors.accent : colors.brand} />
              <SvgText x={p.x} y={p.y + 4} fontSize={11} fill="#fff" textAnchor="middle">{c.position}</SvgText>
              <SvgText x={p.x + (i % 2 ? -20 : 20)} y={p.y + 4} fontSize={11} fill={colors.ink} textAnchor={i % 2 ? 'end' : 'start'}>{c.title.slice(0, 22)}</SvgText>
            </React.Fragment>); })}
          </Svg>
        </View>)}
      <Text style={{ color: colors.sub, fontSize: 12 }}>Yeşil: bölüm · turuncu: son (bitiş). Çizgiler: okurun seçimleri.</Text>
      <H>Seçim ekle</H>
      <Text style={{ color: colors.ink }}>Nereden:</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{list.map((c) => <Button key={c.id} kind={from === c.id ? 'primary' : 'ghost'} title={`${c.position}`} onPress={() => setFrom(c.id)} />)}</View>
      <Text style={{ color: colors.ink }}>Nereye:</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{list.map((c) => <Button key={c.id} kind={to === c.id ? 'primary' : 'ghost'} title={`${c.position}`} onPress={() => setTo(c.id)} />)}</View>
      <TextInput value={label} onChangeText={setLabel} maxLength={120} placeholder="Seçenek metni (örn. Kapıyı aç)" placeholderTextColor={colors.sub}
        style={{ backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink }} />
      <Button title="Seçimi ekle" disabled={!from || !to || !label.trim() || busy} onPress={() => run(() => guard(async () => { await v2.addChoice(id, from!, to!, label); setLabel(''); await reload(); }))} />
      <H>Seçimler</H>
      {!cs.length && <Text style={{ color: colors.sub }}>Henüz seçim yok.</Text>}
      {cs.map((c) => (
        <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, color: colors.ink }}>{title(c.from_chapter_id)} yönlendirir: {title(c.to_chapter_id)}: “{c.label}”</Text>
          <Button kind="ghost" title="Sil" onPress={() => guard(async () => { await v2.deleteChoice(c.id); await reload(); })} />
        </View>))}
      <H>Bitişler</H>
      {list.map((c) => (
        <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ flex: 1, color: colors.ink }}>{c.position}. {c.title}</Text>
          <Switch value={c.is_ending} onValueChange={(v) => guard(async () => { await v2.setEnding(c.id, v); await chs.reload(); })} />
        </View>))}
      <H>Okur seçim istatistikleri</H>
      {!stats.data?.length && <Text style={{ color: colors.sub }}>Henüz seçim yapılmadı.</Text>}
      {(stats.data ?? []).map((s) => <Text key={s.choice_id} style={{ color: colors.ink }}>{s.from_title} yönlendirir: {s.to_title} “{s.label}”: {s.picks} okur</Text>)}
      <Button kind="ghost" title="Kitabı önizle" disabled={!list.length} onPress={() => router.push(`/read/${list[0].id}`)} />
    </ScrollView>
  );
}
