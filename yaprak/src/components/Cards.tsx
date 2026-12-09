import React, { forwardRef } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { SERIF, SERIF_BOLD, SERIF_ITALIC, DISPLAY } from '../lib/fonts';
import { LogoMark } from './Logo';
import type { QuoteStyle } from '../lib/api2';

export type ViewRef = React.ComponentRef<typeof View>;
export type Preset = { key: string; name: string; c1: string; c2: string; fg: string; accent: string };
export const PRESETS: Preset[] = [
  { key: 'orman', name: 'Kahve', c1: '#382820', c2: '#5A3E2B', fg: '#F5EBDD', accent: '#C99A6B' },
  { key: 'krem', name: 'Krem', c1: '#F5EBDD', c2: '#E8D8C2', fg: '#30251F', accent: '#79533D' },
  { key: 'gece', name: 'Espresso', c1: '#211914', c2: '#30241D', fg: '#F5EBDD', accent: '#D9AD7C' },
  { key: 'gunbatimi', name: 'Pudra', c1: '#A5585D', c2: '#C98286', fg: '#FFF7F5', accent: '#F4E3E4' },
  { key: 'sis', name: 'Adaçayı', c1: '#E5EAE1', c2: '#BFCAB8', fg: '#2F3A2E', accent: '#52614B' },
  { key: 'mor', name: 'Karamel', c1: '#A8743F', c2: '#C99A6B', fg: '#FFFCF7', accent: '#F5EBDD' },
];
export const presetOf = (k?: string) => PRESETS.find((p) => p.key === k) ?? PRESETS[0];

