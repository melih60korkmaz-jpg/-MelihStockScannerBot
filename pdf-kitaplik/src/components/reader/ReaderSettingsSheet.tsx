import { Linking, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { useSettings } from '../../features/settings/SettingsProvider';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import type { Settings } from '../../types/models';
import { Button } from '../common/Button';
import { Chip } from '../common/Chip';
import { IconButton } from '../common/IconButton';
import { Text } from '../common/Text';

type ChoiceKey = 'readerTheme' | 'pageMode' | 'pageDirection' | 'pageTransition' | 'pageFit';

function Choice<K extends ChoiceKey>({ label, setting, options }: { label: string; setting: K; options: [Settings[K], string][] }) {
  const { settings, updateSetting } = useSettings();
  return (
    <View style={styles.group}>
      <Text variant="heading">{label}</Text>
      <View style={styles.row}>
        {options.map(([value, name]) => (
          <Chip key={value} label={name} selected={settings[setting] === value} onPress={() => updateSetting(setting, value)} />
        ))}
      </View>
    </View>
  );
}

/** Okuma tercihleri; hem okuyucuda hem genel ayarlarda kullanılır. */
export function ReaderPreferences() {
  const { settings, updateSetting } = useSettings();
  const { colors } = useTheme();
  const toggle = (key: 'twoPages' | 'keepAwake' | 'paperEffect' | 'landscapeSpread' | 'pageSound' | 'pageHaptic' | 'soundInSilent', label: string) => (
    <View style={styles.toggle}>
      <Text style={styles.flex}>{label}</Text>
      <Switch value={settings[key]} onValueChange={(value) => updateSetting(key, value)} trackColor={{ true: colors.accent }} accessibilityLabel={label} />
    </View>
  );
  const brightness = (delta: number) =>
    updateSetting('brightness', Math.round(Math.min(1, Math.max(0.5, settings.brightness + delta)) * 10) / 10);

  return (
    <View style={styles.all}>
      <Choice label="Okuma teması" setting="readerTheme" options={[['auto', 'Otomatik'], ['light', 'Açık'], ['dark', 'Koyu'], ['sepia', 'Sepya']]} />
      {toggle('paperEffect', 'Doğal kâğıt görünümü')}
      <Choice label="Geçiş biçimi" setting="pageMode" options={[['paged', 'Sayfa sayfa'], ['scroll', 'Dikey kaydırma']]} />
      <Choice label="Sayfaya sığdırma" setting="pageFit" options={[['width', 'Genişliğe'], ['page', 'Tam sayfa']]} />
      {settings.pageMode === 'paged' && (
        <>
          <Choice label="Sayfa yönü" setting="pageDirection" options={[['ltr', 'Soldan sağa'], ['rtl', 'Sağdan sola']]} />
          <Choice label="Sayfa animasyonu" setting="pageTransition" options={[['curl', 'Kıvrılma'], ['slide', 'Kaydırmalı'], ['none', 'Yok']]} />
          {toggle('landscapeSpread', 'Yatay tutunca açık kitap')}
          {toggle('twoPages', 'Dikeyde de çift sayfa')}
          {toggle('pageSound', 'Sayfa çevirme sesi')}
          {settings.pageSound && toggle('soundInSilent', 'Telefon sessizdeyken de çalsın')}
          {toggle('pageHaptic', 'Çevirirken hafif titreşim')}
          {settings.pageTransition === 'curl' && (
            <Text variant="small" tone="secondary">
              Yakınlaştırınca kaydırmayı sayfanın kenarından öteye sürdürerek veya kenara dokunarak çevirebilirsin.
            </Text>
          )}
        </>
      )}
      <View style={styles.toggle}>
        <Text style={styles.flex}>Sayfa parlaklığı</Text>
        <IconButton icon="remove-circle-outline" label="Parlaklığı azalt" onPress={() => brightness(-0.1)} />
        <Text>%{Math.round(settings.brightness * 100)}</Text>
        <IconButton icon="add-circle-outline" label="Parlaklığı artır" onPress={() => brightness(0.1)} />
      </View>
      {toggle('keepAwake', 'Okurken ekran kilitlenmesin')}
      <Button variant="secondary" icon="sunny-outline" label="Sistem ayarlarını aç" onPress={() => Linking.openSettings()} />
      <Text variant="small" tone="secondary">
        Koyu tema PDF içeriğinin renklerini değiştirmez; PDF’i özgün renkleriyle görmek için kâğıt görünümünü kapat. Sepya, sayfaya sıcak bir ton verir. Sayfa sayfa görünümde kenara dokunmak sayfayı çevirir, ortaya dokunmak araç çubuklarını açar.
        İki parmakla veya çift
        dokunarak yakınlaştırabilirsin.
      </Text>
    </View>
  );
}

export function ReaderSettingsScroll() {
  return (
    <ScrollView>
      <ReaderPreferences />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  all: { gap: spacing.lg, paddingBottom: spacing.md },
  group: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: spacing.sm },
});
