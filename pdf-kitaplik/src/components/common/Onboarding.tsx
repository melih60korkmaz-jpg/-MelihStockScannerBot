import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import { Button } from './Button';
import { Text } from './Text';

const PAGES = [
  { icon: 'library-outline', title: 'Kitaplığın rafta', body: "Dosyalar veya iCloud Drive'dan PDF ekle, klasörlere ayır. Kitapların kapak resimli sırtlarıyla rafta durur." },
  { icon: 'book-outline', title: 'Rahat oku', body: 'Yakınlaştır, yer imi ve not ekle, metni renklerle vurgula, kitabın içinde ara veya Türkçe sesle dinle.' },
  { icon: 'lock-closed-outline', title: 'Her şey cihazında', body: 'Hesap yok, reklam yok. PDF dosyaların hiçbir sunucuya gönderilmez.' },
] as const;

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { colors } = useTheme();
  const [index, setIndex] = useState(0);
  const page = PAGES[index];
  const last = index === PAGES.length - 1;
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.body}>
        <Ionicons name={page.icon} size={72} color={colors.accent} />
        <Text variant="largeTitle" style={styles.center}>
          {page.title}
        </Text>
        <Text tone="secondary" style={styles.center}>
          {page.body}
        </Text>
      </View>
      <View style={styles.dots}>
        {PAGES.map((p, i) => (
          <View key={p.title} style={[styles.dot, { backgroundColor: i === index ? colors.accent : colors.divider }]} />
        ))}
      </View>
      <Button label={last ? 'Başla' : 'Devam'} onPress={() => (last ? onDone() : setIndex(index + 1))} />
      {!last && <Button label="Atla" variant="secondary" onPress={onDone} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: spacing.xl, gap: spacing.md, width: '100%', maxWidth: 560, alignSelf: 'center' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  center: { textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
