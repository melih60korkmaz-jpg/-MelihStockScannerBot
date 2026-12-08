import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, LayoutAnimation, Platform, UIManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { dur } from './theme';

/** Uygulama içi "Animasyonları azalt" seçeneği (sistem ayarından bağımsız ek seçenek; kalıcıdır). */
const APP_KEY = 'yaprak.reduceMotion';
let appReduce = false; let sysReduce = false;
const subs = new Set<(v: boolean) => void>();
const emit = () => subs.forEach((f) => f(appReduce || sysReduce));
AsyncStorage.getItem(APP_KEY).then((v) => { appReduce = v === '1'; emit(); }).catch(() => {});
export const getAppReduceMotion = () => appReduce;
export function setAppReduceMotion(v: boolean) { appReduce = v; AsyncStorage.setItem(APP_KEY, v ? '1' : '0').catch(() => {}); emit(); }

/** Sistem "Hareketi azalt" veya uygulama içi seçenek açıkken true döner; animasyonlar atlanır. */
export function useReduceMotion(): boolean {
  const [r, setR] = useState(appReduce || sysReduce);
  useEffect(() => {
    let alive = true;
    subs.add(setR);
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { sysReduce = v; if (alive) setR(appReduce || v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { sysReduce = v; emit(); });
    return () => { alive = false; subs.delete(setR); sub.remove(); };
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

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) { try { UIManager.setLayoutAnimationEnabledExperimental(true); } catch { /* yeni mimaride gerekmez */ } }
/** Sonraki düzen değişikliğini (liste sırası, ekleme/silme) yumuşak geçişle uygular; "Hareketi azalt" açıksa atlar. */
export function animateLayout() {
  if (appReduce || sysReduce) return;
  LayoutAnimation.configureNext(LayoutAnimation.create(dur.card, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
}

/** Tema/renk değişiminde arka planı kısa süre karıştırır (JS sürücü; yalnızca renk geçişi için). */
export function useColorFade(color: string, ms = 260): Animated.AnimatedInterpolation<string> {
  const reduce = useReduceMotion();
  const prev = useRef(color); const cur = useRef(color); const v = useRef(new Animated.Value(1)).current;
  if (cur.current !== color) { prev.current = cur.current; cur.current = color; v.setValue(reduce ? 1 : 0); if (!reduce) Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(); }
  return v.interpolate({ inputRange: [0, 1], outputRange: [prev.current, cur.current] });
}
