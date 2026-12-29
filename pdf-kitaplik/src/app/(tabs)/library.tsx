import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookRow, BookTile } from '../../components/book/BookItems';
import { Button } from '../../components/common/Button';
import { Chip } from '../../components/common/Chip';
import { EmptyState } from '../../components/common/EmptyState';
import { IconButton } from '../../components/common/IconButton';
import { Text } from '../../components/common/Text';
import { STATUS_LABELS, STATUS_ORDER } from '../../constants/labels';
import { useLibrary } from '../../features/library/LibraryProvider';
import { queryBooks, SORT_LABELS, type SortKey, type StatusFilter } from '../../features/library/query';
import { useSettings } from '../../features/settings/SettingsProvider';
import { MAX_CONTENT_WIDTH, useResponsive } from '../../hooks/useResponsive';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';

const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'Tümü' },
  ...STATUS_ORDER.map((key) => ({ key, label: STATUS_LABELS[key] })),
  { key: 'favorite', label: 'Favoriler' },
];

export default function Library() {
  const { books } = useLibrary();
  const { settings, updateSetting } = useSettings();
  const { colors } = useTheme();
  const { padding, gap, columns, itemWidth } = useResponsive();
  const params = useLocalSearchParams<{ q?: string }>();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<SortKey>('addedAt');

  // Keşfet'ten bir yazar seçildiğinde arama kutusu dolu gelir.
  useEffect(() => {
    if (params.q) {
      setSearch(params.q);
      setFilter('all');
      router.setParams({ q: undefined });
    }
  }, [params.q]);

  const visible = useMemo(() => queryBooks(books, search, filter, sort), [books, search, filter, sort]);
  const grid = settings.libraryView === 'grid';

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text variant="largeTitle" style={styles.flex}>
          Kitaplığım
        </Text>
        <IconButton
          icon={grid ? 'list' : 'grid-outline'}
          label={grid ? 'Liste görünümüne geç' : 'Izgara görünümüne geç'}
          onPress={() => updateSetting('libraryView', grid ? 'list' : 'grid')}
        />
      </View>
      <Button label="PDF ekle" icon="add" onPress={() => router.push('/import')} />
      {books.length > 0 && (
        <>
          <View style={[styles.search, { backgroundColor: colors.card, borderColor: colors.divider }]}>
            <Ionicons name="search" size={18} color={colors.textSecondary} />
            <TextInput
              accessibilityLabel="Kitap veya yazar ara"
              placeholder="Kitap veya yazar ara"
              placeholderTextColor={colors.textSecondary}
              value={search}
              onChangeText={setSearch}
              autoCorrect={false}
              returnKeyType="search"
              style={[styles.input, { color: colors.text }]}
            />
            {search !== '' && <IconButton icon="close-circle" label="Aramayı temizle" onPress={() => setSearch('')} />}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {FILTERS.map(({ key, label }) => (
              <Chip key={key} label={label} selected={filter === key} onPress={() => setFilter(key)} />
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Ionicons name="swap-vertical" size={18} color={colors.textSecondary} style={styles.sortIcon} />
            {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
              <Chip key={key} label={SORT_LABELS[key]} selected={sort === key} onPress={() => setSort(key)} />
            ))}
          </ScrollView>
          <Text variant="small" tone="secondary">
            {visible.length} kitap
          </Text>
        </>
      )}
    </View>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <FlatList
        // numColumns çalışırken değiştirilemez; sütun sayısı değişince liste yeniden kurulur.
        key={grid ? `grid-${columns}` : 'list'}
        data={visible}
        numColumns={grid ? columns : 1}
        keyExtractor={(book) => book.id}
        renderItem={({ item }) => (grid ? <BookTile book={item} width={itemWidth} /> : <BookRow book={item} />)}
        columnWrapperStyle={grid && columns > 1 ? { gap } : undefined}
        ItemSeparatorComponent={grid ? () => <View style={{ height: spacing.xl }} /> : undefined}
        ListHeaderComponent={header}
        ListEmptyComponent={
          books.length === 0 ? (
            <EmptyState
              icon="library-outline"
              title="Kitaplığın boş"
              message="Eklediğin PDF kitaplar burada raflanır."
            />
          ) : (
            <EmptyState icon="search" title="Sonuç yok" message="Aramanı veya filtreni değiştirmeyi dene." />
          )
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { padding, paddingBottom: spacing.xxl * 2 }]}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  header: { gap: spacing.md, marginBottom: spacing.lg },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    minHeight: 46,
  },
  input: { flex: 1, fontSize: 15, paddingVertical: spacing.sm },
  chips: { gap: spacing.sm, alignItems: 'center' },
  sortIcon: { marginRight: spacing.xs },
});
