import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { folderPath, folderTree } from '../../features/library/folders';
import { useLibrary } from '../../features/library/LibraryProvider';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { Text } from '../common/Text';

interface Props {
  visible: boolean;
  onPick: (folderId: string | null) => void;
  onClose: () => void;
  /** Taşınan klasörler ve altları hedef olarak gösterilmez. */
  exclude?: string[];
}

export function FolderPicker({ visible, onPick, onClose, exclude = [] }: Props) {
  const { folders } = useLibrary();
  const { colors } = useTheme();
  const rows = [
    { id: null as string | null, name: 'Kitaplık (klasörsüz)', depth: 0 },
    ...folderTree(folders.filter((f) => !folderPath(folders, f.id).some((p) => exclude.includes(p.id)))).map(({ folder, depth }) => ({ id: folder.id as string | null, name: folder.name, depth })),
  ];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Card style={styles.card}>
          <Text variant="title">Nereye taşınsın?</Text>
          <ScrollView style={styles.list}>
            {rows.map((row) => (
              <Pressable
                key={row.id ?? 'root'}
                accessibilityRole="button"
                accessibilityLabel={`${row.name} klasörünü seç`}
                onPress={() => {
                  onPick(row.id);
                  onClose();
                }}
                style={[styles.row, { borderColor: colors.divider, paddingLeft: row.depth * spacing.xl }]}>
                <Ionicons name={row.id ? 'folder' : 'library-outline'} size={20} color={colors.accent} />
                <Text style={styles.flex} numberOfLines={1}>
                  {row.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <Button label="Vazgeç" variant="secondary" onPress={onClose} />
        </Card>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: 'rgba(0,0,0,0.45)' },
  card: { gap: spacing.md, maxHeight: '75%', width: '100%', maxWidth: 420, alignSelf: 'center' },
  list: { flexGrow: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth },
});
