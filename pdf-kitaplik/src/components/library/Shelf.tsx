import Ionicons from '@expo/vector-icons/Ionicons';
import { ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import type { Book, Collection } from '../../types/models';
import { BookCover, coverColorFor } from '../book/BookCover';

const BACK = require('../../../assets/wood-back.png');
const PLANK = require('../../../assets/wood-plank.png');

export type ShelfItem =
  | { kind: 'folder'; folder: Collection; books: Book[] }
  | { kind: 'book'; book: Book }
  | null;

interface Props {
  items: ShelfItem[];
  slotWidth: number;
  selected: Set<string> | null;
  onFolder: (folder: Collection) => void;
  onBook: (book: Book) => void;
}

/** Tek bir raf: ahşap arka duvar, üzerinde duran klasörler/kitaplar ve önde raf tahtası. */
export function ShelfRow({ items, slotWidth, selected, onFolder, onBook }: Props) {
  const { isDark } = useTheme();
  const coverWidth = slotWidth - 22;
  const height = coverWidth * 1.45;
  return (
    <View>
      <ImageBackground source={BACK} resizeMode="cover" style={[styles.back, { height: height + 20 }]}>
        <View style={styles.shadow} />
        {items.map((item, index) => (
          <View key={index} style={[styles.slot, { width: slotWidth }]}>
            {item?.kind === 'book' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${item.book.title}, ${item.book.author}`}
                accessibilityState={{ selected: selected?.has(item.book.id) }}
                onPress={() => onBook(item.book)}
                style={({ pressed }) => [styles.standing, { opacity: pressed ? 0.75 : 1 }]}>
                <BookCover book={item.book} width={coverWidth} />
                {selected && (
                  <View style={styles.check}>
                    <Ionicons
                      name={selected.has(item.book.id) ? 'checkmark-circle' : 'ellipse-outline'}
                      size={24}
                      color="#FFF3D6"
                    />
                  </View>
                )}
              </Pressable>
            )}
            {item?.kind === 'folder' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${item.folder.name} klasörü, ${item.books.length} kitap`}
                onPress={() => onFolder(item.folder)}
                style={({ pressed }) => [styles.standing, { opacity: pressed ? 0.75 : 1 }]}>
                <Spines books={item.books} width={slotWidth - 10} height={height} />
              </Pressable>
            )}
          </View>
        ))}
        {isDark && <View style={styles.night} />}
      </ImageBackground>
      <ImageBackground source={PLANK} resizeMode="cover" style={styles.plank}>
        {items.map((item, index) => (
          <View key={index} style={[styles.slot, { width: slotWidth }]}>
            {item?.kind === 'folder' && (
              <View style={[styles.plate, { maxWidth: slotWidth - 4 }]}>
                <Text allowFontScaling={false} numberOfLines={1} style={styles.plateText}>
                  {item.folder.name}
                </Text>
              </View>
            )}
          </View>
        ))}
        {isDark && <View style={styles.night} />}
      </ImageBackground>
    </View>
  );
}

const SPINES = 5;

/** Klasör, içindeki kitapların sırtları olarak durur; boşsa klasör simgeli bir kutu. */
function Spines({ books, width, height }: { books: Book[]; width: number; height: number }) {
  if (books.length === 0) {
    return (
      <View style={[styles.box, { width: width * 0.8, height: height * 0.72 }]}>
        <Ionicons name="folder-open-outline" size={26} color="#F1E3C4" />
        <Text allowFontScaling={false} style={styles.boxText}>
          Boş
        </Text>
      </View>
    );
  }
  const spineWidth = width / SPINES;
  return (
    <View style={[styles.spines, { width }]}>
      {books.slice(0, SPINES).map((book, index) => (
        <View
          key={book.id}
          style={[
            styles.spine,
            { width: spineWidth - 1, height: height * (1 - (index % 3) * 0.06), backgroundColor: coverColorFor(book.contentHash) },
          ]}>
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[styles.spineText, { width: height * 0.78, maxWidth: height * 0.78, fontSize: Math.min(10, spineWidth * 0.55) }]}>
            {book.title}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' },
  shadow: { position: 'absolute', top: 0, left: 0, right: 0, height: 10, backgroundColor: 'rgba(0,0,0,0.28)' },
  night: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.38)', pointerEvents: 'none' },
  slot: { alignItems: 'center', justifyContent: 'flex-end' },
  standing: { alignItems: 'center', justifyContent: 'flex-end' },
  check: { position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 12 },
  plank: { flexDirection: 'row', justifyContent: 'center', height: 24 },
  plate: {
    alignSelf: 'center',
    backgroundColor: '#E9D5A6',
    borderColor: '#8A6A35',
    borderWidth: 1,
    borderRadius: 3,
    paddingHorizontal: 5,
    zIndex: 1,
  },
  plateText: { color: '#2B1B0E', fontSize: 11, fontWeight: '700', lineHeight: 16 },
  spines: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 1 },
  spine: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    borderRightWidth: 1,
    borderColor: 'rgba(0,0,0,0.35)',
  },
  spineText: { position: 'absolute', color: '#F1E3C4', textAlign: 'center', fontWeight: '600', transform: [{ rotate: '-90deg' }] },
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 6,
    backgroundColor: '#5A3A22',
    borderWidth: 1,
    borderColor: '#C9A86A',
  },
  boxText: { color: '#F1E3C4', fontSize: 11 },
});
