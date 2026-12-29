import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatDuration } from '../../features/statistics/reading';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import { Text } from '../common/Text';

const HEIGHT = 120;

interface Props {
  days: { time: number; seconds: number }[];
  goalSeconds: number;
  /** Kaçta bir gün etiketlenecek. */
  labelEvery: number;
}

const dayLabel = (time: number, short: boolean) =>
  new Date(time).toLocaleDateString('tr-TR', short ? { weekday: 'short' } : { day: 'numeric', month: 'short' });

/** Günlük okuma süresi: tek seri, tek eksen; kesikli çizgi günlük hedef. Çubuğa dokununca değer görünür. */
export function BarChart({ days, goalSeconds, labelEvery }: Props) {
  const { colors } = useTheme();
  const [selected, setSelected] = useState(days.length - 1);
  const max = Math.max(goalSeconds, ...days.map((d) => d.seconds));
  const short = days.length <= 7;
  const picked = days[Math.min(selected, days.length - 1)];

  return (
    <View style={styles.chart}>
      <Text variant="caption" tone="secondary">
        {new Date(picked.time).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}: {formatDuration(picked.seconds)}
      </Text>
      <View style={[styles.plot, { borderColor: colors.textSecondary }]}>
        <View style={[styles.goal, { bottom: (goalSeconds / max) * HEIGHT, borderColor: colors.textSecondary }]} />
        {days.map((day, i) => (
          <Pressable
            key={day.time}
            accessibilityRole="button"
            accessibilityLabel={`${dayLabel(day.time, false)}: ${formatDuration(day.seconds)}`}
            onPress={() => setSelected(i)}
            style={styles.column}>
            <View
              style={[
                styles.bar,
                {
                  height: day.seconds ? Math.max(3, (day.seconds / max) * HEIGHT) : 0,
                  backgroundColor: colors.chart,
                  opacity: i === selected ? 1 : 0.65,
                },
              ]}
            />
          </Pressable>
        ))}
      </View>
      <View style={styles.labels}>
        {days.map((day, i) => (
          <View key={day.time} style={styles.column}>
            {(days.length - 1 - i) % labelEvery === 0 && (
              <Text variant="small" tone="secondary" numberOfLines={1} style={[styles.label, short ? null : styles.wide]}>
                {dayLabel(day.time, short)}
              </Text>
            )}
          </View>
        ))}
      </View>
      <Text variant="small" tone="secondary">
        Kesikli çizgi: günlük hedef ({formatDuration(goalSeconds)})
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: spacing.sm },
  plot: { height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 2, borderBottomWidth: 1 },
  goal: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed', opacity: 0.6 },
  column: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '100%', maxWidth: 24, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  labels: { flexDirection: 'row', gap: 2, height: 18 },
  label: { position: 'absolute', width: 40, textAlign: 'center' },
  wide: { width: 48 },
});
