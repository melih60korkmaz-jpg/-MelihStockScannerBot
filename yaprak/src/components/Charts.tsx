import React from 'react';
import { Text, View } from 'react-native';
import { colors } from '../lib/theme';

/** Basit çubuk grafik: yalnızca gerçek veriyi çizer; veri yoksa bunu söyler. */
export function Bars({ data, unit = '' }: { data: { label: string; v: number }[]; unit?: string }) {
  const max = Math.max(1, ...data.map((d) => d.v));
  if (data.every((d) => d.v === 0)) return <Text style={{ color: colors.sub, fontSize: 12, marginHorizontal: 16 }}>Bu aralıkta henüz veri yok.</Text>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 90, marginHorizontal: 16, gap: 3 }}>
      {data.map((d, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
          <View accessibilityLabel={`${d.label}: ${d.v}${unit}`} style={{ width: '100%', height: Math.max(2, (d.v / max) * 70), backgroundColor: colors.brand, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
          {data.length <= 14 && <Text style={{ fontSize: 9, color: colors.sub, marginTop: 2 }}>{d.label}</Text>}
        </View>))}
    </View>
  );
}
export function Tile({ label, value, w = '48%' }: { label: string; value: string | number; w?: `${number}%` }) {
  return (
    <View style={{ width: w, backgroundColor: colors.card, borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.line }}>
      <Text style={{ color: colors.sub, fontSize: 12 }}>{label}</Text><Text style={{ fontSize: 24, fontWeight: '800', color: colors.ink }}>{value}</Text>
    </View>);
}
export const dayLabel = (iso: string) => String(new Date(iso).getDate());
