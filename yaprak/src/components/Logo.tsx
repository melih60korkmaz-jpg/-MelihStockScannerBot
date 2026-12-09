import React from 'react';
import { BRAND } from '../lib/palette';
import Svg, { Path, Line } from 'react-native-svg';

/** Sayfiye işareti: bir yaprağın orta damarı aynı zamanda kitabın sırtıdır; iki yarım yaprak iki sayfadır. */
export const LOGO_LEAF = 'M50 10 C80 28 82 68 50 92 C18 68 20 28 50 10 Z';
export function LogoMark({ size = 96, color = BRAND.cream, accent = BRAND.caramel }: { size?: number; color?: string; accent?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Sayfiye logosu">
      {/* sol sayfa: dolu yarım yaprak */}
      <Path d="M50 10 C20 28 18 68 50 92 Z" fill={color} />
      {/* sağ sayfa: çizgi yarım yaprak */}
      <Path d="M50 10 C80 28 82 68 50 92" fill="none" stroke={color} strokeWidth={4} strokeLinejoin="round" />
      <Path d="M50 92 L45 99" stroke={color} strokeWidth={4} strokeLinecap="round" />
      <Line x1="58" y1="38" x2="67" y2="40" stroke={accent} strokeWidth={3.4} strokeLinecap="round" />
      <Line x1="58" y1="50" x2="68" y2="51" stroke={accent} strokeWidth={3.4} strokeLinecap="round" />
      <Line x1="58" y1="62" x2="64" y2="62" stroke={accent} strokeWidth={3.4} strokeLinecap="round" />
    </Svg>
  );
}
export function LogoTile({ size = 96 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path d="M0 22 Q0 0 22 0 H78 Q100 0 100 22 V78 Q100 100 78 100 H22 Q0 100 0 78 Z" fill={BRAND.coffee} />
      <Path d="M50 22 C28 36 26 66 50 84 Z" fill={BRAND.cream} />
      <Path d="M50 22 C72 36 74 66 50 84" fill="none" stroke="#F5EBDD" strokeWidth={3.4} strokeLinejoin="round" />
    </Svg>
  );
}