const LEAF = 'M5 19C5 9 10 5 20 4c0 10-4 15-14 15M5 19c3-5 6-8 10-10';
/** Gradyan zemin + yumuşak yaprak deseni (tamamen vektör; dış kaynak yok). */
export function CardBg({ preset, w, h, pattern = true }: { preset: Preset; w: number; h: number; pattern?: boolean }) {
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Defs><LinearGradient id={`g-${preset.key}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={preset.c1} /><Stop offset="1" stopColor={preset.c2} /></LinearGradient></Defs>
      <Rect width={w} height={h} fill={`url(#g-${preset.key})`} />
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
      <LogoMark size={size + 6} color={color} accent={color} />
      <Text style={{ color, fontFamily: DISPLAY, fontSize: size }}>Sayfiye</Text>
    </View>
  );
}

/** Alıntı şablonları: yerleşim bir yapılandırmayla tarif edilir; yeni şablon eklemek tek satırdır. */
export type Tpl = { key: string; name: string; mark: 'top' | 'big' | 'circle' | 'none'; frame?: boolean; bar?: boolean; rule?: 'top' | 'bottom' | 'none'; srcTop?: boolean; align?: 'left' | 'center' | 'right'; mul: number; font?: 'serif' | 'italic' | 'sans' | 'bold'; upper?: boolean; lines?: boolean };
export const TEMPLATES: Tpl[] = [
  { key: 'klasik', name: 'Klasik', mark: 'top', rule: 'bottom', mul: 1 },
  { key: 'minimal', name: 'Minimal', mark: 'none', rule: 'top', mul: 1, font: 'sans' },
  { key: 'cerceve', name: 'Çerçeve', mark: 'none', frame: true, align: 'center', rule: 'bottom', mul: 0.92 },
  { key: 'buyuk', name: 'Büyük tırnak', mark: 'big', align: 'center', rule: 'none', mul: 0.95 },
  { key: 'siir', name: 'Şiir', mark: 'none', align: 'center', font: 'italic', rule: 'none', mul: 1.05 },
  { key: 'afis', name: 'Afiş', mark: 'none', bar: true, font: 'bold', mul: 1.1, rule: 'bottom' },
  { key: 'defter', name: 'Defter', mark: 'none', lines: true, font: 'italic', rule: 'bottom', mul: 0.95 },
  { key: 'daire', name: 'Daire', mark: 'circle', align: 'center', rule: 'none', mul: 0.95 },
  { key: 'dergi', name: 'Dergi', mark: 'none', srcTop: true, rule: 'top', upper: false, mul: 1.05 },
  { key: 'sade', name: 'Sade', mark: 'none', rule: 'none', align: 'left', font: 'serif', mul: 1.1 },
];
export const tplOf = (k?: string) => TEMPLATES.find((t) => t.key === k) ?? TEMPLATES[0];

const fnt0 = (style: QuoteStyle, t: Tpl) => style.font ?? t.font ?? 'serif';
export const QuoteCard = forwardRef<ViewRef, { text: string; style: QuoteStyle; book: string; author: string; w: number; ratio?: number }>(function QuoteCard({ text, style, book, author, w, ratio = 1.25 }, ref) {
  const p = presetOf(style.bg); const t = tplOf(style.tpl); const h = Math.round(w * ratio); const fg = style.color ?? p.fg; const align = style.align ?? t.align ?? 'left';
  const lh = 1.45; const reserved = w * (t.mark === 'big' ? 0.72 : t.mark === 'none' && !t.srcTop ? 0.4 : 0.58) + (t.srcTop ? 0 : 0);
  const pad0 = w * (t.frame ? 0.13 : 0.09); const tw = w - pad0 * 2 - (t.bar ? w * 0.03 : 0); const th = Math.max(w * 0.2, h - pad0 * 2 - reserved - w * 0.04);
  /** Otomatik sığdırma: en büyük puntodan başlayıp metin kutuya sığana kadar küçültür (tüm platformlarda aynı sonuç). */
  const cpe = fnt0(style, t) === 'sans' ? 0.56 : fnt0(style, t) === 'bold' ? 0.62 : 0.54;
  let size = Math.round(Math.min(34, w / 9) * t.mul);
  while (size > 8 && Math.ceil((text.length * size * cpe) / tw) * size * lh > th) size -= 1;
  const fnt = fnt0(style, t);
  const family = fnt === 'sans' ? undefined : fnt === 'italic' ? SERIF_ITALIC : fnt === 'bold' ? SERIF_BOLD : SERIF;
  const pad = pad0; const selfAlign = align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';
  const src = (
    <View style={{ alignItems: selfAlign }}>
      {t.rule === 'top' || t.rule === 'bottom' ? <View style={{ height: 1, alignSelf: 'stretch', backgroundColor: fg, opacity: 0.25, marginBottom: 8 }} /> : null}
      <Text style={{ color: fg, fontFamily: SERIF_BOLD, fontSize: Math.max(12, w * 0.04), textAlign: align }} numberOfLines={2}>{book}</Text>
      <Text style={{ color: fg, opacity: 0.8, fontSize: Math.max(11, w * 0.034), textAlign: align }}>@{author}</Text>
      <View style={{ marginTop: 8 }}><Mark color={fg} size={Math.max(11, w * 0.036)} /></View>
    </View>
  );
  const lineGap = size * lh;
  return (
    <View ref={ref} collapsable={false} style={{ width: w, height: h, borderRadius: 20, overflow: 'hidden', padding: pad, justifyContent: 'space-between' }}>
      <CardBg preset={p} w={w} h={h} pattern={t.key !== 'defter' && t.key !== 'sade'} />
      {t.frame && <View style={{ position: 'absolute', top: w * 0.05, left: w * 0.05, right: w * 0.05, bottom: w * 0.05, borderWidth: 1.5, borderColor: fg, opacity: 0.35, borderRadius: 12 }} />}
      {t.lines && Array.from({ length: Math.floor(h / lineGap) }, (_, i) => <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: (i + 1) * lineGap, height: 1, backgroundColor: fg, opacity: 0.07 }} />)}
      {t.bar && <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: w * 0.035, backgroundColor: p.accent }} />}
      {t.srcTop ? <View>{src}</View> : t.mark === 'top' ? <Text style={{ color: p.accent, fontSize: w * 0.2, lineHeight: w * 0.2, fontFamily: SERIF_BOLD, opacity: 0.8 }}>“</Text>
        : t.mark === 'big' ? <Text style={{ color: p.accent, fontSize: w * 0.42, lineHeight: w * 0.4, fontFamily: SERIF_BOLD, opacity: 0.55, textAlign: 'center' }}>“</Text>
        : t.mark === 'circle' ? <View style={{ alignSelf: 'center', width: w * 0.2, height: w * 0.2, borderRadius: w * 0.1, backgroundColor: p.accent, opacity: 0.85, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: p.c1, fontSize: w * 0.15, lineHeight: w * 0.19, fontFamily: SERIF_BOLD }}>“</Text></View>
        : <View />}
      <View style={{ flexShrink: 1, overflow: 'hidden', justifyContent: 'center', paddingLeft: t.bar ? w * 0.03 : 0 }}>
        <Text style={{ color: fg, fontSize: size, lineHeight: size * lh, fontFamily: family, textAlign: align, letterSpacing: t.key === 'afis' ? -0.3 : 0 }}>{text || 'Alıntını yaz…'}</Text>
      </View>
      {t.srcTop ? <Mark color={fg} size={Math.max(11, w * 0.036)} /> : src}
    </View>
  );
});

/** Görünümü yüksek çözünürlüklü PNG olarak dışa aktarır ve paylaşım menüsünü açar. */
export async function exportAndShare(ref: React.RefObject<ViewRef | null>, opts: { message?: string; width?: number } = {}): Promise<string> {
  if (!ref.current) throw new Error('Kart hazır değil.');
  const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile', width: opts.width ?? 1080 });
  if (Platform.OS === 'ios') await Share.share({ url: uri, message: opts.message });
  else if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Sayfiye' });
  else throw new Error('Bu cihazda paylaşım kullanılamıyor.');
  return uri;
}
export async function exportFile(ref: React.RefObject<ViewRef | null>, width = 1200): Promise<string> {
  if (!ref.current) throw new Error('Kart hazır değil.');
  return captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile', width });
}
