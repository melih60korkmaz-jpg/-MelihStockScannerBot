import Constants from 'expo-constants';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { Chip } from '../../components/common/Chip';
import { Text } from '../../components/common/Text';
import { ReaderPreferences } from '../../components/reader/ReaderSettingsSheet';
import { useDatabase } from '../../features/library/DatabaseContext';
import { useLibrary } from '../../features/library/LibraryProvider';
import { useSettings } from '../../features/settings/SettingsProvider';
import { summarize } from '../../features/statistics/summary';
import { MAX_CONTENT_WIDTH, useResponsive } from '../../hooks/useResponsive';
import { createBackup, restoreBackup } from '../../services/backup/backup';
import { availableDiskSpace } from '../../services/storage/bookFiles';
import { spacing } from '../../theme/tokens';
import { formatBytes } from '../../utils/format';

export default function SettingsScreen() {
  const { books, reload } = useLibrary();
  const db = useDatabase();
  const [busy, setBusy] = useState(false);
  const { settings, updateSetting } = useSettings();
  const { padding } = useResponsive();
  const { total, totalBytes } = summarize(books);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (error) {
      Alert.alert('İşlem tamamlanamadı', error instanceof Error ? error.message : 'Lütfen tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  };
  const backup = () => run(async () => void (await createBackup(db)));
  const restore = () =>
    run(async () => {
      try {
        const result = await restoreBackup(db);
        if (result) Alert.alert('Geri yükleme tamamlandı', `${result.added} kitap eklendi, ${result.skipped} kitap zaten vardı.`);
      } finally {
        await reload();
      }
    });

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding }}>
      <View style={styles.content}>
        <Card style={styles.block}>
          <Text variant="heading">Kitaplık görünümü</Text>
          <View style={styles.row}>
            <Chip label="Raf" selected={settings.libraryView === 'shelf'} onPress={() => updateSetting('libraryView', 'shelf')} />
            <Chip label="Izgara" selected={settings.libraryView === 'grid'} onPress={() => updateSetting('libraryView', 'grid')} />
            <Chip label="Liste" selected={settings.libraryView === 'list'} onPress={() => updateSetting('libraryView', 'list')} />
          </View>
        </Card>
        <Card style={styles.block}>
          <Text variant="heading">Okuma ayarları</Text>
          <ReaderPreferences />
        </Card>
        <Card style={styles.block}>
          <Text variant="heading">Yedekleme</Text>
          <Text variant="caption" tone="secondary">
            Kitaplar, klasörler, yer imleri, notlar, vurgular ve okuma geçmişi tek dosyada yedeklenir. Geri yükleme
            mevcut kitaplığına ekler; hiçbir şeyi silmez.
          </Text>
          <Button label={busy ? 'Çalışıyor…' : 'Yedek al'} icon="share-outline" disabled={busy || total === 0} onPress={backup} />
          <Button label="Yedekten geri yükle" icon="download-outline" variant="secondary" disabled={busy} onPress={restore} />
        </Card>
        <Card style={styles.block}>
          <Text variant="heading">Depolama</Text>
          <Info label={`${total} kitap`} value={formatBytes(totalBytes)} />
          <Info label="Cihazda boş alan" value={formatBytes(availableDiskSpace())} />
        </Card>
        <Card style={styles.block}>
          <Text variant="heading">Gizlilik politikası</Text>
          <Text variant="caption" tone="secondary">
            PDF dosyaların, kitap bilgilerin ve ayarların yalnızca bu cihazda saklanır. Uygulama bunları hiçbir
            sunucuya göndermez; hesap, reklam ve analiz aracı kullanmaz. Cihazının sistem yedeği (ör. iCloud)
            açıksa uygulama verileri o yedeğe dahil olabilir.
          </Text>
          <Text variant="caption" tone="secondary">
            Fotoğraflarına yalnızca sen profil fotoğrafı seçtiğinde erişilir. Sesli okuma cihazın kendi ses motorunu
            kullanır. Yedek dosyası yalnızca senin seçtiğin yere kaydedilir ve şifreli değildir. Kitabı veya
            uygulamayı silmek ilgili verileri de siler.
          </Text>
        </Card>
        <Card style={styles.block}>
          <Text variant="heading">Hakkında</Text>
          <Info label="Uygulama" value="Raf – PDF Kitaplığım" />
          <Info label="Sürüm" value={Constants.expoConfig?.version ?? '—'} />
        </Card>
      </View>
    </ScrollView>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.info}>
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
      <Text variant="caption">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', gap: spacing.lg },
  block: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  info: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
});
