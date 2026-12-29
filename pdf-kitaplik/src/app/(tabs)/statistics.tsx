import { StyleSheet, View } from 'react-native';

import { Card } from '../../components/common/Card';
import { ProgressBar } from '../../components/common/Progress';
import { Screen } from '../../components/common/Screen';
import { Text } from '../../components/common/Text';
import { STATUS_LABELS, STATUS_ORDER } from '../../constants/labels';
import { useLibrary } from '../../features/library/LibraryProvider';
import { summarize } from '../../features/statistics/summary';
import { useResponsive } from '../../hooks/useResponsive';
import { spacing } from '../../theme/tokens';
import { formatBytes } from '../../utils/format';

export default function Statistics() {
  const { books } = useLibrary();
  const { contentWidth, isTablet } = useResponsive();
  const summary = summarize(books);
  const perRow = isTablet ? 4 : 2;
  const tileWidth = (contentWidth - spacing.md * (perRow - 1)) / perRow;
  const tiles = [
    { label: 'Toplam kitap', value: String(summary.total) },
    { label: 'Tamamlanan', value: String(summary.completed) },
    { label: 'Okunmakta olan', value: String(summary.reading) },
    { label: 'Kitaplık boyutu', value: formatBytes(summary.totalBytes) },
  ];

  return (
    <Screen>
      <Text variant="largeTitle">İstatistikler</Text>
      <View style={styles.tiles}>
        {tiles.map(({ label, value }) => (
          <Card key={label} style={{ width: tileWidth }}>
            <Text variant="largeTitle" adjustsFontSizeToFit numberOfLines={1}>
              {value}
            </Text>
            <Text variant="caption" tone="secondary">
              {label}
            </Text>
          </Card>
        ))}
      </View>
      <Card style={styles.list}>
        <Text variant="heading">Okuma durumu</Text>
        {STATUS_ORDER.map((status) => (
          <View key={status} style={styles.status}>
            <View style={styles.statusLabel}>
              <Text variant="caption">{STATUS_LABELS[status]}</Text>
              <Text variant="caption" tone="secondary">
                {summary[status]}
              </Text>
            </View>
            <ProgressBar value={summary.total ? summary[status] / summary.total : 0} />
          </View>
        ))}
      </Card>
      <Card style={styles.list}>
        <Text variant="heading">Okuma süresi</Text>
        <Text variant="caption" tone="secondary">
          Günlük ve haftalık süre, okunan sayfa ve okuma serisi, gerçek okuma oturumlarından hesaplanacak. PDF
          okuyucu henüz eklenmediği için kayıtlı oturum yok.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  list: { gap: spacing.md },
  status: { gap: spacing.xs },
  statusLabel: { flexDirection: 'row', justifyContent: 'space-between' },
});
