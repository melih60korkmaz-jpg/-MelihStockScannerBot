import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';

/** Sürüklenebilir ilerleme çubuğu; bırakınca sayfaya gider. */
export function ProgressSlider({ page, pageCount, onChange }: { page: number; pageCount: number; onChange: (page: number) => void }) {
  const { colors } = useTheme();
  const width = useRef(1);
  const origin = useRef(0);
  const [drag, setDrag] = useState<number | null>(null);
  const pageAt = (x: number) => Math.round(Math.min(1, Math.max(0, x / width.current)) * Math.max(pageCount - 1, 0)) + 1;
  const shown = drag ?? page;
  const fraction = pageCount > 1 ? (shown - 1) / (pageCount - 1) : 1;

  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel="Okuma ilerlemesi"
      accessibilityValue={{ text: `Sayfa ${shown} / ${pageCount}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(e.nativeEvent.actionName === 'increment' ? page + 1 : page - 1)}
      onLayout={(e) => (width.current = e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        origin.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
        setDrag(pageAt(e.nativeEvent.locationX));
      }}
      onResponderMove={(e) => setDrag(pageAt(e.nativeEvent.pageX - origin.current))}
      onResponderRelease={(e) => {
        onChange(pageAt(e.nativeEvent.pageX - origin.current));
        setDrag(null);
      }}
      style={styles.touch}>
      <View style={[styles.track, { backgroundColor: colors.divider }]}>
        <View style={{ width: `${fraction * 100}%`, height: '100%', backgroundColor: colors.accent }} />
      </View>
      <View style={[styles.thumb, { left: `${fraction * 100}%`, backgroundColor: colors.accent }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  touch: { flex: 1, height: 36, justifyContent: 'center', marginHorizontal: 8 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden', pointerEvents: 'none' },
  thumb: { position: 'absolute', width: 16, height: 16, borderRadius: 8, marginLeft: -8, pointerEvents: 'none' },
});
