import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import type { MarksStore } from '../../features/bookmarks/useMarks';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import { formatDate } from '../../utils/format';
import { Chip } from '../common/Chip';
import { IconButton } from '../common/IconButton';
import { Text } from '../common/Text';
import { TextDialog } from '../common/TextDialog';

export const HIGHLIGHT_COLORS = { yellow: '#FFDD33', green: '#74D680', blue: '#6EB4FF', pink: '#FF80B4' } as const;

export type MarkTab = 'bookmarks' | 'notes' | 'highlights';

interface Item {
  id: string;
  page: number;
  title: string;
  detail: string;
  color?: string;
}

/** Yer imleri, notlar ve vurgular; dokununca ilgili sayfaya gider. */
export function MarksList({ store, onOpenPage }: { store: MarksStore; onOpenPage: (page: number) => void }) {
  const { colors } = useTheme();
  const [tab, setTab] = useState<MarkTab>('bookmarks');
  const [editing, setEditing] = useState<Item | null>(null);

  const items: Record<MarkTab, Item[]> = {
    bookmarks: store.bookmarks.map((b) => ({ id: b.id, page: b.pageNumber, title: b.title, detail: formatDate(b.createdAt) })),
    notes: store.notes.map((n) => ({ id: n.id, page: n.pageNumber, title: n.content, detail: n.selectedText ? `“${n.selectedText}”` : formatDate(n.updatedAt) })),
    highlights: store.highlights.map((h) => ({ id: h.id, page: h.pageNumber, title: h.selectedText, detail: formatDate(h.createdAt), color: HIGHLIGHT_COLORS[h.color] })),
  };
  const kind = ({ bookmarks: 'bookmark', notes: 'note', highlights: 'highlight' } as const)[tab];

  const confirmRemove = (item: Item) =>
    Alert.alert('Silinsin mi?', item.title.slice(0, 120), [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: () => store.remove(kind, item.id) },
    ]);

  return (
    <View style={styles.container}>
      <View style={styles.tabs}>
        <Chip label={`Yer imleri ${items.bookmarks.length}`} selected={tab === 'bookmarks'} onPress={() => setTab('bookmarks')} />
        <Chip label={`Notlar ${items.notes.length}`} selected={tab === 'notes'} onPress={() => setTab('notes')} />
        <Chip label={`Vurgular ${items.highlights.length}`} selected={tab === 'highlights'} onPress={() => setTab('highlights')} />
      </View>
      {items[tab].length === 0 && (
        <Text tone="secondary" style={styles.empty}>
          {tab === 'bookmarks' ? 'Henüz yer imi yok.' : tab === 'notes' ? 'Henüz not yok.' : 'Henüz vurgu yok. Okurken metni basılı tutup seç.'}
        </Text>
      )}
      {items[tab].map((item) => (
        <View key={item.id} style={[styles.row, { backgroundColor: colors.card, borderColor: colors.divider }]}>
          {item.color && <View style={[styles.stripe, { backgroundColor: item.color }]} />}
          <Pressable accessibilityRole="button" onPress={() => onOpenPage(item.page)} style={styles.body}>
            <Text variant="small" tone="accent">
              SAYFA {item.page}
            </Text>
            <Text variant="caption" numberOfLines={4}>
              {item.title}
            </Text>
            <Text variant="small" tone="secondary" numberOfLines={2}>
              {item.detail}
            </Text>
          </Pressable>
          {tab !== 'highlights' && <IconButton icon="create-outline" label="Düzenle" onPress={() => setEditing(item)} />}
          <IconButton icon="trash-outline" label="Sil" onPress={() => confirmRemove(item)} />
        </View>
      ))}
      {editing && (
        <TextDialog
          title={tab === 'notes' ? 'Notu düzenle' : 'Yer imi adı'}
          label={tab === 'notes' ? 'Not' : 'Ad'}
          initialValue={editing.title}
          multiline={tab === 'notes'}
          maxLength={tab === 'notes' ? 4000 : 60}
          onSubmit={(value) => (tab === 'notes' ? store.updateNote(editing.id, value) : store.renameBookmark(editing.id, value))}
          onClose={() => setEditing(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  empty: { textAlign: 'center', paddingVertical: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  stripe: { width: 5, alignSelf: 'stretch' },
  body: { flex: 1, padding: spacing.md, gap: 2 },
});
