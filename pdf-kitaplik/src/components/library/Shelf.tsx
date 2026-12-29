import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';

import { spineWidth } from '../../features/library/shelfLayout';
import { fileUri } from '../../services/storage/bookFiles';
import { useTheme } from '../../theme/ThemeProvider';
import type { Book, Collection } from '../../types/models';
import { coverColorFor } from '../book/BookCover';

const BACK = require('../../../assets/wood-back.png');
const PLANK = require('../../../assets/wood-plank.png');

export const SHELF_PADDING = 6;
export const SHELF_GAP = 1;
const FOLDER_WIDTH = 82;

export type ShelfItem = { kind: 'folder'; folder: Collection; books: Book[] } | { kind: 'book'; book: Book };

export const shelfItemWidth = (item: ShelfItem) =>
  item.kind === 'folder' ? FOLDER_WIDTH : spineWidth(item.book.pageCount);

interface Props {
  items: ShelfItem[];
  height: number;
  selected: Set<string> | null;
  onFolder: (folder: Collection) => void;
  onBook: (book: Book) => void;
}

/** Tek bir raf: ahşap arka duvar, üzerinde sırtı dönük kitaplar ve klasörler, önde raf tahtası. */
export function ShelfRow({ items, height, selected, onFolder, onBook }: Props) {
  const { isDark } = useTheme();
  return (
    <View>
      <ImageBackground source={BACK} resizeMode="cover" style={[styles.row, styles.back, { height: height + 18 }]}>
        <View style={styles.shadow} />
        {items.map((item) =>
          item.kind === 'book' ? (
            <Pressable
              key={item.book.id}
              accessibilityRole="button"
              accessibilityLabel={`${item.book.title}, ${item.book.author}`}
              accessibilityState={{ selected: selected?.has(item.book.id) }}
              onPress={() => onBook(item.book)}
              style={({ pressed }) => (pressed ? styles.pulled : undefined)}>
              <Spine book={item.book} width={spineWidth(item.book.pageCount)} height={height} />
              {selected?.has(item.book.id) && (
                <View style={styles.selected}>
                  <Ionicons name="checkmark-circle" size={22} color="#FFF3D6" />
                </View>
              )}
            </Pressable>
          ) : (
            <Pressable
              key={item.folder.id}
              accessibilityRole="button"
              accessibilityLabel={`${item.folder.name} klasörü, ${item.books.length} kitap`}
              accessibilityState={{ selected: selected?.has(item.folder.id) }}
              onPress={() => onFolder(item.folder)}
              style={({ pressed }) => [styles.folder, pressed && styles.pulled]}>
              <FolderContents books={item.books} height={height} />
              {selected?.has(item.folder.id) && (
                <View style={styles.selected}>
                  <Ionicons name="checkmark-circle" size={22} color="#FFF3D6" />
                </View>
              )}
            </Pressable>
          ),
        )}
        {isDark && <View style={styles.night} />}
      </ImageBackground>
      <ImageBackground source={PLANK} resizeMode="cover" style={[styles.row, styles.plank]}>
        {items.map((item) =>
          item.kind === 'folder' ? (
            <View key={item.folder.id} style={styles.folder}>
              <View style={styles.plate}>
                <Text allowFontScaling={false} numberOfLines={1} style={styles.plateText}>
                  {item.folder.name}
                </Text>
              </View>
            </View>
          ) : (
            <View key={item.book.id} style={{ width: spineWidth(item.book.pageCount) }} />
          ),
        )}
        {isDark && <View style={styles.night} />}
      </ImageBackground>
    </View>
  );
}

/** Kitap sırtı: kapak resminin ortasından bir şerit ve üzerinde dikey kitap adı. */
function Spine({ book, width, height }: { book: Book; width: number; height: number }) {
  // Raftaki kitaplar aynı boyda görünmesin diye dosyaya özgü küçük bir fark.
  const variation = (parseInt(book.contentHash.slice(0, 2), 16) || 0) % 5;
  const tall = Math.round(height * (1 - variation * 0.018));
  const length = tall - 10;
  return (
    <View style={[styles.spine, { width, height: tall, backgroundColor: coverColorFor(book.contentHash) }]}>
      {book.coverUri && (
        <Image source={{ uri: fileUri(book.coverUri) }} resizeMode="cover" style={{ width, height: tall }} />
      )}
      {book.coverUri && <View style={[styles.titleBand, { width: Math.min(17, width - 10) }]} />}
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[styles.spineText, { width: length, maxWidth: length, top: tall / 2 - 8, left: (width - length) / 2 }]}>
        {book.title}
      </Text>
      <View style={styles.light} />
      <View style={styles.shade} />
    </View>
  );
}

/** Klasör, içindeki ilk kitapların sırtlarıyla durur; boşsa klasör simgeli bir kutu. */
function FolderContents({ books, height }: { books: Book[]; height: number }) {
  if (books.length === 0) {
    return (
      <View style={[styles.box, { height: height * 0.7 }]}>
        <Ionicons name="folder-open-outline" size={26} color="#F1E3C4" />
        <Text allowFontScaling={false} style={styles.boxText}>
          Boş
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.cluster}>
      {books.slice(0, 4).map((book) => (
        <Spine key={book.id} book={book} width={18} height={height * 0.92} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingHorizontal: SHELF_PADDING, gap: SHELF_GAP },
  back: { alignItems: 'flex-end' },
  plank: { height: 24 },
  shadow: { position: 'absolute', top: 0, left: 0, right: 0, height: 9, backgroundColor: 'rgba(0,0,0,0.3)' },
  night: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.36)', pointerEvents: 'none' },
  pulled: { transform: [{ translateY: -6 }] },
  spine: { overflow: 'hidden', borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  titleBand: { position: 'absolute', top: 0, bottom: 0, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  spineText: {
    position: 'absolute',
    color: '#FFF6E0',
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '700',
    textAlign: 'center',
    transform: [{ rotate: '-90deg' }],
  },
  light: { position: 'absolute', top: 0, bottom: 0, left: 1, width: 2, backgroundColor: 'rgba(255,255,255,0.28)' },
  shade: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 3, backgroundColor: 'rgba(0,0,0,0.35)' },
  selected: {
    ...StyleSheet.absoluteFill,
    borderWidth: 2,
    borderColor: '#FFF3D6',
    alignItems: 'center',
    paddingTop: 4,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  folder: { width: FOLDER_WIDTH, alignItems: 'center', justifyContent: 'flex-end', marginRight: 6 },
  cluster: { flexDirection: 'row', alignItems: 'flex-end', gap: 1 },
  box: {
    width: 68,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 6,
    backgroundColor: '#5A3A22',
    borderWidth: 1,
    borderColor: '#C9A86A',
  },
  boxText: { color: '#F1E3C4', fontSize: 11 },
  plate: {
    alignSelf: 'center',
    maxWidth: FOLDER_WIDTH,
    backgroundColor: '#E9D5A6',
    borderColor: '#8A6A35',
    borderWidth: 1,
    borderRadius: 3,
    paddingHorizontal: 5,
  },
  plateText: { color: '#2B1B0E', fontSize: 11, fontWeight: '700', lineHeight: 16 },
});
