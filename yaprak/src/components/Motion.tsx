import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Pressable, PressableProps, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { colors, dur } from '../lib/theme';
import { useEntrance, useReduceMotion } from '../lib/motion';
import { Icon } from './Icon';
import { friendly } from '../lib/useAsync';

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
      <Pressable {...rest} style={StyleSheet.absoluteFill} delayLongPress={rest.delayLongPress ?? 380} onPressIn={(e) => { to(scaleTo); rest.onPressIn?.(e); }} onPressOut={(e) => { to(1); rest.onPressOut?.(e); }}
        onLongPress={(e) => { to(Math.max(0.9, scaleTo - 0.03)); rest.onLongPress?.(e); }} />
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
      Animated.timing(v, { toValue: 1, duration: dur.pulse, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0.55, duration: dur.pulse, easing: Easing.inOut(Easing.quad), useNativeDriver: true })]));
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

/** İyimser (optimistic) anahtar: dokununca arayüz hemen değişir, gerçek işlem başarısız olursa eski duruma döner ve hata gösterilir. */
function useOptimistic(server: boolean, action: () => Promise<unknown> | void): [boolean, () => void] {
  const [local, setLocal] = useState<boolean | null>(null);
  const busy = useRef(false);
  useEffect(() => { setLocal(null); }, [server]);
  const shown = local ?? server;
  const toggle = () => {
    if (busy.current) return;
    busy.current = true; setLocal(!shown);
    Promise.resolve().then(() => action()).catch((e) => { setLocal(null); Alert.alert('İşlem başarısız', friendly(e)); }).finally(() => { busy.current = false; });
  };
  return [shown, toggle];
}

/** Kalp: dokununca yaylı büyüme + pudra pembesi yayılma efekti; geri alınca sönme. İşlem gerçek (onPress bir söz döndürmeli). */
export function LikeButton({ liked, count, onPress }: { liked: boolean; count?: number; onPress: () => Promise<unknown> | void }) {
  const reduce = useReduceMotion();
  const [shown, toggle] = useOptimistic(liked, onPress);
  const v = useRef(new Animated.Value(1)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const prev = useRef(shown);
  useEffect(() => {
    if (shown !== prev.current && !reduce) {
      if (shown) {
        burst.setValue(0);
        Animated.parallel([
          Animated.sequence([Animated.timing(v, { toValue: 1.4, duration: dur.icon - 70, useNativeDriver: true }), Animated.spring(v, { toValue: 1, speed: 16, bounciness: 10, useNativeDriver: true })]),
          Animated.timing(burst, { toValue: 1, duration: dur.hero + 20, easing: Easing.out(Easing.cubic), useNativeDriver: true })]).start();
      } else Animated.sequence([Animated.timing(v, { toValue: 0.8, duration: dur.tap - 50, useNativeDriver: true }), Animated.timing(v, { toValue: 1, duration: dur.tap, useNativeDriver: true })]).start();
    }
    prev.current = shown;
  }, [shown]); // eslint-disable-line
  const shownCount = count === undefined ? undefined : Math.max(0, count + (shown === liked ? 0 : shown ? 1 : -1));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={shown ? 'Beğeniyi geri al' : 'Beğen'} accessibilityState={{ selected: shown }} onPress={() => { tap(); toggle(); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1.5, borderColor: shown ? colors.blush : colors.brand, backgroundColor: shown ? colors.blushTint : 'transparent' }}>
      <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <Animated.View key={k} pointerEvents="none" style={{ position: 'absolute', width: 4, height: 4, borderRadius: 2, backgroundColor: colors.blush,
            opacity: burst.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.9, 0] }),
            transform: [{ translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos((k * Math.PI) / 3) * 16] }) }, { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin((k * Math.PI) / 3) * 16] }) }] }} />))}
        <Animated.View style={{ transform: [{ scale: v }] }}><Icon name="heart" size={20} color={shown ? colors.blush : colors.brand} fill={shown} /></Animated.View>
      </View>
      <Text style={{ color: shown ? colors.blushText : colors.brand, fontWeight: '600', fontSize: 15 }}>{shown ? 'Beğenildi' : 'Beğen'}{shownCount !== undefined ? ` · ${shownCount}` : ''}</Text>
    </Pressable>
  );
}

