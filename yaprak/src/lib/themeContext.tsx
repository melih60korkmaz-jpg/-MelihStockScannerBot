import React, { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { applyTheme, ThemeMode } from './theme';

const KEY = 'yaprak.theme';
const Ctx = createContext<{ mode: ThemeMode; setMode: (m: ThemeMode) => void; dark: boolean }>({ mode: 'system', setMode: () => {}, dark: false });
export const useThemeMode = () => useContext(Ctx);

export function ThemeProvider({ children }: { children: (dark: boolean) => React.ReactNode }) {
  const sys = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [ready, setReady] = useState(false);
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => { if (v === 'light' || v === 'dark' || v === 'system') setModeState(v); }).finally(() => setReady(true)); }, []);
  const dark = mode === 'dark' || (mode === 'system' && sys === 'dark');
  applyTheme(dark);
  const setMode = (m: ThemeMode) => { setModeState(m); AsyncStorage.setItem(KEY, m).catch(() => {}); };
  if (!ready) return null;
  return <Ctx.Provider value={{ mode, setMode, dark }}>{children(dark)}</Ctx.Provider>;
}
