import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, PressableProps, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { colors } from '../lib/theme';
import { useEntrance, useReduceMotion } from '../lib/motion';
import { Icon } from './Icon';

const tap = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

/** Dokununca hafif küçülüp derinlik (gölge) kazanan basılabilir alan. */
export function PressableScale({ children, style, scaleTo = 0.96, ...rest }: PressableProps & { children: React.ReactNode; style?: StyleProp<ViewStyle>; scaleTo?: number }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(1)).current;
  const to = (x: number) => { if (!reduce) Animated.spring(v, { toValue: x, speed: 40, bounciness: 6, useNativeDriver: true }).start(); };
  // Düzen/arka plan stilleri dış animasyonlu görünümde; dokunma alanı tüm yüzeyi kaplayan şeffaf Pressable
  return (
    <Animated.View style={[style, { transform: [{ scale: v }] }]}>
      <View accessibilityElementsHidden={!!rest.accessibilityLabel} importantForAccessibility={rest.accessibilityLabel ? 'no-hide-descendants' : 'auto'} style={{ alignItems: (StyleSheet.flatten(style) as ViewStyle | undefined)?.alignItems, justifyContent: (StyleSheet.flatten(style) as ViewStyle | undefined)?.justifyContent }}>{children}</View>
      <Pressable {...rest} style={StyleSheet.absoluteFill} onPressIn={(e) => { to(scaleTo); rest.onPressIn?.(e); }} onPressOut={(e) => { to(1); rest.onPressOut?.(e); }} />
    </Animated.View>
  );
}

/** Açılışta yukarıdan yumuşakça beliren sarmalayıcı (liste sıralı gecikme için delay verin). */
export function FadeIn({ children, delay = 0, duration = 320, style }: { children: React.ReactNode; delay?: number; duration?: number; style?: StyleProp<ViewStyle> }) {
  const { opacity, y } = useEntrance(delay, duration);
  return <Animated.View style={[style, { opacity, transform: [{ translateY: y }] }]}>{children}</Animated.View>;
}

/** Yükleniyor iskeleti: yumuşak nabız (hareket azaltıldıysa sabit). */
export function Skeleton({ w, h, r = 8, style }: { w: number | string; h: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    if (reduce) return;
    const a = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0.55, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true })]));
    a.start(); return () => a.stop();
  }, [reduce]); // eslint-disable-line
  return <Animated.View accessibilityLabel="Yükleniyor" style={[{ width: w as number, height: h, borderRadius: r, backgroundColor: colors.line, opacity: v }, style]} />;
}
export function BookRowSkeleton() {
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16 }} accessibilityLabel="Kitaplar yükleniyor">
      {[0, 1, 2].map((i) => <View key={i}><Skeleton w={132} h={198} r={10} /><Skeleton w={110} h={12} style={{ marginTop: 8 }} /><Skeleton w={70} h={10} style={{ marginTop: 6 }} /></View>)}
    </View>
  );
}
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return <View style={{ padding: 16, gap: 14 }} accessibilityLabel="Yükleniyor">{Array.from({ length: rows }).map((_, i) => <View key={i} style={{ flexDirection: 'row', gap: 12 }}><Skeleton w={44} h={44} r={22} /><View style={{ flex: 1, gap: 8 }}><Skeleton w="70%" h={12} /><Skeleton w="45%" h={10} /></View></View>)}</View>;
}

/** Kalp animasyonu: dokununca yaylı büyüme + hafif titreşim. */
export function LikeButton({ liked, count, onPress }: { liked: boolean; count?: number; onPress: () => void }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(1)).current;
  const prev = useRef(liked);
  useEffect(() => {
    if (liked && !prev.current && !reduce) Animated.sequence([
      Animated.timing(v, { toValue: 1.45, duration: 120, useNativeDriver: true }),
      Animated.spring(v, { toValue: 1, speed: 14, bounciness: 14, useNativeDriver: true })]).start();
    prev.current = liked;
  }, [liked]); // eslint-disable-line
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={liked ? 'Beğeniyi geri al' : 'Beğen'} accessibilityState={{ selected: liked }} onPress={() => { tap(); onPress(); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: liked ? colors.danger : colors.brand, backgroundColor: liked ? colors.danger + '14' : 'transparent' }}>
      <Animated.View style={{ transform: [{ scale: v }] }}><Icon name="heart" size={20} color={liked ? colors.danger : colors.brand} fill={liked} /></Animated.View>
      <Animated.Text style={{ color: liked ? colors.danger : colors.brand, fontWeight: '600', fontSize: 15 }}>{liked ? 'Beğenildi' : 'Beğen'}{count !== undefined ? ` · ${count}` : ''}</Animated.Text>
    </Pressable>
  );
}

