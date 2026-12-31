import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { SpeechController, SpeechState } from '../../features/audio/speechController';
import { useSettings } from '../../features/settings/SettingsProvider';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import { IconButton } from '../common/IconButton';
import { Sheet } from '../common/Sheet';
import { Text } from '../common/Text';

const RATES = [0.75, 1, 1.25, 1.5, 1.75];

export function AudioBar({ state, controller, page }: { state: SpeechState; controller: SpeechController; page: number }) {
  const { settings, updateSetting } = useSettings();
  const { colors } = useTheme();
  const [voices, setVoices] = useState<Speech.Voice[] | null>(null);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    Speech.getAvailableVoicesAsync().then(
      (all) => setVoices(all.filter((v) => v.language.toLowerCase().startsWith('tr'))),
      () => setVoices([]),
    );
  }, []);

  const playing = state.status === 'playing';
  const toggle = () => (playing ? controller.pause() : state.status === 'paused' ? controller.resume() : controller.start(page));
  const nextRate = RATES[(RATES.indexOf(settings.speechRate) + 1) % RATES.length];

  return (
    <View style={[styles.bar, { backgroundColor: colors.card, borderColor: colors.divider }]}>
      {state.notice && (
        <Text variant="caption" tone="danger" style={styles.center}>
          {state.notice}
        </Text>
      )}
      <View style={styles.controls}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Okuma hızı ${settings.speechRate}`} onPress={() => updateSetting('speechRate', nextRate)} style={styles.rate}>
          <Text variant="heading" tone="accent">
            {String(settings.speechRate).replace('.', ',')}×
          </Text>
        </Pressable>
        <IconButton icon="play-skip-back" label="Önceki cümle" onPress={() => controller.skip(-1)} />
        {state.status === 'loading' ? (
          <ActivityIndicator color={colors.accent} style={styles.rate} />
        ) : (
          <IconButton icon={playing ? 'pause' : 'play'} label={playing ? 'Duraklat' : 'Sesli oku'} onPress={toggle} accent />
        )}
        <IconButton icon="play-skip-forward" label="Sonraki cümle" onPress={() => controller.skip(1)} />
        <IconButton icon="stop" label="Durdur" onPress={() => controller.stop()} />
        <IconButton icon="mic-outline" label="Ses seç" onPress={() => setPicking(true)} />
      </View>
      <Text variant="small" tone="secondary" style={styles.center}>
        {state.total ? `Sayfa ${state.page} · cümle ${state.index + 1}/${state.total}` : `Sayfa ${page}’den başlar`} · Ses
        gelmiyorsa sessiz anahtarını ve ses düzeyini kontrol et.
      </Text>
      {picking && (
        <Sheet title="Türkçe sesler" onClose={() => setPicking(false)}>
          <ScrollView>
            {[{ identifier: '', name: 'Sistem varsayılanı', quality: '', language: 'tr-TR' }, ...(voices ?? [])].map((voice) => (
              <Pressable
                key={voice.identifier}
                accessibilityRole="button"
                onPress={() => {
                  updateSetting('speechVoice', voice.identifier);
                  setPicking(false);
                }}
                style={[styles.voice, { borderColor: colors.divider }]}>
                <Text style={styles.flex}>
                  {voice.name}
                  {voice.quality === 'Enhanced' ? ' (gelişmiş)' : ''}
                </Text>
                {settings.speechVoice === voice.identifier && <Text tone="accent">✓</Text>}
              </Pressable>
            ))}
            {voices?.length === 0 && (
              <Text variant="caption" tone="secondary">
                Cihazda Türkçe ses bulunamadı. iOS: Ayarlar › Erişilebilirlik › Seslendirilen İçerik › Sesler.
              </Text>
            )}
          </ScrollView>
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: 2 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  rate: { width: 52, height: 44, alignItems: 'center', justifyContent: 'center' },
  voice: { flexDirection: 'row', minHeight: 48, alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
});
