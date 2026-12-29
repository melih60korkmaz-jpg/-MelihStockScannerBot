import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';

import { bookFileExists } from '../../services/storage/bookFiles';
import type { Book } from '../../types/models';
import { EngineView } from '../pdf-reader/EngineView';
import { useLibrary } from './LibraryProvider';

const TIMEOUT_MS = 60_000;

/** Kapağı olmayan kitapları görünmeyen bir motorda sırayla işler. */
export function CoverGenerator() {
  const { books, addCover } = useLibrary();
  const reading = usePathname().startsWith('/reader/');
  // Başarısız kitap bu oturumda tekrar denenmez; rafta renkli sırtla kalır.
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const giveUp = useCallback((id: string) => setFailed((current) => new Set(current).add(id)), []);

  const next = books.find((b) => b.pageCount === null && !failed.has(b.id) && bookFileExists(b.filePath));
  // Okuyucu açıkken bellek ona bırakılır.
  if (!next || reading) return null;
  return <CoverJob key={next.id} book={next} onCover={addCover} onFail={giveUp} />;
}

interface JobProps {
  book: Book;
  onCover: (id: string, pageCount: number, image: string, author: string) => Promise<void>;
  onFail: (id: string) => void;
}

function CoverJob({ book, onCover, onFail }: JobProps) {
  const fail = useCallback(() => onFail(book.id), [book.id, onFail]);
  useEffect(() => {
    const timer = setTimeout(fail, TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [fail]);

  return (
    <View style={styles.hidden}>
      <EngineView
        filePath={book.filePath}
        fileSize={book.fileSize}
        onFail={fail}
        onMessage={(message) => {
          if (message.type === 'cover') onCover(book.id, message.pageCount, message.image, message.author).catch(fail);
          else if (message.type === 'error') fail();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' },
});