/** Takip düğmesi: durum değişince renk ve ölçek animasyonu. */
export function FollowButton({ following, onPress, label = ['Takip et', 'Takiptesin'] }: { following: boolean; onPress: () => void; label?: [string, string] }) {
  const reduce = useReduceMotion();
  const fill = useRef(new Animated.Value(following ? 1 : 0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduce) { fill.setValue(following ? 1 : 0); return; }
    Animated.timing(fill, { toValue: following ? 1 : 0, duration: 220, useNativeDriver: false }).start();
    Animated.sequence([Animated.timing(pop, { toValue: 1.07, duration: 110, useNativeDriver: true }), Animated.spring(pop, { toValue: 1, speed: 16, bounciness: 10, useNativeDriver: true })]).start();
  }, [following]); // eslint-disable-line
  const bg = fill.interpolate({ inputRange: [0, 1], outputRange: [colors.brand, colors.tint] });
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: following }} onPress={() => { tap(); onPress(); }}>
      <Animated.View style={{ transform: [{ scale: pop }], backgroundColor: bg, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 18, flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: 1, borderColor: colors.brand }}>
        <Icon name={following ? 'check' : 'plus'} size={16} color={following ? colors.brandDark : colors.onBrand} />
        <Animated.Text style={{ color: following ? colors.brandDark : colors.onBrand, fontWeight: '600', fontSize: 15 }}>{following ? label[1] : label[0]}</Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

/** Kitaplığa ekle / çıkar: ikon dönüşümü + sıçrama. */
export function ShelfButton({ added, onPress }: { added: boolean; onPress: () => void }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => { if (!reduce) Animated.sequence([Animated.timing(v, { toValue: 1.2, duration: 100, useNativeDriver: true }), Animated.spring(v, { toValue: 1, speed: 16, bounciness: 12, useNativeDriver: true })]).start(); }, [added]); // eslint-disable-line
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: added }} onPress={() => { tap(); onPress(); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.brand, backgroundColor: added ? colors.tint : 'transparent' }}>
      <Animated.View style={{ transform: [{ scale: v }] }}><Icon name={added ? 'check' : 'bookmark'} size={18} color={colors.brand} /></Animated.View>
      <Animated.Text style={{ color: colors.brand, fontWeight: '600', fontSize: 15 }}>{added ? 'Kitaplıkta' : 'Kitaplığa ekle'}</Animated.Text>
    </Pressable>
  );
}

/** Seçenek kutusu (raf listesi): işaretlenince sıçrayan tik. */
export function PopCheck({ on }: { on: boolean }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { if (reduce) v.setValue(on ? 1 : 0); else Animated.spring(v, { toValue: on ? 1 : 0, speed: 20, bounciness: 14, useNativeDriver: true }).start(); }, [on]); // eslint-disable-line
  return (
    <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.brand, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.brand : 'transparent' }}>
      <Animated.View style={{ transform: [{ scale: v }], opacity: v }}><Icon name="check" size={14} color="#fff" stroke={2.6} /></Animated.View>
    </View>
  );
}

/** Zil rozeti: sayı değişince nabız. */
export function Badge({ n }: { n: number }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => { if (!reduce && n > 0) Animated.sequence([Animated.timing(v, { toValue: 1.35, duration: 120, useNativeDriver: true }), Animated.spring(v, { toValue: 1, speed: 14, bounciness: 12, useNativeDriver: true })]).start(); }, [n]); // eslint-disable-line
  if (!n) return null;
  return <Animated.View style={{ position: 'absolute', top: -4, right: -6, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, transform: [{ scale: v }] }}><Animated.Text style={{ color: colors.onBrand, fontSize: 10, fontWeight: '700' }}>{n > 9 ? '9+' : n}</Animated.Text></Animated.View>;
}
