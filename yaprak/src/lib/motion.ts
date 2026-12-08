import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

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
