import { t } from '../lib/i18n';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, dur, shadow } from '../lib/theme';
import { Icon, IconName } from './Icon';
import { useReduceMotion } from '../lib/motion';
import { useThemeMode } from '../lib/themeContext';

const ICONS: Record<string, IconName> = { index: 'home', explore: 'compass', community: 'users', write: 'pen', library: 'library', profile: 'user' };
const LABELS: Record<string, string> = { index: t('tab.home'), explore: t('tab.explore'), community: t('tab.community'), write: t('tab.write'), library: t('tab.library'), profile: t('tab.profile') };

/** Alt gezinme: yuvarlatılmış üst köşeler, kayarak hareket eden aktif gösterge, seçili ikonda hafif büyüme; "Yaz" sekmesi özel vurgulu. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const { dark } = useThemeMode();
  const [w, setW] = useState(0);
  const routes = state.routes.filter((r) => r.name !== 'profile'); // Profil alt menüde yok; başlıktaki kişi simgesinden açılır
  const cur = routes.findIndex((r) => r.key === state.routes[state.index]?.key); const hidden = cur < 0; const ci = Math.max(cur, 0);
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) x.setValue(ci);
    else Animated.timing(x, { toValue: ci, duration: dur.screen, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [ci, reduce]); // eslint-disable-line
  const n = routes.length; const cell = w / n;
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  return (
    <View style={[{ backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: Math.max(insets.bottom, 8), paddingTop: 8, paddingHorizontal: 4 }, shadow(dark)]}>
      <View onLayout={onLayout} style={{ flexDirection: 'row' }} accessibilityRole="tablist">
        {w > 0 && !hidden && <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: cell, alignItems: 'center', transform: [{ translateX: x.interpolate({ inputRange: [0, n - 1], outputRange: [0, cell * (n - 1)] }) }] }}>
          <View style={{ width: Math.min(cell - 10, 76), flex: 1, borderRadius: 18, backgroundColor: colors.lavenderTint }} />
        </Animated.View>}
        {routes.map((r, i) => {
          const on = !hidden && cur === i; const name = r.name;
          const write = name === 'write';
          const press = () => {
            const ev = emitter.emit({ type: 'tabPress', target: r.key, canPreventDefault: true });
            if (!on && !ev.defaultPrevented) { Haptics.selectionAsync().catch(() => {}); navigateToTab(r.key); }
          };
          return <Tab key={r.key} on={on} write={write} icon={ICONS[name] ?? 'leaf'} label={LABELS[name] ?? name} onPress={press} onLong={() => { emitter.emit({ type: 'tabLongPress', target: r.key }); }} reduce={reduce} />;
        })}
      </View>
    </View>
  );
}

function Tab({ on, write, icon, label, onPress, onLong, reduce }: { on: boolean; write: boolean; icon: IconName; label: string; onPress: () => void; onLong: () => void; reduce: boolean }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { if (reduce) v.setValue(on ? 1 : 0); else Animated.timing(v, { toValue: on ? 1 : 0, duration: dur.icon, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [on, reduce]); // eslint-disable-line
  const fg = on ? colors.brand : colors.sub;
  return (
    <Pressable onPress={onPress} onLongPress={onLong} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} style={{ flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
      <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }] }}>
        {write
          ? <View style={{ width: 38, height: 30, borderRadius: 15, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}><Icon name="pen" size={20} color={colors.onBrand} stroke={on ? 2.2 : 1.9} /></View>
          : <Icon name={icon} size={23} color={fg} stroke={on ? 2.2 : 1.7} fill={false} />}
      </Animated.View>
      <Text numberOfLines={1} style={{ fontSize: 10.5, fontWeight: on ? '700' : '500', color: write ? colors.brand : fg }}>{label}</Text>
    </Pressable>
  );
}
