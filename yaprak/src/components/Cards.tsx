import React, { forwardRef } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { SERIF, SERIF_BOLD, SERIF_ITALIC } from '../lib/fonts';
import type { QuoteStyle } from '../lib/api2';

export type ViewRef = React.ComponentRef<typeof View>;
export type Preset = { key: string; name: string; c1: string; c2: string; fg: string; accent: string };
export const PRESETS: Preset[] = [
  { key: 'orman', name: 'Orman', c1: '#20543F', c2: '#2F7055', fg: '#FAF7F1', accent: '#E5EFE8' },
  { key: 'krem', name: 'Krem', c1: '#FAF7F1', c2: '#EFE6D3', fg: '#202923', accent: '#2F7055' },
  { key: 'gece', name: 'Gece', c1: '#15181A', c2: '#263238', fg: '#E8E6DF', accent: '#8FBFA5' },
  { key: 'gunbatimi', name: 'Gün batımı', c1: '#8A4B3B', c2: '#D9A05B', fg: '#FFF8EC', accent: '#FFE9C7' },
  { key: 'sis', name: 'Sis', c1: '#E5EFE8', c2: '#C9DCCF', fg: '#1D3A2D', accent: '#2F7055' },
  { key: 'mor', name: 'Alacakaranlık', c1: '#3B3566', c2: '#6B5B95', fg: '#F5F0FF', accent: '#D8CCFF' },
];
export const presetOf = (k?: string) => PRESETS.find((p) => p.key === k) ?? PRESETS[0];

const LEAF = 'M5 19C5 9 10 5 20 4c0 10-4 15-14 15M5 19c3-5 6-8 10-10';
/** Gradyan zemin + yumuşak yaprak deseni (tamamen vektör; dış kaynak yok). */
export function CardBg({ preset, w, h, pattern = true }: { preset: Preset; w: number; h: number; pattern?: boolean }) {
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Defs><LinearGradient id="g" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={preset.c1} /><Stop offset="1" stopColor={preset.c2} /></LinearGradient></Defs>
      <Rect width={w} height={h} fill="url(#g)" />
      {pattern && <>
        <Path d={LEAF} transform={`translate(${w * 0.58} ${h * 0.62}) scale(${w / 24 * 0.52})`} stroke={preset.fg} strokeOpacity={0.12} strokeWidth={0.6} fill="none" />
        <Path d={LEAF} transform={`translate(${-w * 0.08} ${-h * 0.04}) scale(${w / 24 * 0.3}) rotate(180 12 12)`} stroke={preset.fg} strokeOpacity={0.1} strokeWidth={0.8} fill="none" />
      </>}
    </Svg>
  );
}
export function Mark({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Svg width={size + 2} height={size + 2} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><Path d={LEAF} /></Svg>
      <Text style={{ color, fontFamily: SERIF_BOLD, fontSize: size }}>Yaprak</Text>
    </View>
  );
}

export const QuoteCard = forwardRef<ViewRef, { text: string; style: QuoteStyle; book: string; author: string; w: number; ratio?: number }>(function QuoteCard({ text, style, book, author, w, ratio = 1.25 }, ref) {
  const p = presetOf(style.bg); const h = Math.round(w * ratio); const fg = style.color ?? p.fg; const align = style.align ?? 'left';
  const len = text.length; const size = Math.max(14, Math.min(26, Math.round(w / (len > 200 ? 15 : len > 120 ? 12.5 : len > 60 ? 10.5 : 9))));
  const family = style.font === 'sans' ? undefined : style.font === 'italic' ? SERIF_ITALIC : SERIF;
  return (
    <View ref={ref} collapsable={false} style={{ width: w, height: h, borderRadius: 20, overflow: 'hidden', padding: w * 0.09, justifyContent: 'space-between' }}>
      <CardBg preset={p} w={w} h={h} />
      <Text style={{ color: p.accent, fontSize: w * 0.2, lineHeight: w * 0.2, fontFamily: SERIF_BOLD, opacity: 0.8 }}>“</Text>
      <Text style={{ color: fg, fontSize: size, lineHeight: size * 1.45, fontFamily: family, textAlign: align }}>{text || 'Alıntını yaz…'}</Text>
      <View>
        <View style={{ height: 1, backgroundColor: fg, opacity: 0.25, marginBottom: 8 }} />
        <Text style={{ color: fg, fontFamily: SERIF_BOLD, fontSize: Math.max(12, w * 0.04), textAlign: align }} numberOfLines={2}>{book}</Text>
        <Text style={{ color: fg, opacity: 0.8, fontSize: Math.max(11, w * 0.034), textAlign: align }}>@{author}</Text>
        <View style={{ marginTop: 8, alignSelf: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start' }}><Mark color={fg} size={Math.max(11, w * 0.036)} /></View>
      </View>
    </View>
  );
});

/** Görünümü yüksek çözünürlüklü PNG olarak dışa aktarır ve paylaşım menüsünü açar. */
export async function exportAndShare(ref: React.RefObject<ViewRef | null>, opts: { message?: string; width?: number } = {}): Promise<string> {
  if (!ref.current) throw new Error('Kart hazır değil.');
  const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile', width: opts.width ?? 1080 });
  if (Platform.OS === 'ios') await Share.share({ url: uri, message: opts.message });
  else if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Yaprak' });
  else throw new Error('Bu cihazda paylaşım kullanılamıyor.');
  return uri;
}
export async function exportFile(ref: React.RefObject<ViewRef | null>, width = 1200): Promise<string> {
  if (!ref.current) throw new Error('Kart hazır değil.');
  return captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile', width });
}
