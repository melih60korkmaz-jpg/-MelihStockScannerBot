import React, { useEffect, useRef, useState } from 'react';
import { BRAND } from '../lib/palette';
import { Animated, Easing, StyleSheet, Text } from 'react-native';
import { LogoMark } from './Logo';
import { useReduceMotion } from '../lib/motion';
import { DISPLAY } from '../lib/fonts';
import { dur } from '../lib/theme';

let shown = false; // yalnızca soğuk açılışta bir kez

/** Kısa açılış: logo hafif ölçeklenip belirir, ince bir ışık geçer, sonra ana ekrana yumuşakça solar (~1,1 sn). */
export function IntroSplash() {
  const reduce = useReduceMotion();
  const [on, setOn] = useState(!shown);
  const a = useRef(new Animated.Value(0)).current;   // logo giriş
  const sh = useRef(new Animated.Value(0)).current;  // ışık geçişi
  const out = useRef(new Animated.Value(1)).current; // tüm katman
  useEffect(() => {
    if (!on) return;
    shown = true;
    if (reduce) { const t = setTimeout(() => setOn(false), 450); return () => clearTimeout(t); }
    Animated.sequence([
      Animated.parallel([
        Animated.timing(a, { toValue: 1, duration: dur.hero, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(sh, { toValue: 1, duration: dur.celebrate - 50, delay: 200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.delay(120),
      Animated.timing(out, { toValue: 0, duration: dur.screen + 20, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start(() => setOn(false));
  }, []); // eslint-disable-line
  if (!on) return null;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: BRAND.espresso, alignItems: 'center', justifyContent: 'center', opacity: out }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={{ opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }] }}>
        <LogoMark size={104} />
        <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, width: 28, backgroundColor: BRAND.white, opacity: sh.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.16, 0] }), transform: [{ translateX: sh.interpolate({ inputRange: [0, 1], outputRange: [-20, 100] }) }, { skewX: '-18deg' }] }} />
      </Animated.View>
      <Animated.Text style={{ marginTop: 18, color: BRAND.cream, fontFamily: DISPLAY, fontSize: 26, letterSpacing: 1, opacity: a }}>Sayfiye</Animated.Text>
    </Animated.View>
  );
}
