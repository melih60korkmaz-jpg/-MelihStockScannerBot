import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BookCover } from '../../components/book/BookCover';
import { BookTile, openBook } from '../../components/book/BookItems';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { Screen } from '../../components/common/Screen';
import { Text } from '../../components/common/Text';
import { UNKNOWN_AUTHOR } from '../../constants/labels';
import { useLibrary } from '../../features/library/LibraryProvider';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import type { Book } from '../../types/models';
import { trCompare } from '../../utils/turkish';

/** Keşfet internet kullanmaz: kendi kitaplığındaki unutulan kitapları öne çıkarır. */
export default function Discover() {
  const { books } = useLibrary();
  const { colors } = useTheme();
  const [pick, setPick] = useState(() => Math.floor(Math.random() * 1000));

  const waiting = books.filter((b) => b.readingStatus === 'unread' || b.readingStatus === 'later');
  const suggestion = waiting.length ? waiting[pick % waiting.length] : null;
  const shelves = [
    { title: 'Favorilerin', items: books.filter((b) => b.isFavorite) },
    { title: 'Sonra okuyacakların', items: books.filter((b) => b.readingStatus === 'later') },
  ].filter((shelf) => shelf.items.length > 0);

  const authorCounts = new Map<string, number>();
  for (const { author } of books) {
    if (author !== UNKNOWN_AUTHOR) authorCounts.set(author, (authorCounts.get(author) ?? 0) + 1);
  }
  const authors = [...authorCounts].sort(([a], [b]) => trCompare(a, b));

  return (
    <Screen>
      <Text variant="largeTitle">Keşfet</Text>
      {books.length === 0 ? (
        <EmptyState
          icon="compass-outline"
          title="Keşfedilecek kitap yok"
          message="Kitap ekledikçe burada okuma önerileri, favorilerin ve yazarların görünür."
          actionLabel="PDF ekle"
          onAction={() => router.push('/import')}
        />
      ) : (
        <>
          {suggestion && (
            <SuggestionCard
              book={suggestion}
              onNext={waiting.length > 1 ? () => setPick((value) => value + 1) : undefined}
            />
          )}
          {shelves.map((shelf) => (
            <View key={shelf.title} style={styles.section}>
              <Text variant="title">{shelf.title}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
                {shelf.items.map((book) => (
                  <BookTile key={book.id} book={book} width={108} />
                ))}
              </ScrollView>
            </View>
          ))}
          {authors.length > 0 && (
            <View style={styles.section}>
              <Text variant="title">Yazarlar</Text>
              <Card>
                {authors.map(([author, count]) => (
                  <Pressable
                    key={author}
                    accessibilityRole="button"
                    onPress={() => router.navigate({ pathname: '/library', params: { q: author } })}
                    style={styles.author}>
                    <Text style={styles.flex} numberOfLines={1}>
                      {author}
                    </Text>
                    <Text variant="caption" tone="secondary">
                      {count} kitap
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                  </Pressable>
                ))}
              </Card>
            </View>
          )}
          {!suggestion && shelves.length === 0 && authors.length === 0 && (
            <EmptyState
              icon="sparkles-outline"
              title="Her şeye el atmışsın"
              message="Bekleyen kitap yok. Favori ekledikçe veya yazar bilgilerini düzenledikçe burası dolar."
            />
          )}
        </>
      )}
    </Screen>
  );
}

function SuggestionCard({ book, onNext }: { book: Book; onNext?: () => void }) {
  return (
    <Card style={styles.suggestion}>
      <Text variant="small" tone="accent">
        BUGÜN NE OKUSAM?
      </Text>
      <Pressable accessibilityRole="button" onPress={() => openBook(book)} style={styles.suggestionBody}>
        <BookCover book={book} width={90} />
        <View style={styles.suggestionText}>
          <Text variant="title" numberOfLines={3}>
            {book.title}
          </Text>
          <Text variant="caption" tone="secondary">
            {book.author}
          </Text>
        </View>
      </Pressable>
      {onNext && <Button variant="secondary" icon="shuffle" label="Başka öner" onPress={onNext} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: spacing.md },
  shelf: { gap: spacing.md },
  author: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  suggestion: { gap: spacing.md },
  suggestionBody: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  suggestionText: { flex: 1, gap: spacing.xs },
});
