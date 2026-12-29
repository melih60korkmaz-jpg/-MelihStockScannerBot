import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

import * as folderRepository from '../../database/repositories/folderRepository';
import { deleteBook, listBooks, setCover, updateBook, type BookChanges } from '../../database/repositories/bookRepository';
import type { SqlDb } from '../../database/types';
import { importPdf, type ImportResult, type PickedFile } from '../../services/file-import/importPdf';
import { bookFiles, saveCover } from '../../services/storage/bookFiles';
import type { Book, Collection } from '../../types/models';

interface LibraryContextValue {
  books: Book[];
  folders: Collection[];
  createFolder(name: string, parentId: string | null): Promise<void>;
  renameFolder(id: string, name: string): Promise<void>;
  removeFolder(folder: Collection): Promise<void>;
  moveBooks(bookIds: string[], folderId: string | null): Promise<void>;
  addCover(bookId: string, pageCount: number, image: string): Promise<void>;
  update(id: string, changes: BookChanges): Promise<void>;
  remove(book: Book): Promise<void>;
  importFile(file: PickedFile, isCancelled: () => boolean, folderId: string | null): Promise<ImportResult>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({
  db,
  initial,
  initialFolders,
  children,
}: {
  db: SqlDb;
  initial: Book[];
  initialFolders: Collection[];
  children: ReactNode;
}) {
  const [books, setBooks] = useState(initial);
  const [folders, setFolders] = useState(initialFolders);
  const reload = useCallback(async () => {
    const [nextBooks, nextFolders] = await Promise.all([listBooks(db), folderRepository.listFolders(db)]);
    setBooks(nextBooks);
    setFolders(nextFolders);
  }, [db]);

  const createFolder = useCallback(
    async (name: string, parentId: string | null) => {
      await folderRepository.createFolder(db, name, parentId);
      await reload();
    },
    [db, reload],
  );
  const renameFolder = useCallback(
    async (id: string, name: string) => {
      await folderRepository.renameFolder(db, id, name);
      await reload();
    },
    [db, reload],
  );
  const removeFolder = useCallback(
    async (folder: Collection) => {
      await folderRepository.deleteFolder(db, folder);
      await reload();
    },
    [db, reload],
  );
  const moveBooks = useCallback(
    async (bookIds: string[], folderId: string | null) => {
      await folderRepository.moveBooks(db, bookIds, folderId);
      await reload();
    },
    [db, reload],
  );

  const update = useCallback(
    async (id: string, changes: BookChanges) => {
      await updateBook(db, id, changes);
      await reload();
    },
    [db, reload],
  );

  const addCover = useCallback(
    async (bookId: string, pageCount: number, image: string) => {
      await setCover(db, bookId, pageCount, await saveCover(bookId, image));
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
        if (book.coverUri) bookFiles.remove(book.coverUri);
      } finally {
        await reload();
      }
    },
    [db, reload],
  );

  const importFile = useCallback(
    async (file: PickedFile, isCancelled: () => boolean, folderId: string | null) => {
      const result = await importPdf(db, bookFiles, file, isCancelled, folderId);
      if (result.status === 'added') await reload();
      return result;
    },
    [db, reload],
  );

  return <LibraryContext.Provider value={{ books, folders, createFolder, renameFolder, removeFolder, moveBooks, addCover, update, remove, importFile }}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const value = useContext(LibraryContext);
  if (!value) throw new Error('LibraryProvider eksik');
  return value;
}
