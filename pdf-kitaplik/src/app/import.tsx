import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { Text } from '../components/common/Text';
import { useLibrary } from '../features/library/LibraryProvider';
import type { ImportResult } from '../services/file-import/importPdf';
import { useTheme } from '../theme/ThemeProvider';
import { spacing } from '../theme/tokens';

const ICONS = {
  added: 'checkmark-circle',
  duplicate: 'copy-outline',
  invalid: 'alert-circle',
  failed: 'alert-circle',
  cancelled: 'close-circle-outline',
} as const;

function describe(result: ImportResult): string {
  switch (result.status) {
    case 'added':
      return 'Kitaplığa eklendi';
    case 'duplicate':
      return `Zaten kitaplıkta: ${result.existingTitle}`;
    case 'invalid':
      return 'Geçerli bir PDF dosyası değil';
    case 'cancelled':
      return 'İptal edildi';
    case 'failed':
      return `Eklenemedi: ${result.message}`;
  }
}

/** Seçicinin önbellekte bıraktığı kopyayı siler; kullanıcının asıl dosyasına dokunmaz. */
function discardCacheCopy(uri: string) {
  try {
    new File(uri).delete();
  } catch {
    // Önbelleği sistem de temizler.
  }
}

export default function ImportScreen() {
  const { importFile, folders } = useLibrary();
  const { folderId } = useLocalSearchParams<{ folderId?: string }>();
  const folder = folders.find((item) => item.id === folderId) ?? null;
  const { colors } = useTheme();
  const [progress, setProgress] = useState<{ done: number; total: number; name: string } | null>(null);
  const [results, setResults] = useState<ImportResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const cancelled = useRef(false);

  // Ekran kapanırsa süren aktarım da iptal olur.
  useEffect(() => () => void (cancelled.current = true), []);

  const pick = async () => {
    setBusy(true);
    setMessage(null);
    cancelled.current = false;
    try {
      const selection = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (selection.canceled) return;
      setResults([]);
      for (const [index, asset] of selection.assets.entries()) {
        setProgress({ done: index, total: selection.assets.length, name: asset.name });
        const result = await importFile(asset, () => cancelled.current, folder?.id ?? null);
        discardCacheCopy(asset.uri);
        setResults((current) => [...current, result]);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setProgress(null);
      setBusy(false);
    }
  };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.container}>
      <Stack.Screen options={{ gestureEnabled: !busy }} />
      <View style={styles.intro}>
        <Ionicons name="document-text-outline" size={48} color={colors.accent} />
        <Text variant="title" style={styles.center}>
          {folder ? `"${folder.name}" klasörüne PDF ekle` : 'Kitaplığına PDF ekle'}
        </Text>
        <Text tone="secondary" style={styles.center}>
          Dosyalar, iCloud Drive veya diğer dosya sağlayıcılarından seçebilirsin. Dosyanın bir kopyası yalnızca bu
          cihazda saklanır.
        </Text>
      </View>

      {progress ? (
        <Card style={styles.progress}>
          <ActivityIndicator color={colors.accent} />
          <Text variant="caption" numberOfLines={2} style={styles.center}>
            {progress.done + 1} / {progress.total} · {progress.name}
          </Text>
          <Button variant="secondary" label="İptal et" onPress={() => (cancelled.current = true)} />
        </Card>
      ) : (
        <Button label={results.length ? 'Başka PDF seç' : 'PDF seç'} icon="folder-open-outline" onPress={pick} disabled={busy} />
      )}

      {message && (
        <Text tone="danger" style={styles.center}>
          Dosya seçilemedi: {message}
        </Text>
      )}

      {results.map((result, index) => (
        <Card key={index} style={styles.result}>
          <Ionicons
            name={ICONS[result.status]}
            size={22}
            color={result.status === 'added' ? colors.success : result.status === 'failed' || result.status === 'invalid' ? colors.danger : colors.textSecondary}
          />
          <View style={styles.flex}>
            <Text variant="caption" numberOfLines={2}>
              {result.name}
            </Text>
            <Text variant="small" tone="secondary">
              {describe(result)}
            </Text>
          </View>
        </Card>
      ))}

      {!busy && results.some((r) => r.status === 'added') && (
        <Button variant="secondary" label={folder ? 'Klasöre dön' : 'Kitaplığa git'} onPress={() =>
          folder ? router.back() : router.dismissTo('/library')
        } />
      )}
      {!busy && <Button variant="secondary" label="Kapat" onPress={() => router.back()} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: spacing.xl, gap: spacing.md, width: '100%', maxWidth: 560, alignSelf: 'center' },
  intro: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  center: { textAlign: 'center' },
  progress: { gap: spacing.md },
  result: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
