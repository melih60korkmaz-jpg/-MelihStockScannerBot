import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '../../components/common/EmptyState';
import { LibraryBrowser } from '../../components/library/LibraryBrowser';
import { useLibrary } from '../../features/library/LibraryProvider';
import { useTheme } from '../../theme/ThemeProvider';

export default function FolderScreen() {
  const { folderId } = useLocalSearchParams<{ folderId: string }>();
  const { folders } = useLibrary();
  const { colors } = useTheme();
  if (!folders.some((f) => f.id === folderId)) {
    return <EmptyState icon="folder-open-outline" title="Klasör bulunamadı" message="Bu klasör silinmiş olabilir." />;
  }
  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      <LibraryBrowser folderId={folderId} />
    </SafeAreaView>
  );
}
