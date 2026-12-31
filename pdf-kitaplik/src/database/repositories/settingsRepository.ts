import type { Settings } from '../../types/models.ts';
import type { SqlDb } from '../types.ts';

export const DEFAULT_SETTINGS: Settings = {
  themeMode: 'system',
  userName: '',
  dailyGoalMinutes: 20,
  libraryView: 'shelf',
  readerTheme: 'auto',
  pageMode: 'paged',
  pageDirection: 'ltr',
  pageTransition: 'curl',
  pageFit: 'width',
  twoPages: false,
  paperEffect: true,
  landscapeSpread: true,
  pageSound: true,
  pageHaptic: true,
  soundInSilent: false,
  brightness: 1,
  keepAwake: true,
  speechRate: 1,
  speechVoice: '',
  onboardingDone: false,
  profilePhoto: '',
};

export async function loadSettings(db: SqlDb): Promise<Settings> {
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings', []);
  const stored: Record<string, unknown> = {};
  for (const { key, value } of rows) {
    if (!(key in DEFAULT_SETTINGS)) continue;
    try {
      stored[key] = JSON.parse(value);
    } catch {
      // Bozuk tek bir ayar uygulamanın açılmasını engellemesin; varsayılan kullanılır.
    }
  }
  return { ...DEFAULT_SETTINGS, ...(stored as Partial<Settings>) };
}

export async function saveSetting<K extends keyof Settings>(db: SqlDb, key: K, value: Settings[K]): Promise<void> {
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, JSON.stringify(value)],
  );
}
