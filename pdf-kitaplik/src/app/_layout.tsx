import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { migrate } from '../database/migrations';
import { listBooks } from '../database/repositories/bookRepository';
import { listFolders } from '../database/repositories/folderRepository';
import { listSessions } from '../database/repositories/sessionRepository';
import { loadSettings } from '../database/repositories/settingsRepository';
import { Onboarding } from '../components/common/Onboarding';
import { CoverGenerator } from '../features/library/CoverGenerator';
import { LibraryProvider } from '../features/library/LibraryProvider';
import { SettingsProvider, useSettings } from '../features/settings/SettingsProvider';
import { cleanUpTempFiles } from '../services/storage/bookFiles';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';
import type { Book, Collection, ReadingSession, Settings } from '../types/models';

SplashScreen.preventAutoHideAsync();

// Hızlı yenilemede aynı veritabanı iki kez açılıp geçiş yarışmasın diye tek söz tutulur.
let databasePromise: Promise<SQLiteDatabase> | null = null;

function openLibraryDatabase() {
  databasePromise ??= openDatabaseAsync('raf.db')
    .then(async (db) => {
      await migrate(db);
      return db;
    })
    .catch((error) => {
      databasePromise = null;
      throw error;
    });
  return databasePromise;
}

interface Boot {
  db: SQLiteDatabase;
  books: Book[];
  folders: Collection[];
  sessions: ReadingSession[];
  settings: Settings;
}

/** Tema ve veritabanı hazır olmadan da görünebilen sade hata ekranı. */
function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.error}>
      <Text style={styles.errorTitle}>Bir şeyler ters gitti</Text>
      <Text style={styles.errorMessage}>{message}</Text>
      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.errorButton}>
        <Text style={styles.errorButtonText}>Tekrar dene</Text>
      </Pressable>
    </View>
  );
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <ErrorScreen message={error.message} onRetry={retry} />;
}

export default function RootLayout() {
  const [boot, setBoot] = useState<Boot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(async () => {
    setError(null);
    try {
      const db = await openLibraryDatabase();
      try {
        cleanUpTempFiles();
      } catch {
        // Temizlik yapılamaması açılışı engellemez.
      }
      const [books, folders, sessions, settings] = await Promise.all([
        listBooks(db), listFolders(db), listSessions(db), loadSettings(db),
      ]);
      setBoot({ db, books, folders, sessions, settings });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      SplashScreen.hideAsync();
    }
  }, []);

  useEffect(() => {
    start();
  }, [start]);

  if (error) return <ErrorScreen message={`Kitaplık açılamadı: ${error}`} onRetry={start} />;
  if (!boot) return null;

  return (
    <SafeAreaProvider>
      <SettingsProvider db={boot.db} initial={boot.settings}>
        <ThemeProvider>
          <LibraryProvider db={boot.db} initial={boot.books} initialFolders={boot.folders} initialSessions={boot.sessions}>
            <Navigation />
            <CoverGenerator />
          </LibraryProvider>
        </ThemeProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}

function Navigation() {
  const { colors, isDark } = useTheme();
  const { settings, updateSetting } = useSettings();
  const base = isDark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.divider,
    },
  };
  if (!settings.onboardingDone) return <Onboarding onDone={() => updateSetting('onboardingDone', true)} />;
  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal', headerShadowVisible: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="book/[bookId]" options={{ title: '' }} />
        <Stack.Screen name="reader/[bookId]" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="folder/[folderId]" options={{ title: '' }} />
        <Stack.Screen name="settings/index" options={{ title: 'Ayarlar' }} />
        <Stack.Screen name="import" options={{ presentation: 'modal', title: 'PDF ekle' }} />
      </Stack>
    </NavigationThemeProvider>
  );
}

const styles = StyleSheet.create({
  error: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12, backgroundColor: '#F7F6F2' },
  errorTitle: { fontSize: 20, fontWeight: '700', color: '#20221F' },
  errorMessage: { fontSize: 14, color: '#5F605A', textAlign: 'center' },
  errorButton: { backgroundColor: '#B99A65', paddingHorizontal: 24, paddingVertical: 14, borderRadius: 999 },
  errorButtonText: { color: '#20221F', fontWeight: '600' },
});
