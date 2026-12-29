import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, StyleSheet, Text, View } from 'react-native';

import { fileUri } from '../../services/storage/bookFiles';
import { coverColors } from '../../theme/tokens';
import type { Book } from '../../types/models';

export function coverColorFor(seed: string) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return coverColors[hash % coverColors.length];
}

/** PDF'in ilk sayfası; henüz üretilemediyse başlıktan cilt kapağı. */
export function BookCover({ book, width }: { book: Book; width: number }) {
  const size = { width, height: width * 1.45 };
  if (book.coverUri) return <Image source={{ uri: fileUri(book.coverUri) }} style={[styles.cover, size]} />;
  return (
    <View style={[styles.cover, size, { backgroundColor: coverColorFor(book.contentHash), padding: width * 0.11 }]}>
      <View style={[styles.spine, { left: width * 0.05 }]} />
      <Text allowFontScaling={false} numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.title, { fontSize: Math.max(9, width * 0.11) }]}>
        {book.title}
      </Text>
      <View style={styles.footer}>
        {book.isFavorite && <Ionicons name="heart" size={Math.max(10, width * 0.12)} color="#F1E3C4" />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { borderRadius: 6, overflow: 'hidden', justifyContent: 'space-between' },
  spine: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.18)' },
  title: { color: '#F1E3C4', fontFamily: 'Georgia', fontWeight: '700' },
  footer: { alignItems: 'flex-end' },
});
