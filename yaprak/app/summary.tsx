import React, { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { Button, ErrorState, Loading } from '../src/components/ui';
import { CardBg, Mark, PRESETS, ViewRef, exportAndShare, presetOf } from '../src/components/Cards';
import * as v2 from '../src/lib/api2';
import { useAsync, friendly } from '../src/lib/useAsync';
import { useBusy } from '../src/lib/useBusy';
import { colors } from '../src/lib/theme';
import { SERIF_BOLD } from '../src/lib/fonts';

const MONTHS = ['O', 'Ş', 'M', 'N', 'M', 'H', 'T', 'A', 'E', 'E', 'K', 'A'];
const hm = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} sa ${Math.floor((s % 3600) / 60)} dk` : `${Math.max(0, Math.floor(s / 60))} dk`);

function SummaryCard({ s, w, bg, innerRef }: { s: v2.Summary; w: number; bg: string; innerRef: React.RefObject<ViewRef | null> }) {
  const p = presetOf(bg); const h = Math.round(w * 1.6); const max = Math.max(1, ...s.monthly.map((m) => m.seconds));
  const row = (label: string, value: string) => (<View style={{ marginBottom: 9 }}><Text style={{ color: p.fg, opacity: 0.7, fontSize: w * 0.034 }}>{label}</Text><Text style={{ color: p.fg, fontFamily: SERIF_BOLD, fontSize: w * 0.05 }} numberOfLines={1}>{value}</Text></View>);
  const bw = (w - w * 0.18) / 12;
  return (
    <View ref={innerRef} collapsable={false} style={{ width: w, height: h, borderRadius: 22, overflow: 'hidden', padding: w * 0.09 }}>
      <CardBg preset={p} w={w} h={h} />
      <Mark color={p.fg} size={w * 0.045} />
      <Text style={{ color: p.accent, fontFamily: SERIF_BOLD, fontSize: w * 0.15, marginTop: 6 }}>{s.year}</Text>
      <Text style={{ color: p.fg, fontSize: w * 0.045, marginBottom: 14 }}>Okuma Özetim</Text>
      <View style={{ flexDirection: 'row', gap: w * 0.06, marginBottom: 6 }}>
        <View style={{ flex: 1 }}>{row('Tamamlanan kitap', String(s.books_completed))}{row('Okunan bölüm', String(s.chapters))}</View>
        <View style={{ flex: 1 }}>{row('Toplam süre', hm(s.seconds))}{row('En uzun seri', `${s.longest_streak} gün`)}</View>
      </View>
      {s.top_category && row('En çok okunan kategori', s.top_category.name)}
      {s.top_author && row('En sevdiğim yazar', `@${s.top_author.username}`)}
      {s.top_book && row('En çok okuduğum kitap', s.top_book.title)}
      {s.favorite_book && row('Yılın favori kitabı', s.favorite_book.title)}
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Svg width={w - w * 0.18} height={w * 0.2}>{s.monthly.map((m, i) => { const bh = Math.max(2, (m.seconds / max) * w * 0.17); return <Rect key={i} x={i * bw + 2} y={w * 0.2 - bh} width={bw - 4} height={bh} rx={3} fill={p.accent} opacity={m.seconds ? 0.95 : 0.3} />; })}</Svg>
        <View style={{ flexDirection: 'row' }}>{MONTHS.map((m, i) => <Text key={i} style={{ width: bw, textAlign: 'center', color: p.fg, opacity: 0.7, fontSize: w * 0.028 }}>{m}</Text>)}</View>
      </View>
    </View>
  );
}

export default function Summary() {
  const { width } = useWindowDimensions(); const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear); const [bg, setBg] = useState('orman');
  const sum = useAsync(() => v2.annualSummary(year), [year]);
  const ref = useRef<ViewRef>(null); const [busy, run] = useBusy();
  const cw = Math.min(width - 32, 360);
  const empty = !!sum.data && sum.data.chapters === 0 && sum.data.seconds === 0 && sum.data.books_completed === 0;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
        {[thisYear, thisYear - 1].map((y) => <Pressable key={y} onPress={() => setYear(y)} style={{ paddingVertical: 8, paddingHorizontal: 16, borderRadius: 16, backgroundColor: year === y ? colors.brand : colors.card, borderWidth: 1, borderColor: year === y ? colors.brand : colors.line }}><Text style={{ color: year === y ? '#fff' : colors.ink }}>{y}</Text></Pressable>)}
      </View>
      {sum.error ? <ErrorState message={sum.error} onRetry={sum.reload} /> : !sum.data ? <Loading /> : empty ? (
        <Text style={{ color: colors.sub, textAlign: 'center', lineHeight: 22, marginTop: 20 }}>{year} yılı için okuma kaydın yok. Okudukça özetin burada gerçek verilerinle oluşur.</Text>
      ) : (<>
        <SummaryCard s={sum.data} w={cw} bg={bg} innerRef={ref} />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          {PRESETS.slice(0, 4).map((p) => <Pressable key={p.key} onPress={() => setBg(p.key)} accessibilityRole="button" accessibilityLabel={p.name} style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: p.c1, borderWidth: bg === p.key ? 3 : 1, borderColor: bg === p.key ? colors.accent : colors.line }} />)}
        </View>
        <View style={{ width: '100%', marginTop: 16 }}>
          <Button title={busy ? 'Hazırlanıyor…' : 'Kartı paylaş'} disabled={busy} onPress={() => run(async () => { try { await exportAndShare(ref, { message: `Yaprak ${year} Okuma Özetim` }); } catch (e) { Alert.alert('Paylaşılamadı', friendly(e)); } })} />
        </View>
        <Text style={{ color: colors.sub, fontSize: 12, textAlign: 'center', marginTop: 12, lineHeight: 18 }}>Tüm değerler okuma kayıtlarından hesaplanır. Okuma süresi kaydı yeni özelliklerle başladığı için eski okumalar süreye dahil olmayabilir.</Text>
      </>)}
    </ScrollView>
  );
}
