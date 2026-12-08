import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Button, Empty, ErrorState, Field, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

const chip = (on: boolean) => ({ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: on ? colors.brand : colors.line, backgroundColor: on ? colors.brand : colors.card } as const);
const short = (s: string, n = 10) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** Karakter ilişki haritası: karakterler çember üzerinde, ilişkiler etiketli çizgiler. */
export default function RelMap() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { userId } = useAuth(); const { width } = useWindowDimensions();
  const book = useAsync(() => api.getBook(id), [id]);
  const chars = useAsync(() => v2.characters(id), [id]);
  const rels = useAsync(() => v2.relations(id), [id]);
  const [a, setA] = useState<string | null>(null); const [b, setB] = useState<string | null>(null); const [label, setLabel] = useState(''); const [busy, setBusy] = useState(false);
  useFocusEffect(useCallback(() => { chars.reload(); rels.reload(); }, [])); // eslint-disable-line
  if (book.loading && !book.data) return <Loading />;
  if (!book.data || book.data.author_id !== userId) return <ErrorState message="İlişki haritasını yalnızca kitabın sahibi görür." />;
  if (chars.error || rels.error) return <ErrorState message={(chars.error || rels.error)!} onRetry={() => { chars.reload(); rels.reload(); }} />;
  if (!chars.data || !rels.data) return <Loading />;
  const cs = chars.data, rs = rels.data;
  const W = Math.min(width - 32, 460), cx = W / 2, cy = W / 2, R = W / 2 - 52;
  const pos = new Map(cs.map((c, i) => { const ang = (2 * Math.PI * i) / Math.max(1, cs.length) - Math.PI / 2; return [c.id, { x: cs.length === 1 ? cx : cx + R * Math.cos(ang), y: cs.length === 1 ? cy : cy + R * Math.sin(ang) }]; }));
  const nm = (cid: string) => cs.find((c) => c.id === cid)?.name ?? '?';
  const seen = new Map<string, number>();
  async function add() {
    if (!a || !b || a === b || !label.trim()) return; setBusy(true);
    try { await v2.addRelation(id, a, b, label); setLabel(''); await rels.reload(); } catch (e) { Alert.alert('Eklenemedi', friendly(e)); } finally { setBusy(false); }
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: colors.sub, lineHeight: 19 }}>Karakterler arasındaki bağlantıları gör ve düzenle. Bu harita yalnızca sana görünür.</Text>
      {cs.length < 2 ? <Empty text="Harita için en az iki karakter ekle (Karakterlerim)." /> : (
        <View style={{ alignSelf: 'center', backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line }}>
          <Svg width={W} height={W} accessibilityLabel="Karakter ilişki haritası">
            {rs.map((r) => {
              const p = pos.get(r.a_id), q = pos.get(r.b_id); if (!p || !q) return null;
              const k = [r.a_id, r.b_id].sort().join('|'); const n = seen.get(k) ?? 0; seen.set(k, n + 1);
              const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2 + n * 12 - 4;
              return (<React.Fragment key={r.id}><Line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={colors.brand} strokeWidth={1.5} opacity={0.6} />
                <SvgText x={mx} y={my} fontSize={10} fill={colors.ink} textAnchor="middle" fontWeight="600">{short(r.label, 16)}</SvgText></React.Fragment>);
            })}
            {cs.map((c) => { const p = pos.get(c.id)!; return (<React.Fragment key={c.id}>
              <Circle cx={p.x} cy={p.y} r={22} fill={colors.brand} />
              <SvgText x={p.x} y={p.y + 6} fontSize={16} fill="#fff" textAnchor="middle" fontWeight="700">{c.name.slice(0, 1).toLocaleUpperCase('tr-TR')}</SvgText>
              <SvgText x={p.x} y={p.y + 38} fontSize={11} fill={colors.ink} textAnchor="middle">{short(c.name)}</SvgText></React.Fragment>); })}
          </Svg>
        </View>)}
      {cs.length >= 2 && <View style={{ gap: 8 }}>
        <Text style={{ color: colors.ink, fontWeight: '700' }}>İlişki ekle</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{cs.map((c) => <Pressable key={c.id} onPress={() => setA(c.id)} style={chip(a === c.id)}><Text style={{ color: a === c.id ? colors.onBrand : colors.ink }}>{c.name}</Text></Pressable>)}</View>
        <Text style={{ color: colors.sub }}>{a ? nm(a) : '…'} ile {b ? nm(b) : '…'} arasındaki ilişki</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{cs.map((c) => <Pressable key={c.id} onPress={() => setB(c.id)} style={chip(b === c.id)}><Text style={{ color: b === c.id ? colors.onBrand : colors.ink }}>{c.name}</Text></Pressable>)}</View>
        <Field label="İlişki (ör. kardeşi, düşmanı, eski sevgilisi)" value={label} onChangeText={setLabel} maxLength={80} />
        <Button title="İlişkiyi ekle" disabled={!a || !b || a === b || !label.trim() || busy} onPress={add} />
      </View>}
      {rs.map((r) => (
        <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 8 }}>
          <Text style={{ flex: 1, color: colors.ink }}>{nm(r.a_id)}, {nm(r.b_id)} ile: <Text style={{ fontWeight: '700' }}>{r.label}</Text></Text>
          <Pressable onPress={async () => { try { await v2.deleteRelation(r.id); await rels.reload(); } catch (e) { Alert.alert('Silinemedi', friendly(e)); } }} accessibilityRole="button" accessibilityLabel="İlişkiyi sil" hitSlop={8}><Text style={{ color: colors.danger }}>Sil</Text></Pressable>
        </View>))}
    </ScrollView>
  );
}
