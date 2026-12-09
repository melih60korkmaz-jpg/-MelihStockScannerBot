import React, { useEffect, useRef } from 'react';
import { t } from '../../src/lib/i18n';
import { Animated } from 'react-native';
import { useReduceMotion } from '../../src/lib/motion';
import { Pressable, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { colors } from '../../src/lib/theme';
import { useAsync } from '../../src/lib/useAsync';
import { unreadCount } from '../../src/lib/api';
import { Icon, IconName } from '../../src/components/Icon';
import { Badge } from '../../src/components/Motion';
import { TabBar } from '../../src/components/TabBar';

function TabIcon({ n, color, focused }: { n: IconName; color: string; focused: boolean }) {
  const reduce = useReduceMotion(); const v = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => { if (reduce) v.setValue(focused ? 1 : 0); else Animated.spring(v, { toValue: focused ? 1 : 0, friction: 6, tension: 140, useNativeDriver: true }).start(); }, [focused]); // eslint-disable-line
  return <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) }] }}><Icon name={n} size={24} color={color} stroke={focused ? 2.2 : 1.7} /></Animated.View>;
}
const icon = (n: IconName) => ({ color, focused }: { color: unknown; focused: boolean }) => <TabIcon n={n} color={color as string} focused={focused} />;

export default function TabsLayout() {
  const router = useRouter();
  const unread = useAsync(unreadCount, []);
  const bell = (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
    <Pressable onPress={() => router.push('/(tabs)/profile')} style={{ paddingHorizontal: 8 }} accessibilityRole="button" accessibilityLabel="Profilim" hitSlop={10}>
      <Icon name="user" size={24} color={colors.ink} />
    </Pressable>
    <Pressable onPress={() => router.push('/notifications')} style={{ paddingHorizontal: 16 }} accessibilityRole="button" accessibilityLabel={unread.data ? `Bildirimler, ${unread.data} okunmamış` : 'Bildirimler'} hitSlop={10}>
      <View><Icon name="bell" size={24} color={colors.ink} /><Badge n={unread.data ?? 0} /></View>
    </Pressable>
    </View>
  );
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{
      tabBarActiveTintColor: colors.brand, sceneStyle: { backgroundColor: colors.bg }, headerShadowVisible: false, headerStyle: { backgroundColor: colors.bg }, headerRight: () => bell, animation: 'fade',
      tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line }, headerTintColor: colors.ink, headerTitleStyle: { color: colors.ink, fontFamily: 'Fraunces_600SemiBold' }, tabBarInactiveTintColor: colors.sub, tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
    }}>
      <Tabs.Screen name="index" options={{ title: t('app.name'), headerShown: false, tabBarLabel: t('tab.home'), tabBarIcon: icon('home') }} />
      <Tabs.Screen name="explore" options={{ title: t('tab.explore'), tabBarIcon: icon('search') }} />
      <Tabs.Screen name="write" options={{ title: t('tab.write'), tabBarIcon: icon('pen') }} />
      <Tabs.Screen name="community" options={{ title: t('tab.community'), tabBarIcon: icon('users') }} />
      <Tabs.Screen name="library" options={{ title: t('tab.library'), tabBarIcon: icon('library') }} />
      {/* Profil alt menüde değil; başlıktaki kişi simgesinden ve ana sayfadaki avatardan açılır. */}
      <Tabs.Screen name="profile" options={{ title: 'Profil', headerLeft: () => (<Pressable onPress={() => router.replace('/')} style={{ paddingHorizontal: 16 }} accessibilityRole="button" accessibilityLabel="Ana sayfaya dön" hitSlop={10}><Icon name="back" size={24} color={colors.ink} /></Pressable>) }} />
    </Tabs>
  );
}