/** Takip düğmesi: durum, metin ve renk yumuşak geçişle değişir; gerçek işlem başarısız olursa geri döner. */
export function FollowButton({ following, onPress, label = ['Takip et', 'Takiptesin'] }: { following: boolean; onPress: () => Promise<unknown> | void; label?: [string, string] }) {
  const reduce = useReduceMotion();
  const [shown, toggle] = useOptimistic(following, onPress);
  const fill = useRef(new Animated.Value(shown ? 1 : 0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduce) { fill.setValue(shown ? 1 : 0); return; }
    Animated.timing(fill, { toValue: shown ? 1 : 0, duration: 220, useNativeDriver: false }).start();
    Animated.sequence([Animated.timing(pop, { toValue: 1.05, duration: 110, useNativeDriver: true }), Animated.timing(pop, { toValue: 1, duration: dur.tap, useNativeDriver: true })]).start();
  }, [shown]); // eslint-disable-line
  const bg = fill.interpolate({ inputRange: [0, 1], outputRange: [colors.brand, colors.lavenderTint] });
  const fg = shown ? colors.ink : colors.onBrand;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={shown ? label[1] : label[0]} accessibilityState={{ selected: shown }} onPress={() => { tap(); toggle(); }}>
      <Animated.View style={{ transform: [{ scale: pop }], backgroundColor: bg, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 18, flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: 1.5, borderColor: colors.brand }}>
        <Icon name={shown ? 'check' : 'plus'} size={16} color={fg} />
        <Text style={{ color: fg, fontWeight: '600', fontSize: 15 }}>{shown ? label[1] : label[0]}</Text>
      </Animated.View>
    </Pressable>
  );
}

/** Kitaplığa ekle / çıkar: yer imi ikonu dolu duruma geçer, kısa ölçek animasyonu. */
export function ShelfButton({ added, onPress }: { added: boolean; onPress: () => void }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (!reduce) Animated.sequence([Animated.timing(v, { toValue: 1.25, duration: 110, useNativeDriver: true }), Animated.spring(v, { toValue: 1, speed: 16, bounciness: 10, useNativeDriver: true })]).start(); }, [added]); // eslint-disable-line
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: added }} accessibilityLabel={added ? 'Kitaplıkta' : 'Kitaplığa ekle'} onPress={() => { tap(); onPress(); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1.5, borderColor: colors.brand, backgroundColor: added ? colors.lavenderTint : 'transparent' }}>
      <Animated.View style={{ transform: [{ scale: v }] }}><Icon name="bookmark" size={18} color={colors.brand} fill={added} /></Animated.View>
      <Text style={{ color: colors.brand, fontWeight: '600', fontSize: 15 }}>{added ? 'Kitaplıkta' : 'Kitaplığa ekle'}</Text>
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
  useEffect(() => { if (!reduce && n > 0) Animated.sequence([Animated.timing(v, { toValue: 1.35, duration: dur.icon - 70, useNativeDriver: true }), Animated.spring(v, { toValue: 1, speed: 14, bounciness: 12, useNativeDriver: true })]).start(); }, [n]); // eslint-disable-line
  if (!n) return null;
  return <Animated.View style={{ position: 'absolute', top: -4, right: -6, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, transform: [{ scale: v }] }}><Animated.Text style={{ color: colors.onBrand, fontSize: 10, fontWeight: '700' }}>{n > 9 ? '9+' : n}</Animated.Text></Animated.View>;
}

/** Yumuşak ilerleyen çubuk (genişlik animasyonu; JS sürücü, yalnızca küçük bir çubuk). */
export function SmoothBar({ pct, color, track, height = 3 }: { pct: number; color: string; track: string; height?: number }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(pct)).current;
  useEffect(() => { if (reduce) v.setValue(pct); else Animated.timing(v, { toValue: pct, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(); }, [pct, reduce]); // eslint-disable-line
  return <View style={{ height, backgroundColor: track, overflow: 'hidden' }}><Animated.View style={{ height, backgroundColor: color, width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} /></View>;
}

/** Tamamlama işareti: adaçayı daire içinde yaylı tik. Yalnızca gerçek bir tamamlanma durumunda gösterilmelidir. */
export function DoneMark({ label }: { label: string }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => { if (!reduce) Animated.spring(v, { toValue: 1, speed: 10, bounciness: 12, useNativeDriver: true }).start(); }, []); // eslint-disable-line
  return (
    <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: 8, paddingVertical: 12 }}>
      <Animated.View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center', opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }}>
        <Icon name="check" size={32} color="#292530" stroke={2.6} />
      </Animated.View>
      <Text style={{ color: colors.sageText, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}
