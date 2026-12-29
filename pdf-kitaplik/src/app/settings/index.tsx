import Constants from 'expo-constants';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Card } from '../../components/common/Card';
import { Chip } from '../../components/common/Chip';
import { Text } from '../../components/common/Text';
import { useLibrary } from '../../features/library/LibraryProvider';
import { useSettings } from '../../features/settings/SettingsProvider';
import { summarize } from '../../features/statistics/summary';
import { MAX_CONTENT_WIDTH, useResponsive } from '../../hooks/useResponsive';
import { availableDiskSpace } from '../../services/storage/bookFiles';
import { spacing } from '../../theme/tokens';
import { formatBytes } from '../../utils/format';

export default function SettingsScreen() {
  const { books } = useLibrary();
  const { settings, updateSetting } = useSettings();
  const { padding } = useResponsive();
  const { total, totalBytes } = summarize(books);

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
          <Text variant="heading">Depolama</Text>
          <Info label={`${total} kitap`} value={formatBytes(totalBytes)} />
          <Info label="Cihazda boş alan" value={formatBytes(availableDiskSpace())} />
        </Card>
        <Card style={styles.block}>
          <Text variant="heading">Gizlilik</Text>
          <Text variant="caption" tone="secondary">
            PDF dosyaların, kitap bilgilerin ve ayarların yalnızca bu cihazda saklanır. Uygulama bunları hiçbir
            sunucuya göndermez; hesap, reklam ve analiz aracı kullanmaz. Cihazının sistem yedeği (ör. iCloud)
            açıksa uygulama verileri o yedeğe dahil olabilir.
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
  row: { flexDirection: 'row', gap: spacing.sm },
  info: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
});
