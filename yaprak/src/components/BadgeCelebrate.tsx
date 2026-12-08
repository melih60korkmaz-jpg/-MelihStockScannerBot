import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Icon } from './Icon';
import { colors } from '../lib/theme';
import { useReduceMotion } from '../lib/motion';
import { DISPLAY } from '../lib/fonts';
import type { BadgeRow } from '../lib/api';

/** Rozet kazanma: yaylı büyüme + dönen parıltılar (hareket azaltıldıysa yalnızca belirir). */
export function BadgeCelebrate({ badges, onClose }: { badges: BadgeRow[]; onClose: () => void }) {
  const reduce = useReduceMotion();
  const pop = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!badges.length) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (reduce) { pop.setValue(1); return; }
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 60, useNativeDriver: true }).start();
    const l = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 6000, easing: Easing.linear, useNativeDriver: true }));
    l.start(); return () => l.stop();
  }, [badges.length, reduce]); // eslint-disable-line
  if (!badges.length) return null;
  const b = badges[0];
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Kapat" style={{ flex: 1, backgroundColor: '#000A', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Animated.View style={{ alignItems: 'center', backgroundColor: colors.card, borderRadius: 24, padding: 28, width: '88%', transform: [{ scale: pop }], opacity: pop }}>
          <Animated.View style={{ position: 'absolute', top: 14, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
            {[0, 1, 2, 3, 4, 5].map((i) => <View key={i} style={{ position: 'absolute', transform: [{ rotate: `${i * 60}deg` }, { translateY: -48 }] }}><Icon name="sparkle" size={14} color={colors.accent} fill /></View>)}
          </Animated.View>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginTop: 20, borderWidth: 2, borderColor: colors.brand }}>
            <Icon name={b.kind === 'writer' ? 'feather' : 'book'} size={42} color={colors.brand} />
          </View>
          <Text style={{ color: colors.sub, marginTop: 16 }}>Yeni rozet kazandın!</Text>
          <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 22, fontFamily: DISPLAY, textAlign: 'center', marginTop: 4 }}>{b.name}</Text>
          <Text style={{ color: colors.sub, textAlign: 'center', marginTop: 6 }}>{b.description}</Text>
          {badges.length > 1 && <Text style={{ color: colors.brand, marginTop: 10 }}>+{badges.length - 1} rozet daha</Text>}
          <Text style={{ color: colors.brand, marginTop: 16, fontWeight: '600' }}>Devam et</Text>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}
