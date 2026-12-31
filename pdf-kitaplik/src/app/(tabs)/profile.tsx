import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { Chip } from '../../components/common/Chip';
import { IconButton } from '../../components/common/IconButton';
import { Screen } from '../../components/common/Screen';
import { Text } from '../../components/common/Text';
import { useSettings } from '../../features/settings/SettingsProvider';
import { fileUri, saveProfilePhoto } from '../../services/storage/bookFiles';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import type { ThemeMode } from '../../types/models';
import { initials } from '../../utils/format';

const THEMES: { key: ThemeMode; label: string }[] = [
  { key: 'system', label: 'Otomatik' },
  { key: 'light', label: 'Açık' },
  { key: 'dark', label: 'Koyu' },
];

export default function Profile() {
  const { settings, updateSetting } = useSettings();
  const { colors } = useTheme();
  const [name, setName] = useState(settings.userName);
  const goal = settings.dailyGoalMinutes;

  const pickPhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
      if (!result.canceled) {
        updateSetting('profilePhoto', await saveProfilePhoto(result.assets[0].uri, settings.profilePhoto));
      }
    } catch {
      Alert.alert('Fotoğraf eklenemedi', 'Fotoğraflara erişim iznini kontrol edip tekrar deneyin.');
    }
  };

  return (
    <Screen>
      <Text variant="largeTitle">Profil</Text>
      <Card style={styles.identity}>
        <Pressable accessibilityRole="button" accessibilityLabel="Profil fotoğrafı seç" onPress={pickPhoto} style={[styles.avatar, { backgroundColor: colors.background }]}>
          {settings.profilePhoto ? (
            <Image source={{ uri: fileUri(settings.profilePhoto) }} style={styles.avatar} />
          ) : name.trim() ? (
            <Text variant="title" tone="accent">
              {initials(name)}
            </Text>
          ) : (
            <Ionicons name="person-outline" size={24} color={colors.accent} />
          )}
        </Pressable>
        <TextInput
          accessibilityLabel="Adın"
          placeholder="Adını yaz"
          placeholderTextColor={colors.textSecondary}
          value={name}
          onChangeText={setName}
          onEndEditing={() => updateSetting('userName', name.trim())}
          maxLength={40}
          returnKeyType="done"
          style={[styles.input, { color: colors.text, borderColor: colors.divider }]}
        />
      </Card>

      <Card style={styles.block}>
        <Text variant="heading">Tema</Text>
        <View style={styles.row}>
          {THEMES.map(({ key, label }) => (
            <Chip key={key} label={label} selected={settings.themeMode === key} onPress={() => updateSetting('themeMode', key)} />
          ))}
        </View>
      </Card>

      <Card style={styles.block}>
        <Text variant="heading">Günlük okuma hedefi</Text>
        <View style={styles.stepper}>
          <IconButton icon="remove-circle-outline" label="Hedefi azalt" onPress={() => updateSetting('dailyGoalMinutes', Math.max(5, goal - 5))} />
          <Text variant="title">{goal} dakika</Text>
          <IconButton icon="add-circle-outline" label="Hedefi artır" onPress={() => updateSetting('dailyGoalMinutes', Math.min(240, goal + 5))} />
        </View>
      </Card>

      <Button variant="secondary" icon="settings-outline" label="Ayarlar" onPress={() => router.push('/settings')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, fontSize: 16, borderBottomWidth: 1, paddingVertical: spacing.sm, borderRadius: radius.sm },
  block: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
