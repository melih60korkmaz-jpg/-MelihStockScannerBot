import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import * as marks from '../../database/repositories/marksRepository';
import type { Bookmark, Highlight, Note } from '../../types/models';
import { useDatabase } from '../library/DatabaseContext';

interface Marks {
  bookmarks: Bookmark[];
  notes: Note[];
  highlights: Highlight[];
}

/** Bir kitabın yer imi, not ve vurguları. Her değişiklikten sonra veritabanından yeniden okunur. */
export function useMarks(bookId: string) {
  const db = useDatabase();
  const [data, setData] = useState<Marks>({ bookmarks: [], notes: [], highlights: [] });

  const reload = useCallback(async () => {
    setData({
      bookmarks: await marks.listBookmarks(db, bookId),
      notes: await marks.listNotes(db, bookId),
      highlights: await marks.listHighlights(db, bookId),
    });
  }, [db, bookId]);

  useEffect(() => {
    reload().catch(() => {});
  }, [reload]);

  const run = useCallback(
    (action: Promise<void>) => {
      action.then(reload).catch(() => Alert.alert('Kaydedilemedi', 'Lütfen tekrar deneyin.'));
    },
    [reload],
  );

  return {
    ...data,
    reload,
    addBookmark: (page: number, title: string) => run(marks.addBookmark(db, bookId, page, title)),
    renameBookmark: (id: string, title: string) => run(marks.renameBookmark(db, id, title)),
    addNote: (page: number, content: string, selected: string | null) =>
      run(marks.addNote(db, bookId, page, content, selected)),
    updateNote: (id: string, content: string) => run(marks.updateNote(db, id, content)),
    addHighlight: (page: number, text: string, color: Highlight['color'], position: string) =>
      run(marks.addHighlight(db, bookId, page, text, color, position)),
    remove: (kind: marks.MarkKind, id: string) => run(marks.deleteMark(db, kind, id)),
  };
}

export type MarksStore = ReturnType<typeof useMarks>;
