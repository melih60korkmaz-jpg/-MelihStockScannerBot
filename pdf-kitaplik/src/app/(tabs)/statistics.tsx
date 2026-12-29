import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '../../components/common/Card';
import { Chip } from '../../components/common/Chip';
import { ProgressBar } from '../../components/common/Progress';
import { Screen } from '../../components/common/Screen';
import { Text } from '../../components/common/Text';
import { BarChart } from '../../components/statistics/BarChart';
import { STATUS_LABELS, STATUS_ORDER } from '../../constants/labels';
import { useLibrary } from '../../features/library/LibraryProvider';
import { useSettings } from '../../features/settings/SettingsProvider';
import { formatDuration, lastDays, readingSummary } from '../../features/statistics/reading';
import { summarize } from '../../features/statistics/summary';
import { useResponsive } from '../../hooks/useResponsive';
import { spacing } from '../../theme/tokens';

export default function Statistics() {
  const { books, sessions } = useLibrary();
  const { settings } = useSettings();
  const { contentWidth, isTablet } = useResponsive();
  const [range, setRange] = useState<7 | 30>(7);
  const summary = summarize(books);
  const reading = readingSummary(sessions, books, settings.dailyGoalMinutes, Date.now());
  const perRow = isTablet ? 4 : 2;
  const tileWidth = (contentWidth - spacing.md * (perRow - 1)) / perRow;
  const tiles = [
    { label: 'Toplam kitap', value: String(summary.total) },
    { label: 'Tamamlanan', value: String(summary.completed) },
    { label: 'Okunmakta olan', value: String(summary.reading) },
    { label: 'Toplam okuma', value: formatDuration(reading.totalSeconds) },
    { label: 'Bugün', value: formatDuration(reading.todaySeconds) },
    { label: 'Okunan sayfa', value: String(reading.pagesRead) },
    { label: 'Okuma serisi', value: `${reading.streak} gün` },
    { label: 'Hedefe ulaşılan (7 gün)', value: `${reading.goalDaysThisWeek}/7` },
  ];

  return (
    <Screen>
      <Text variant="largeTitle">İstatistikler</Text>
      <View style={styles.tiles}>
        {tiles.map(({ label, value }) => (
          <Card key={label} style={{ width: tileWidth }}>
            <Text variant="title" adjustsFontSizeToFit numberOfLines={1}>
              {value}
            </Text>
            <Text variant="caption" tone="secondary">
              {label}
            </Text>
          </Card>
        ))}
      </View>

      <Card style={styles.list}>
        <Text variant="heading">Günlük okuma süresi</Text>
        <View style={styles.row}>
          <Chip label="Haftalık" selected={range === 7} onPress={() => setRange(7)} />
          <Chip label="Aylık" selected={range === 30} onPress={() => setRange(30)} />
        </View>
        <BarChart
          key={range}
          days={lastDays(sessions, range, Date.now())}
          goalSeconds={settings.dailyGoalMinutes * 60}
          labelEvery={range === 7 ? 1 : 7}
        />
        <Text variant="small" tone="secondary">
          Yalnızca okuyucuda etkileşim varken geçen süre sayılır; uygulama arka plandayken ölçüm durur.
        </Text>
      </Card>

      <Card style={styles.list}>
        <Text variant="heading">En çok okunan</Text>
        <Text variant="caption" tone="secondary">
          {reading.mostRead?.book
            ? `${reading.mostRead.book.title} · ${formatDuration(reading.mostRead.seconds)}`
            : 'Henüz okuma oturumu yok.'}
        </Text>
      </Card>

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
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  list: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
  status: { gap: spacing.xs },
  statusLabel: { flexDirection: 'row', justifyContent: 'space-between' },
});
