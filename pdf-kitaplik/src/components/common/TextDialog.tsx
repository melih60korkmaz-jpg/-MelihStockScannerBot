import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, TextInput, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import { Button } from './Button';
import { Card } from './Card';
import { Text } from './Text';

interface Props {
  title: string;
  label: string;
  initialValue?: string;
  multiline?: boolean;
  numeric?: boolean;
  /** Parola: gizli yazılır, boşluklar kırpılmaz. */
  secure?: boolean;
  maxLength?: number;
  validate?: (value: string) => string | null;
  onSubmit: (value: string) => void;
  onClose: () => void;
}

/** Alert.prompt yalnızca iOS'ta olduğu için kendi metin penceremiz. Açılacağı zaman render edilir. */
export function TextDialog({ title, label, initialValue = '', multiline, numeric, secure, maxLength = 40, validate, onSubmit, onClose }: Props) {
  const { colors } = useTheme();
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const problem = validate ? validate(value) : value.trim() ? null : `${label} boş olamaz`;
    if (problem) return setError(problem);
    onSubmit(secure ? value : value.trim());
    onClose();
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Card style={styles.card}>
          <Text variant="title">{title}</Text>
          <TextInput
            autoFocus
            accessibilityLabel={label}
            placeholder={label}
            placeholderTextColor={colors.textSecondary}
            value={value}
            maxLength={maxLength}
            multiline={multiline}
            secureTextEntry={secure}
            autoCapitalize={secure ? 'none' : undefined}
            keyboardType={numeric ? 'number-pad' : 'default'}
            onChangeText={(text) => {
              setValue(text);
              setError(null);
            }}
            onSubmitEditing={multiline ? undefined : submit}
            returnKeyType={multiline ? 'default' : 'done'}
            style={[styles.input, multiline && styles.multiline, { color: colors.text, borderColor: colors.divider }]}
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
              <Button label={secure ? 'Aç' : 'Kaydet'} onPress={submit} />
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
  multiline: { minHeight: 110, maxHeight: 220, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', gap: spacing.md },
});
