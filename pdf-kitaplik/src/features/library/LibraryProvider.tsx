import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

import { deleteBook, listBooks, updateBook, type BookChanges } from '../../database/repositories/bookRepository';
import type { SqlDb } from '../../database/types';
import { importPdf, type ImportResult, type PickedFile } from '../../services/file-import/importPdf';
import { bookFiles } from '../../services/storage/bookFiles';
import type { Book } from '../../types/models';

interface LibraryContextValue {
  books: Book[];
  update(id: string, changes: BookChanges): Promise<void>;
  remove(book: Book): Promise<void>;
  importFile(file: PickedFile, isCancelled: () => boolean): Promise<ImportResult>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ db, initial, children }: { db: SqlDb; initial: Book[]; children: ReactNode }) {
  const [books, setBooks] = useState(initial);
  const reload = useCallback(async () => setBooks(await listBooks(db)), [db]);

  const update = useCallback(
    async (id: string, changes: BookChanges) => {
      await updateBook(db, id, changes);
      await reload();
    },
    [db, reload],
  );

  const remove = useCallback(
    async (book: Book) => {
      // Önce kayıt: dosya silinemezse ortada açılamayan bir kitap kalmaz.
      await deleteBook(db, book.id);
      try {
        bookFiles.remove(book.filePath);
      } finally {
        await reload();
      }
    },
    [db, reload],
  );

  const importFile = useCallback(
    async (file: PickedFile, isCancelled: () => boolean) => {
      const result = await importPdf(db, bookFiles, file, isCancelled);
      if (result.status === 'added') await reload();
      return result;
    },
    [db, reload],
  );

  return <LibraryContext.Provider value={{ books, update, remove, importFile }}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const value = useContext(LibraryContext);
  if (!value) throw new Error('LibraryProvider eksik');
  return value;
}
