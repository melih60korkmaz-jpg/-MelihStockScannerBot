import type { ReadingSession } from '../../types/models.ts';
import type { SqlDb } from '../types.ts';

export async function listSessions(db: SqlDb): Promise<ReadingSession[]> {
  return db.getAllAsync<ReadingSession>(
    `SELECT id, book_id AS bookId, started_at AS startedAt, ended_at AS endedAt, duration, pages_read AS pagesRead
     FROM reading_sessions ORDER BY started_at`,
    [],
  );
}

export async function insertSession(db: SqlDb, session: ReadingSession): Promise<void> {
  await db.runAsync(
    `INSERT INTO reading_sessions (id, book_id, started_at, ended_at, duration, pages_read) VALUES (?,?,?,?,?,?)`,
    [session.id, session.bookId, session.startedAt, session.endedAt, session.duration, session.pagesRead],
  );
}
