import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { STATUS_LABELS } from '../../constants/labels';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import type { Book } from '../../types/models';
import { formatBytes } from '../../utils/format';
import { Text } from '../common/Text';
import { BookCover } from './BookCover';

export const openBook = (book: Book) => router.push({ pathname: '/book/[bookId]', params: { bookId: book.id } });

export const pageLabel = (book: Book) => (book.pageCount ? `${book.pageCount} sayfa` : formatBytes(book.fileSize));

interface ItemProps {
  book: Book;
  /** Verilmezse kitap detayını açar; seçim modunda seçimi değiştirir. */
  onPress?: (book: Book) => void;
  selected?: boolean;
}

export function BookTile({ book, width, onPress = openBook, selected }: ItemProps & { width: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${book.title}, ${book.author}`}
      accessibilityState={{ selected }}
      onPress={() => onPress(book)}
      style={({ pressed }) => [{ width, gap: 3, opacity: pressed || selected === false ? 0.6 : 1 }]}>
      <BookCover book={book} width={width} />
      <Text variant="caption" numberOfLines={1} style={styles.tileTitle}>
        {book.title}
      </Text>
      <Text variant="small" tone="secondary" numberOfLines={1}>
        {book.author}
      </Text>
      <Text variant="small" tone="secondary" numberOfLines={1}>
        {pageLabel(book)}
      </Text>
    </Pressable>
  );
}

export function BookRow({ book, onPress = openBook, selected }: ItemProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${book.title}, ${book.author}`}
      accessibilityState={{ selected }}
      onPress={() => onPress(book)}
      style={({ pressed }) => [styles.row, { borderColor: colors.divider, opacity: pressed ? 0.75 : 1 }]}>
      <BookCover book={book} width={52} />
      <View style={styles.rowText}>
        <Text variant="heading" numberOfLines={2}>
          {book.title}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {book.author}
        </Text>
        <Text variant="small" tone="secondary">
          {STATUS_LABELS[book.readingStatus]} · {pageLabel(book)}
        </Text>
      </View>
      {book.isFavorite && <Ionicons name="heart" size={16} color={colors.accent} />}
      <Ionicons
        name={selected === undefined ? 'chevron-forward' : selected ? 'checkmark-circle' : 'ellipse-outline'}
        size={selected === undefined ? 18 : 24}
        color={selected ? colors.accent : colors.textSecondary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tileTitle: { fontWeight: '600', marginTop: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1, gap: 2 },
});
