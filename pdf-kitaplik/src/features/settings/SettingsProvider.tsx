import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import { saveSetting } from '../../database/repositories/settingsRepository';
import type { SqlDb } from '../../database/types';
import type { Settings } from '../../types/models';

interface SettingsContextValue {
  settings: Settings;
  updateSetting<K extends keyof Settings>(key: K, value: Settings[K]): void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ db, initial, children }: { db: SqlDb; initial: Settings; children: ReactNode }) {
  const [settings, setSettings] = useState(initial);

  const updateSetting = useCallback<SettingsContextValue['updateSetting']>(
    (key, value) => {
      setSettings((current) => ({ ...current, [key]: value }));
      saveSetting(db, key, value).catch(() => Alert.alert('Ayar kaydedilemedi', 'Lütfen tekrar deneyin.'));
    },
    [db],
  );

  return <SettingsContext.Provider value={{ settings, updateSetting }}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('SettingsProvider eksik');
  return value;
}
