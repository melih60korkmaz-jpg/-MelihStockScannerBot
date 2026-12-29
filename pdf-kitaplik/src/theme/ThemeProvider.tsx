import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { useSettings } from '../features/settings/SettingsProvider';
import { darkPalette, lightPalette, type Palette } from './tokens';

interface Theme {
  colors: Palette;
  isDark: boolean;
}

const ThemeContext = createContext<Theme>({ colors: lightPalette, isDark: false });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const system = useColorScheme();
  const isDark = settings.themeMode === 'system' ? system === 'dark' : settings.themeMode === 'dark';

  // Uyarı pencereleri ve klavye gibi sistem bileşenleri de seçilen temayı izlesin.
  useEffect(() => {
    Appearance.setColorScheme?.(settings.themeMode === 'system' ? 'unspecified' : settings.themeMode);
  }, [settings.themeMode]);

  return (
    <ThemeContext.Provider value={{ colors: isDark ? darkPalette : lightPalette, isDark }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
