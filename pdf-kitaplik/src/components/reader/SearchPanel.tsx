import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { SearchMatch } from '../../services/pdf/protocol';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import { IconButton } from '../common/IconButton';
import { Text } from '../common/Text';

export interface SearchState {
  query: string;
  matches: SearchMatch[];
  done: boolean;
  index: number;
}

interface Props {
  state: SearchState | null;
  onSearch: (query: string) => void;
  onOpen: (index: number) => void;
}

export function SearchPanel({ state, onSearch, onOpen }: Props) {
  const { colors } = useTheme();
  const [query, setQuery] = useState(state?.query ?? '');
  const submit = () => query.trim().length > 1 && onSearch(query.trim());
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <TextInput
          autoFocus={!state}
          accessibilityLabel="Kitapta ara"
          placeholder="Kitapta ara (en az 2 harf)"
          placeholderTextColor={colors.textSecondary}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={submit}
          returnKeyType="search"
          autoCorrect={false}
          style={[styles.input, { color: colors.text, borderColor: colors.divider, backgroundColor: colors.card }]}
        />
        <IconButton icon="search" label="Ara" onPress={submit} accent />
      </View>
      {state && (
        <View style={styles.row}>
          {!state.done && <ActivityIndicator color={colors.accent} />}
          <Text variant="caption" tone="secondary">
            {state.done
              ? state.matches.length
                ? `${state.matches.length}${state.matches.length >= 200 ? '+' : ''} sonuç`
                : 'Sonuç yok. Taranmış sayfalarda aranabilir metin bulunmaz.'
              : `Aranıyor… ${state.matches.length} sonuç`}
          </Text>
        </View>
      )}
      <FlatList
        data={state?.matches ?? []}
        keyExtractor={(_, i) => String(i)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item, index }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpen(index)}
            style={[styles.result, { borderColor: colors.divider }]}>
            <Text variant="small" tone="accent">
              SAYFA {item.page}
            </Text>
            <Text variant="caption" numberOfLines={2}>
              …{item.before}
              <Text variant="caption" style={styles.match}>
                {item.match}
              </Text>
              {item.after}…
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm, flexShrink: 1, minHeight: 320 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: { flex: 1, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: 16 },
  result: { paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  match: { fontWeight: '800', backgroundColor: 'rgba(255,150,0,0.3)' },
});
