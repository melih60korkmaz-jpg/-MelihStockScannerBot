import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';

import { useTheme } from '../../theme/ThemeProvider';

type Icon = keyof typeof Ionicons.glyphMap;

const TABS: { name: string; title: string; icon: Icon; activeIcon: Icon }[] = [
  { name: 'index', title: 'Ana Sayfa', icon: 'home-outline', activeIcon: 'home' },
  { name: 'library', title: 'Kitaplığım', icon: 'library-outline', activeIcon: 'library' },
  { name: 'discover', title: 'Keşfet', icon: 'compass-outline', activeIcon: 'compass' },
  { name: 'statistics', title: 'İstatistikler', icon: 'stats-chart-outline', activeIcon: 'stats-chart' },
  { name: 'profile', title: 'Profil', icon: 'person-outline', activeIcon: 'person' },
];

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.divider },
        tabBarLabelStyle: { fontSize: 10 },
      }}>
      {TABS.map(({ name, title, icon, activeIcon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ focused, color, size }) => (
              <Ionicons name={focused ? activeIcon : icon} color={color as string} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
