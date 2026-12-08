import { DISPLAY } from '../lib/fonts';
import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { colors } from '../lib/theme';
import { Icon, IconName } from './Icon';
import { PressableScale } from './Motion';

/** Projeye gömülü vektör illüstrasyonlar (internet bağlantısı gerektirmez, temaya uyar). */
export type ArtKind = 'books' | 'write' | 'bell' | 'search' | 'chat' | 'shelf' | 'club' | 'leaf';
export function Illustration({ kind, size = 132 }: { kind: ArtKind; size?: number }) {
  const g = colors.brand, d = colors.brandDark, t = colors.tint, a = colors.accent, l = colors.line, c = colors.card;
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Circle cx={60} cy={62} r={50} fill={t} />
      {kind === 'books' && <G>
        <Rect x={30} y={62} width={60} height={14} rx={3} fill={d} /><Rect x={36} y={48} width={52} height={14} rx={3} fill={g} /><Rect x={32} y={34} width={46} height={14} rx={3} fill={a} />
        <Rect x={30} y={76} width={60} height={3} rx={1.5} fill={l} /><Path d="M82 34c8-8 18-8 20 0-8 4-14 4-20 0z" fill={g} />
      </G>}
      {kind === 'write' && <G>
        <Rect x={34} y={26} width={48} height={64} rx={6} fill={c} stroke={l} strokeWidth={2} />
        <Rect x={42} y={40} width={32} height={4} rx={2} fill={l} /><Rect x={42} y={50} width={26} height={4} rx={2} fill={l} /><Rect x={42} y={60} width={30} height={4} rx={2} fill={l} />
        <Path d="M74 92l-4 10 10-4 22-24-6-6z" fill={a} /><Path d="M96 70l6 6" stroke={d} strokeWidth={3} strokeLinecap="round" />
      </G>}
      {kind === 'bell' && <G>
        <Path d="M60 28c-14 0-22 10-22 24v16l-8 10h60l-8-10V52c0-14-8-24-22-24z" fill={g} /><Circle cx={60} cy={24} r={4} fill={d} />
        <Path d="M52 84c1 6 4 9 8 9s7-3 8-9z" fill={a} /><Path d="M84 40c4 3 7 7 8 12" stroke={a} strokeWidth={3} strokeLinecap="round" fill="none" />
      </G>}
      {kind === 'search' && <G>
        <Circle cx={54} cy={54} r={22} fill={c} stroke={g} strokeWidth={6} /><Path d="M70 70l22 22" stroke={d} strokeWidth={8} strokeLinecap="round" />
        <Path d="M44 54c4-8 14-10 20-4" stroke={a} strokeWidth={4} strokeLinecap="round" fill="none" />
      </G>}
      {kind === 'chat' && <G>
        <Path d="M30 36h52a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8H56l-14 12V74h-12a8 8 0 0 1-8-8V44a8 8 0 0 1 8-8z" fill={g} />
        <Circle cx={46} cy={55} r={4} fill="#fff" /><Circle cx={60} cy={55} r={4} fill="#fff" /><Circle cx={74} cy={55} r={4} fill="#fff" />
        <Path d="M78 82h14a6 6 0 0 0 6-6V64" stroke={a} strokeWidth={4} strokeLinecap="round" fill="none" />
      </G>}
      {kind === 'shelf' && <G>
        <Rect x={22} y={82} width={76} height={6} rx={3} fill={d} />
        <Rect x={30} y={50} width={12} height={32} rx={2} fill={g} /><Rect x={44} y={42} width={12} height={40} rx={2} fill={a} /><Rect x={58} y={54} width={12} height={28} rx={2} fill={d} />
        <Rect x={72} y={46} width={14} height={36} rx={2} fill={g} transform="rotate(8 79 64)" />
      </G>}
      {kind === 'club' && <G>
        <Circle cx={44} cy={50} r={11} fill={g} /><Circle cx={76} cy={50} r={11} fill={a} /><Circle cx={60} cy={40} r={12} fill={d} />
        <Ellipse cx={44} cy={80} rx={16} ry={12} fill={g} /><Ellipse cx={76} cy={80} rx={16} ry={12} fill={a} /><Ellipse cx={60} cy={72} rx={17} ry={13} fill={d} />
      </G>}
      {kind === 'leaf' && <G>
        <Path d="M28 88C28 50 48 30 92 28c0 42-20 62-64 60z" fill={g} /><Path d="M28 88c14-22 30-36 48-46" stroke="#fff" strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.7} />
        <Path d="M50 70l10-2M58 58l12-2" stroke="#fff" strokeWidth={2.5} strokeLinecap="round" opacity={0.6} />
      </G>}
    </Svg>
  );
}

/** Boş durum: illüstrasyon + başlık + açıklama (+ isteğe bağlı eylem). */
export function EmptyArt({ kind, title, text, children }: { kind: ArtKind; title: string; text?: string; children?: React.ReactNode }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 32 }}>
      <Illustration kind={kind} />
      <Text style={{ color: colors.ink, fontSize: 19, fontFamily: DISPLAY, marginTop: 10, textAlign: 'center' }}>{title}</Text>
      {!!text && <Text style={{ color: colors.sub, marginTop: 6, textAlign: 'center', lineHeight: 20 }}>{text}</Text>}
      {children ? <View style={{ marginTop: 14 }}>{children}</View> : null}
    </View>
  );
}

/** Kategori karoları: her kategori için renk + ikon (kategori illüstrasyonu). */
const CAT: Record<string, { icon: IconName; hue: string }> = {
  roman: { icon: 'book', hue: '#35243F' }, ask: { icon: 'heart', hue: '#A5585D' }, genclik: { icon: 'sparkle', hue: '#8E6FA8' },
  fantastik: { icon: 'swirl', hue: '#6B5B95' }, 'bilim-kurgu': { icon: 'rocket', hue: '#3C6E8F' }, polisiye: { icon: 'search', hue: '#5B6770' },
  gizem: { icon: 'moon', hue: '#41506B' }, gerilim: { icon: 'clock', hue: '#8A4B3B' }, korku: { icon: 'mask', hue: '#4A3B47' },
  dram: { icon: 'message', hue: '#6E4F63' }, tarih: { icon: 'scroll', hue: '#7A5C58' }, macera: { icon: 'pin', hue: '#6B7F63' },
  siir: { icon: 'feather', hue: '#A15C7B' }, deneme: { icon: 'pen', hue: '#556B4F' }, cocuk: { icon: 'leaf', hue: '#6B7F63' }, akademik: { icon: 'clipboard', hue: '#3E5C76' },
};
export function CategoryTile({ slug, name, active, onPress }: { slug: string; name: string; active: boolean; onPress: () => void }) {
  const m = CAT[slug] ?? { icon: 'book' as IconName, hue: colors.brand };
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={name} onPress={onPress} scaleTo={0.94}
      style={{ width: 84, alignItems: 'center', paddingVertical: 10, borderRadius: 16, backgroundColor: active ? colors.brand : colors.card, borderWidth: 1, borderColor: active ? colors.brand : colors.line }}>
      <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.onBrand + '26' : colors.lavenderTint }}>
        <Icon name={m.icon} size={20} color={active ? colors.onBrand : colors.brand} />
      </View>
      <Text numberOfLines={1} style={{ marginTop: 6, fontSize: 12, fontWeight: '600', color: active ? colors.onBrand : colors.ink }}>{name}</Text>
    </PressableScale>
  );
}
