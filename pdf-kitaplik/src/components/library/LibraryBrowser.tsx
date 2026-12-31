import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

import { STATUS_LABELS, STATUS_ORDER } from '../../constants/labels';
import { booksUnder, childFolders, folderNameError, folderPath, folderTree } from '../../features/library/folders';
import { useLibrary } from '../../features/library/LibraryProvider';
import { queryBooks, SORT_LABELS, type SortKey, type StatusFilter } from '../../features/library/query';
import { packShelves } from '../../features/library/shelfLayout';
import { useSettings } from '../../features/settings/SettingsProvider';
import { useResponsive } from '../../hooks/useResponsive';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import type { Book, Collection, Settings } from '../../types/models';
import { BookRow, BookTile, openBook } from '../book/BookItems';
import { Button } from '../common/Button';
import { Chip } from '../common/Chip';
import { EmptyState } from '../common/EmptyState';
import { IconButton } from '../common/IconButton';
import { Text } from '../common/Text';
import { FolderPicker } from './FolderPicker';
import { TextDialog } from '../common/TextDialog';
import { SHELF_GAP, SHELF_PADDING, shelfItemWidth, ShelfRow, type ShelfItem } from './Shelf';

const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'Tümü' },
  ...STATUS_ORDER.map((key) => ({ key, label: STATUS_LABELS[key] })),
  { key: 'favorite', label: 'Favoriler' },
];

const VIEWS: Settings['libraryView'][] = ['shelf', 'grid', 'list'];
const VIEW_ICONS = { shelf: 'library-outline', grid: 'grid-outline', list: 'list' } as const;
const VIEW_NAMES = { shelf: 'Raf', grid: 'Izgara', list: 'Liste' } as const;

const reportError = () => Alert.alert('İşlem tamamlanamadı', 'Lütfen tekrar deneyin.');
const openFolder = (folder: Collection) => router.push({ pathname: '/folder/[folderId]', params: { folderId: folder.id } });

