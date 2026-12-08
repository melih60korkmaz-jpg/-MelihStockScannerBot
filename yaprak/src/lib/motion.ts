import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, LayoutAnimation, Platform, UIManager } from 'react-native';
import { dur } from './theme';

/** Sistem "Hareketi azalt" tercihini izler; true iken animasyonlar atlanır. */
export function useReduceMotion(): boolean {
  const [r, setR] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setR(v)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setR);
    return () => { alive = false; sub.remove(); };
  }, []);
  return r;
}

/** Yalnızca transform/opacity (native driver) animasyonu: açılışta 0→1. */
export function useEntrance(delay = 0, duration = 320): { opacity: Animated.Value; y: Animated.Value } {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); return; }
    Animated.timing(v, { toValue: 1, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce]); // eslint-disable-line
  return { opacity: v, y: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) as unknown as Animated.Value };
}

let reduceNow = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduceNow = v; }).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { reduceNow = v; });
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) { try { UIManager.setLayoutAnimationEnabledExperimental(true); } catch { /* yeni mimaride gerekmez */ } }
/** Sonraki düzen değişikliğini (liste sırası, ekleme/silme) yumuşak geçişle uygular; "Hareketi azalt" açıksa atlar. */
export function animateLayout() {
  if (reduceNow) return;
  LayoutAnimation.configureNext(LayoutAnimation.create(dur.card, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
}

/** Tema/renk değişiminde arka planı kısa süre karıştırır (JS sürücü; yalnızca renk geçişi için). */
export function useColorFade(color: string, ms = 260): Animated.AnimatedInterpolation<string> {
  const reduce = useReduceMotion();
  const prev = useRef(color); const cur = useRef(color); const v = useRef(new Animated.Value(1)).current;
  if (cur.current !== color) { prev.current = cur.current; cur.current = color; v.setValue(reduce ? 1 : 0); if (!reduce) Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(); }
  return v.interpolate({ inputRange: [0, 1], outputRange: [prev.current, cur.current] });
}
