import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';

import { useSettings } from '../settings/SettingsProvider';

/** Sayfa çevrilince hışırtı ve hafif titreşim; ikisi de ayarlardan kapatılabilir. */
export function usePageFeedback() {
  const { settings } = useSettings();
  const player = useAudioPlayer(require('../../../assets/sounds/page-turn.wav'));

  useEffect(() => {
    // Sessiz moda uyulur ve kullanıcının dinlediği müzik kesilmez.
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }, []);

  return (silent: boolean) => {
    if (settings.pageSound && !silent) {
      player.volume = 0.85;
      player
        .seekTo(0)
        .then(() => player.play())
        .catch(() => {});
    }
    if (settings.pageHaptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };
}
