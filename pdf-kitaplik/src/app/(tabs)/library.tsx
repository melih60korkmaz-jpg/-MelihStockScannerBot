import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LibraryBrowser } from '../../components/library/LibraryBrowser';
import { useTheme } from '../../theme/ThemeProvider';

export default function Library() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.background }}>
      <LibraryBrowser folderId={null} initialSearch={q} />
    </SafeAreaView>
  );
}