/** Kitaplığın kökü (`folderId` null) veya tek bir klasörün içi. */
export function LibraryBrowser({ folderId, initialSearch }: { folderId: string | null; initialSearch?: string }) {
  const { books, folders, createFolder, renameFolder, removeFolder, moveItems, removeItems } = useLibrary();
  const { settings, updateSetting } = useSettings();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const { padding, gap, columns, itemWidth, isTablet } = useResponsive();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [folderFilter, setFolderFilter] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>('addedAt');
  const [showFilters, setShowFilters] = useState(false);
  const [dialog, setDialog] = useState<'create' | 'rename' | null>(null);
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [moving, setMoving] = useState(false);

  // Keşfet'ten bir yazar seçildiğinde arama kutusu dolu gelir.
  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch);
      setFilter('all');
      router.setParams({ q: undefined });
    }
  }, [initialSearch]);

  const folder = folders.find((f) => f.id === folderId) ?? null;
  const view = settings.libraryView;

  // Kökte arama/filtre tüm kitaplığa, klasör içinde o klasör ve altına bakar.
  const searching = search.trim() !== '' || filter !== 'all' || folderFilter !== null;
  const searchRoot = folderFilter ?? folderId;
  const scope = searching
    ? searchRoot
      ? booksUnder(folders, books, searchRoot)
      : books
    : books.filter((b) => b.collectionId === folderId);
  const visible = queryBooks(scope, search, filter, sort);
  const shownFolders = searching ? [] : childFolders(folders, folderId);
  const empty = visible.length === 0 && shownFolders.length === 0;

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  };
  const press = (book: Book) => (selected ? toggle(book.id) : openBook(book));
  const pressFolder = (target: Collection) => (selected ? toggle(target.id) : openFolder(target));

  const selectedBooks = books.filter((b) => selected?.has(b.id));
  const selectedFolders = folders.filter((f) => selected?.has(f.id)).map((f) => f.id);
  const count = selectedBooks.length + selectedFolders.length;
  const everything = [...shownFolders.map((f) => f.id), ...visible.map((b) => b.id)];
  const allSelected = everything.length > 0 && everything.every((id) => selected?.has(id));

  const confirmDelete = () =>
    Alert.alert(
      'Seçilenleri sil',
      [
        selectedBooks.length ? `${selectedBooks.length} kitap, yer imleri ve notlarıyla birlikte kalıcı olarak silinecek.` : '',
        selectedFolders.length ? `${selectedFolders.length} klasör silinecek; içindekiler bir üst rafa taşınacak.` : '',
      ].join(' ').trim(),
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: () => removeItems(selectedBooks, selectedFolders).then(() => setSelected(null)).catch(reportError),
        },
      ],
    );
  const cycleSort = () => {
    const keys = Object.keys(SORT_LABELS) as SortKey[];
    setSort(keys[(keys.indexOf(sort) + 1) % keys.length]);
  };

  const confirmRemove = (target: Collection) =>
    Alert.alert(
      'Klasörü sil',
      `"${target.name}" silinecek. İçindeki kitaplar ve alt klasörler silinmez, bir üst rafa taşınır.`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: () => {
            router.back();
            removeFolder(target).catch(reportError);
          },
        },
      ],
    );

  const shelfHeight = isTablet ? 184 : 156;
  const shelfItems: ShelfItem[] = [
    ...shownFolders.map((f): ShelfItem => ({ kind: 'folder', folder: f, books: booksUnder(folders, books, f.id) })),
    ...visible.map((book): ShelfItem => ({ kind: 'book', book })),
  ];
  // Klasörlerin sağında boşluk olduğu için genişliğine eklenir.
  const shelves = packShelves(
    shelfItems,
    (item) => shelfItemWidth(item) + (item.kind === 'folder' ? 6 : 0),
    width - SHELF_PADDING * 2,
    SHELF_GAP,
  );
  // Ekran boş görünmesin diye altta boş raflar kalır.
  while (shelves.length < Math.ceil(height / (shelfHeight + 42))) shelves.push([]);

  const header = (
    <View style={[styles.header, { paddingHorizontal: view === 'shelf' ? padding : 0, paddingTop: view === 'shelf' ? padding : 0 }]}>
      <View style={styles.titleRow}>
        <View style={styles.flex}>
          <Text variant="largeTitle" numberOfLines={2}>
            {folder ? folder.name : 'Kitaplığım'}
          </Text>
          {folder && (
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {['Kitaplık', ...folderPath(folders, folder.parentId).map((f) => f.name)].join(' › ')}
            </Text>
          )}
        </View>
        {folder && (
          <>
            <IconButton icon="create-outline" label="Klasörün adını değiştir" onPress={() => setDialog('rename')} />
            <IconButton icon="trash-outline" label="Klasörü sil" onPress={() => confirmRemove(folder)} />
          </>
        )}
        <IconButton
          icon={VIEW_ICONS[view]}
          label={`Görünüm: ${VIEW_NAMES[view]}. Değiştirmek için dokun`}
          onPress={() => updateSetting('libraryView', VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length])}
        />
      </View>

      <View style={styles.actions}>
        <View style={styles.flex}>
          <Button
            label="PDF ekle"
            icon="add"
            onPress={() => router.push({ pathname: '/import', params: folderId ? { folderId } : {} })}
          />
        </View>
        <View style={styles.flex}>
          <Button label="Yeni klasör" icon="folder-open-outline" variant="secondary" onPress={() => setDialog('create')} />
        </View>
      </View>

      <View style={styles.searchRow}>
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
        <IconButton
          icon="options-outline"
          label="Sırala ve filtrele"
          accent={showFilters || filter !== 'all'}
          onPress={() => setShowFilters(!showFilters)}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => setSelected(selected ? null : new Set())}
          style={styles.selectButton}>
          <Text variant="heading" tone="accent">
            {selected ? 'Bitti' : 'Seç'}
          </Text>
        </Pressable>
      </View>

      {showFilters && (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {FILTERS.map(({ key, label }) => (
              <Chip key={key} label={label} selected={filter === key} onPress={() => setFilter(key)} />
            ))}
          </ScrollView>
          {!folderId && folders.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Ionicons name="folder-outline" size={18} color={colors.textSecondary} />
              <Chip label="Tüm klasörler" selected={folderFilter === null} onPress={() => setFolderFilter(null)} />
              {folderTree(folders).map(({ folder: f }) => (
                <Chip key={f.id} label={f.name} selected={folderFilter === f.id} onPress={() => setFolderFilter(f.id)} />
              ))}
            </ScrollView>
          )}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Ionicons name="swap-vertical" size={18} color={colors.textSecondary} />
            {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
              <Chip key={key} label={SORT_LABELS[key]} selected={sort === key} onPress={() => setSort(key)} />
            ))}
          </ScrollView>
        </>
      )}

      {view !== 'shelf' &&
        shownFolders.map((f) => (
          <Pressable
            key={f.id}
            accessibilityRole="button"
            accessibilityLabel={`${f.name} klasörü`}
            accessibilityState={{ selected: selected?.has(f.id) }}
            onPress={() => pressFolder(f)}
            style={[styles.folderRow, { backgroundColor: colors.card, borderColor: colors.divider }]}>
            <Ionicons name="folder" size={22} color={colors.accent} />
            <Text variant="heading" style={styles.flex} numberOfLines={1}>
              {f.name}
            </Text>
            <Text variant="caption" tone="secondary">
              {booksUnder(folders, books, f.id).length} kitap
            </Text>
            <Ionicons
              name={selected ? (selected.has(f.id) ? 'checkmark-circle' : 'ellipse-outline') : 'chevron-forward'}
              size={18}
              color={selected?.has(f.id) ? colors.accent : colors.textSecondary}
            />
          </Pressable>
        ))}

      {empty &&
        (searching ? (
          <EmptyState icon="search" title="Sonuç yok" message="Aramanı veya filtreni değiştirmeyi dene." />
        ) : (
          <Text tone="secondary" style={styles.center}>
            {folder ? 'Bu klasör boş. PDF ekle veya kitaplıktan "Seç" ile taşı.' : 'Kitaplığın boş.'}
          </Text>
        ))}
    </View>
  );

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      {view === 'shelf' ? (
        <FlatList
          key="shelf"
          data={shelves}
          keyExtractor={(_, index) => String(index)}
          renderItem={({ item }) => (
            <ShelfRow items={item} height={shelfHeight} selected={selected} onFolder={pressFolder} onBook={press} />
          )}
          ListHeaderComponent={header}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        />
      ) : (
        <FlatList
          // numColumns çalışırken değiştirilemez; sütun sayısı değişince liste yeniden kurulur.
          key={view === 'grid' ? `grid-${columns}` : 'list'}
          data={visible}
          numColumns={view === 'grid' ? columns : 1}
          keyExtractor={(book) => book.id}
          renderItem={({ item }) =>
            view === 'grid' ? (
              <BookTile book={item} width={itemWidth} onPress={press} selected={selected?.has(item.id)} />
            ) : (
              <BookRow book={item} onPress={press} selected={selected?.has(item.id)} />
            )
          }
          columnWrapperStyle={view === 'grid' && columns > 1 ? { gap } : undefined}
          ItemSeparatorComponent={view === 'grid' ? () => <View style={{ height: spacing.xl }} /> : undefined}
          ListHeaderComponent={header}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ padding, paddingBottom: spacing.xxl * 2 }}
        />
      )}

      {selected && (
        <View style={[styles.selectionBar, { backgroundColor: colors.card, borderColor: colors.divider }]}>
          {(
            [
              ['folder-open-outline', 'Ekle', () => setDialog('create'), false],
              ['swap-vertical', 'Sırala', cycleSort, false],
              [allSelected ? 'checkbox' : 'checkbox-outline', allSelected ? 'Bırak' : 'Tümü', () => setSelected(new Set(allSelected ? [] : everything)), false],
              ['arrow-redo-outline', 'Taşı', () => setMoving(true), count === 0],
              ['trash-outline', 'Sil', confirmDelete, count === 0],
            ] as const
          ).map(([icon, label, onPress, disabled], i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={onPress}
              style={[styles.tool, disabled && styles.disabled]}>
              <Ionicons name={icon} size={22} color={colors.accent} />
              <Text variant="small">{label}</Text>
              {label === 'Sırala' && (
                <Text variant="small" tone="secondary" numberOfLines={1}>
                  {SORT_LABELS[sort]}
                </Text>
              )}
            </Pressable>
          ))}
        </View>
      )}

      <FolderPicker
        visible={moving}
        exclude={selectedFolders}
        onClose={() => setMoving(false)}
        onPick={(target) =>
          moveItems(selectedBooks.map((b) => b.id), selectedFolders, target)
            .then(() => setSelected(null))
            .catch(reportError)
        }
      />
      {dialog === 'create' && (
        <TextDialog
          title="Yeni klasör"
          label="Klasör adı"
          validate={(name) => folderNameError(folders, name, folderId)}
          onSubmit={(name) => createFolder(name, folderId).catch(reportError)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'rename' && folder && (
        <TextDialog
          title="Klasörün adı"
          label="Klasör adı"
          initialValue={folder.name}
          validate={(name) => folderNameError(folders, name, folder.parentId, folder.id)}
          onSubmit={(name) => renameFolder(folder.id, name).catch(reportError)}
          onClose={() => setDialog(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  header: { gap: spacing.md, paddingBottom: spacing.lg },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  actions: { flexDirection: 'row', gap: spacing.md },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    minHeight: 46,
  },
  input: { flex: 1, minWidth: 0, fontSize: 15, paddingVertical: spacing.sm },
  selectButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  chips: { gap: spacing.sm, alignItems: 'center' },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  selectionBar: { flexDirection: 'row', paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  tool: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  disabled: { opacity: 0.35 },
});
