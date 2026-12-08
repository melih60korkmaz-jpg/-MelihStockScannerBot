import React from 'react';
import { Pressable, Text } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { colors } from '../../src/lib/theme';
import { useAsync } from '../../src/lib/useAsync';
import { unreadCount } from '../../src/lib/api';

const icon = (c: string) => ({ color }: { color: unknown }) => <Text style={{ fontSize: 20, color: color as string }}>{c}</Text>;

export default function TabsLayout() {
  const router = useRouter();
  const unread = useAsync(unreadCount, []);
  const bell = (
    <Pressable onPress={() => router.push('/notifications')} style={{ paddingHorizontal: 16 }} accessibilityLabel="Bildirimler">
      <Text style={{ fontSize: 20 }}>🔔{unread.data ? <Text style={{ fontSize: 12, color: colors.danger }}> {unread.data}</Text> : null}</Text>
    </Pressable>
  );
  return (
    <Tabs screenOptions={{
      tabBarActiveTintColor: colors.brand, sceneStyle: { backgroundColor: colors.bg }, headerShadowVisible: false, headerStyle: { backgroundColor: colors.bg }, headerRight: () => bell,
      tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line }, headerTintColor: colors.ink, headerTitleStyle: { color: colors.ink }, tabBarInactiveTintColor: colors.sub,
    }}>
      <Tabs.Screen name="index" options={{ title: 'Yaprak', tabBarLabel: 'Ana Sayfa', tabBarIcon: icon('⌂') }} />
      <Tabs.Screen name="explore" options={{ title: 'Keşfet', tabBarIcon: icon('⌕') }} />
      <Tabs.Screen name="write" options={{ title: 'Yaz', tabBarIcon: icon('✎') }} />
      <Tabs.Screen name="library" options={{ title: 'Kitaplığım', tabBarIcon: icon('☰') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon('◉') }} />
    </Tabs>
  );
}
