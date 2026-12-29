import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { BookCover } from '../../components/book/BookCover';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { Chip } from '../../components/common/Chip';
import { EmptyState } from '../../components/common/EmptyState';
import { IconButton } from '../../components/common/IconButton';
import { Text } from '../../components/common/Text';
import { STATUS_LABELS, STATUS_ORDER, UNKNOWN_AUTHOR } from '../../constants/labels';
import { MarksList } from '../../components/reader/MarksList';
import { useMarks } from '../../features/bookmarks/useMarks';
import { formatDuration } from '../../features/statistics/reading';
import { FolderPicker } from '../../components/library/FolderPicker';
import { folderPath } from '../../features/library/folders';
import { useLibrary } from '../../features/library/LibraryProvider';
import { useResponsive } from '../../hooks/useResponsive';
import { bookFileExists } from '../../services/storage/bookFiles';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import type { Book } from '../../types/models';
import { formatBytes, formatDate } from '../../utils/format';

const reportError = () => Alert.alert('İşlem tamamlanamadı', 'Lütfen tekrar deneyin.');

export default function BookDetailRoute() {
  const { bookId } = useLocalSearchParams<{ bookId: string }>();
  const book = useLibrary().books.find((item) => item.id === bookId);
  if (!book) return <EmptyState icon="alert-circle-outline" title="Kitap bulunamadı" message="Bu kitap silinmiş olabilir." />;
  return <BookDetail book={book} />;
}

function BookDetail({ book }: { book: Book }) {
  const { update, remove, folders, moveBooks, sessions } = useLibrary();
  const marks = useMarks(book.id);
  // Okuyucuda eklenen işaretler bu ekrana dönünce görünsün.
  useFocusEffect(useCallback(() => void marks.reload(), [marks.reload]));
  const readSeconds = sessions.filter((s) => s.bookId === book.id).reduce((sum, s) => sum + s.duration, 0);
  const open = (page?: number) =>
    router.push({ pathname: '/reader/[bookId]', params: page ? { bookId: book.id, page: String(page) } : { bookId: book.id } });
  const [picking, setPicking] = useState(false);
  const { colors } = useTheme();
  const { padding, isTablet } = useResponsive();
  const [draft, setDraft] = useState<{ title: string; author: string } | null>(null);
  const fileMissing = useMemo(() => !bookFileExists(book.filePath), [book.filePath]);

  const save = () => {
    const title = draft!.title.trim();
    if (!title) return Alert.alert('Kitap adı boş olamaz');
    update(book.id, { title, author: draft!.author.trim() || UNKNOWN_AUTHOR })
      .then(() => setDraft(null))
      .catch(reportError);
  };

  const confirmDelete = () =>
    Alert.alert('Kitabı sil', `"${book.title}" ve bu kitaba ait tüm kayıtlar silinecek. Seçtiğin asıl dosya etkilenmez.`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () => {
          router.back();
          remove(book).catch(reportError);
        },
      },
    ]);

  const input = [styles.input, { color: colors.text, borderColor: colors.divider, backgroundColor: colors.card }];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding, paddingBottom: spacing.xxl * 2 }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <IconButton
              accent
              icon={book.isFavorite ? 'heart' : 'heart-outline'}
              label={book.isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
              onPress={() => update(book.id, { isFavorite: !book.isFavorite }).catch(reportError)}
            />
          ),
        }}
      />
      <View style={styles.content}>
        <View style={styles.hero}>
          <BookCover book={book} width={isTablet ? 200 : 150} />
          {!draft && (
            <>
              <Text variant="title" style={styles.center}>
                {book.title}
              </Text>
              <Text tone="secondary">{book.author}</Text>
            </>
          )}
        </View>

        {!fileMissing && (
          <Button
            label={book.lastOpenedAt ? `Okumaya devam et · sayfa ${book.lastReadPage}` : 'Oku'}
            icon="book-outline"
            onPress={() => open()}
          />
        )}

        {draft ? (
          <View style={styles.block}>
            <TextInput accessibilityLabel="Kitap adı" placeholder="Kitap adı" placeholderTextColor={colors.textSecondary} value={draft.title} onChangeText={(title) => setDraft({ ...draft, title })} style={input} />
            <TextInput accessibilityLabel="Yazar" placeholder="Yazar" placeholderTextColor={colors.textSecondary} value={draft.author} onChangeText={(author) => setDraft({ ...draft, author })} style={input} />
            <Button label="Kaydet" onPress={save} />
            <Button label="Vazgeç" variant="secondary" onPress={() => setDraft(null)} />
          </View>
        ) : (
          <Button
            label="Bilgileri düzenle"
            icon="create-outline"
            variant="secondary"
            onPress={() => setDraft({ title: book.title, author: book.author === UNKNOWN_AUTHOR ? '' : book.author })}
          />
        )}

        <Card style={styles.block}>
          <Info label="Klasör" value={folderPath(folders, book.collectionId).map((f) => f.name).join(' › ') || 'Klasörsüz'} />
          <Button label="Klasöre taşı" icon="folder-open-outline" variant="secondary" onPress={() => setPicking(true)} />
        </Card>
        <FolderPicker
          visible={picking}
          onClose={() => setPicking(false)}
          onPick={(folderId) => moveBooks([book.id], folderId).catch(reportError)}
        />

        <Card style={styles.block}>
          <Text variant="heading">Okuma durumu</Text>
          <View style={styles.chips}>
            {STATUS_ORDER.map((status) => (
              <Chip
                key={status}
                label={STATUS_LABELS[status]}
                selected={book.readingStatus === status}
                onPress={() => book.readingStatus !== status && update(book.id, { readingStatus: status }).catch(reportError)}
              />
            ))}
          </View>
        </Card>

        <Card style={styles.block}>
          <Info label="Dosya boyutu" value={formatBytes(book.fileSize)} />
          <Info label="Sayfa sayısı" value={book.pageCount ? String(book.pageCount) : 'Henüz hesaplanmadı'} />
          <Info label="Eklenme" value={formatDate(book.addedAt)} />
          <Info label="Okuma süresi" value={formatDuration(readSeconds)} />
        </Card>

        <Card style={styles.block}>
          <Text variant="heading">İşaretlerim</Text>
          <MarksList store={marks} onOpenPage={open} />
        </Card>

        {fileMissing && (
          <Text tone="danger" style={styles.center}>
            Bu kitabın dosyası cihazda bulunamadı. Kaydı silip PDF'yi yeniden ekleyebilirsin.
          </Text>
        )}

        <Button label="Kitabı sil" icon="trash-outline" variant="danger" onPress={confirmDelete} />
      </View>
    </ScrollView>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.info}>
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
      <Text variant="caption">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: spacing.lg },
  hero: { alignItems: 'center', gap: spacing.sm },
  center: { textAlign: 'center' },
  block: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  info: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  input: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: 16 },
});
