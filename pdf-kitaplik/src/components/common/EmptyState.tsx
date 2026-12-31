import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import { Button } from './Button';
import { Text } from './Text';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon, title, message, actionLabel, onAction }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <View style={[styles.badge, { backgroundColor: colors.card, borderColor: colors.divider }]}>
        <Ionicons name={icon} size={36} color={colors.accent} />
      </View>
      <Text variant="title" style={styles.center}>
        {title}
      </Text>
      <Text tone="secondary" style={[styles.center, styles.message]}>
        {message}
      </Text>
      {actionLabel && onAction && <Button label={actionLabel} icon="add" onPress={onAction} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  badge: { width: 84, height: 84, borderRadius: 42, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  message: { maxWidth: 320, marginBottom: spacing.sm },
});
