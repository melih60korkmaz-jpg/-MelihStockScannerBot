import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

import * as folderRepository from '../../database/repositories/folderRepository';
import { deleteBook, listBooks, savePosition as writePosition, setCover, updateBook, type BookChanges } from '../../database/repositories/bookRepository';
import { insertSession, listSessions } from '../../database/repositories/sessionRepository';
import type { SqlDb } from '../../database/types';
import { importPdf, type ImportResult, type PickedFile } from '../../services/file-import/importPdf';
import { bookFiles, saveCover } from '../../services/storage/bookFiles';
import type { Book, Collection, ReadingSession } from '../../types/models';
import { DatabaseContext } from './DatabaseContext';

interface LibraryContextValue {
  books: Book[];
  folders: Collection[];
  sessions: ReadingSession[];
  savePosition(id: string, page: number, progress: number, zoom: number): Promise<void>;
  addSession(session: ReadingSession): Promise<void>;
  /** Geri yükleme gibi toplu değişikliklerden sonra her şeyi yeniden okur. */
  reload(): Promise<void>;
  /** Seçili kitapları ve klasörleri birlikte taşır. */
  moveItems(bookIds: string[], folderIds: string[], folderId: string | null): Promise<void>;
  /** Kitaplar kalıcı silinir; silinen klasörlerin içeriği bir üst rafa çıkar. */
  removeItems(books: Book[], folderIds: string[]): Promise<void>;
  createFolder(name: string, parentId: string | null): Promise<void>;
  renameFolder(id: string, name: string): Promise<void>;
  removeFolder(folder: Collection): Promise<void>;
  moveBooks(bookIds: string[], folderId: string | null): Promise<void>;
  addCover(bookId: string, pageCount: number, image: string, author: string): Promise<void>;
  update(id: string, changes: BookChanges): Promise<void>;
  remove(book: Book): Promise<void>;
  importFile(file: PickedFile, isCancelled: () => boolean, folderId: string | null): Promise<ImportResult>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({
  db,
  initial,
  initialFolders,
  initialSessions,
  children,
}: {
  db: SqlDb;
  initial: Book[];
  initialFolders: Collection[];
  initialSessions: ReadingSession[];
  children: ReactNode;
}) {
  const [books, setBooks] = useState(initial);
  const [folders, setFolders] = useState(initialFolders);
  const [sessions, setSessions] = useState(initialSessions);
  const reload = useCallback(async () => {
    const [nextBooks, nextFolders, nextSessions] = await Promise.all([
      listBooks(db),
      folderRepository.listFolders(db),
      listSessions(db),
    ]);
    setBooks(nextBooks);
    setFolders(nextFolders);
    setSessions(nextSessions);
  }, [db]);

  const savePosition = useCallback(
    async (id: string, page: number, progress: number, zoom: number) => {
      await writePosition(db, id, page, progress, zoom);
      setBooks(await listBooks(db));
    },
    [db],
  );
  const addSession = useCallback(
    async (session: ReadingSession) => {
      await insertSession(db, session);
      setSessions(await listSessions(db));
    },
    [db],
  );
  const moveItems = useCallback(
    async (bookIds: string[], folderIds: string[], folderId: string | null) => {
      await folderRepository.moveFolders(db, folderIds, folderId);
      await folderRepository.moveBooks(db, bookIds, folderId);
      await reload();
    },
    [db, reload],
  );
  const removeItems = useCallback(
    async (targets: Book[], folderIds: string[]) => {
      try {
        for (const book of targets) {
          await deleteBook(db, book.id);
          bookFiles.remove(book.filePath);
          if (book.coverUri) bookFiles.remove(book.coverUri);
        }
        for (const id of folderIds) {
          // Üst klasör silinmiş olabileceği için güncel kayıt okunur.
          const folder = (await folderRepository.listFolders(db)).find((f) => f.id === id);
          if (folder) await folderRepository.deleteFolder(db, folder);
        }
      } finally {
        await reload();
      }
    },
    [db, reload],
  );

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
    async (bookId: string, pageCount: number, image: string, author: string) => {
      await setCover(db, bookId, pageCount, await saveCover(bookId, image), author);
      await reload();
    },
    [db, reload],
  );

  const remove = useCallback((book: Book) => removeItems([book], []), [removeItems]);

  const importFile = useCallback(
    async (file: PickedFile, isCancelled: () => boolean, folderId: string | null) => {
      const result = await importPdf(db, bookFiles, file, isCancelled, folderId);
      if (result.status === 'added') await reload();
      return result;
    },
    [db, reload],
  );

  const value = {
    books, folders, sessions, savePosition, addSession, reload, moveItems, removeItems,
    createFolder, renameFolder, removeFolder, moveBooks, addCover, update, remove, importFile,
  };
  return (
    <DatabaseContext.Provider value={db}>
      <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
    </DatabaseContext.Provider>
  );
}

export function useLibrary(): LibraryContextValue {
  const value = useContext(LibraryContext);
  if (!value) throw new Error('LibraryProvider eksik');
  return value;
}
