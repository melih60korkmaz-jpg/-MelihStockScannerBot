import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, TextInput, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { Text } from '../common/Text';

interface Props {
  title: string;
  initialName?: string;
  validate: (name: string) => string | null;
  onSubmit: (name: string) => void;
  onClose: () => void;
}

/** Alert.prompt yalnızca iOS'ta olduğu için kendi ad penceremiz. Açılacağı zaman render edilir. */
export function NameDialog({ title, initialName = '', validate, onSubmit, onClose }: Props) {
  const { colors } = useTheme();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const problem = validate(name);
    if (problem) return setError(problem);
    onSubmit(name.trim());
    onClose();
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Card style={styles.card}>
          <Text variant="title">{title}</Text>
          <TextInput
            autoFocus
            accessibilityLabel="Klasör adı"
            placeholder="Klasör adı"
            placeholderTextColor={colors.textSecondary}
            value={name}
            maxLength={40}
            onChangeText={(value) => {
              setName(value);
              setError(null);
            }}
            onSubmitEditing={submit}
            returnKeyType="done"
            style={[styles.input, { color: colors.text, borderColor: colors.divider }]}
          />
          {error && (
            <Text variant="caption" tone="danger">
              {error}
            </Text>
          )}
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button label="Vazgeç" variant="secondary" onPress={onClose} />
            </View>
            <View style={styles.flex}>
              <Button label="Kaydet" onPress={submit} />
            </View>
          </View>
        </Card>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: 'rgba(0,0,0,0.45)' },
  card: { gap: spacing.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
  input: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: 16 },
  actions: { flexDirection: 'row', gap: spacing.md },
});
