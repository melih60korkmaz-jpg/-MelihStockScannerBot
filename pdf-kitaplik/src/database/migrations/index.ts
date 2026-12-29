import type { SqlDb } from '../types.ts';

// Yeni sürüm eklerken mevcut girdileri değiştirmeyin; dizinin sonuna ekleyin.
const MIGRATIONS: string[] = [
  `
  CREATE TABLE collections (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE books (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    content_hash TEXT NOT NULL UNIQUE,
    page_count INTEGER,
    cover_uri TEXT,
    added_at INTEGER NOT NULL,
    last_opened_at INTEGER,
    last_read_page INTEGER NOT NULL DEFAULT 1,
    progress REAL NOT NULL DEFAULT 0,
    reading_status TEXT NOT NULL DEFAULT 'unread'
      CHECK (reading_status IN ('unread','reading','completed','later')),
    completed_at INTEGER,
    collection_id TEXT REFERENCES collections(id) ON DELETE SET NULL,
    is_favorite INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE bookmarks (
    id TEXT PRIMARY KEY NOT NULL,
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    page_number INTEGER NOT NULL,
    title TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE notes (
    id TEXT PRIMARY KEY NOT NULL,
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    page_number INTEGER NOT NULL,
    content TEXT NOT NULL,
    selected_text TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE highlights (
    id TEXT PRIMARY KEY NOT NULL,
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    page_number INTEGER NOT NULL,
    selected_text TEXT NOT NULL,
    color TEXT NOT NULL,
    position TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE reading_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    started_at INTEGER NOT NULL,
    ended_at INTEGER NOT NULL,
    duration INTEGER NOT NULL,
    pages_read INTEGER NOT NULL
  );
  CREATE TABLE settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  CREATE INDEX idx_bookmarks_book ON bookmarks(book_id);
  CREATE INDEX idx_notes_book ON notes(book_id);
  CREATE INDEX idx_highlights_book ON highlights(book_id);
  CREATE INDEX idx_sessions_book ON reading_sessions(book_id);
  `,
  // 2: iç içe klasörler ve ilk iki raf klasörü (kullanıcı silebilir).
  `
  ALTER TABLE collections ADD COLUMN parent_id TEXT REFERENCES collections(id) ON DELETE SET NULL;
  INSERT INTO collections (id, name, created_at) VALUES ('raf-romanlar', 'Romanlar', 0), ('raf-psikoloji', 'Psikoloji', 0);
  `,
  // 3: kitap başına yakınlaştırma.
  `
  ALTER TABLE books ADD COLUMN zoom REAL NOT NULL DEFAULT 1;
  `,
];

export async function migrate(db: SqlDb): Promise<void> {
  // foreign_keys bağlantı başına açılır; her açılışta gerekir.
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  for (let version = row?.user_version ?? 0; version < MIGRATIONS.length; version++) {
    // Şema ve sürüm numarası birlikte yazılır; yarıda kalan geçiş geri alınır.
    try {
      await db.execAsync(`BEGIN; ${MIGRATIONS[version]}; PRAGMA user_version = ${version + 1}; COMMIT;`);
    } catch (error) {
      await db.execAsync('ROLLBACK;').catch(() => {});
      throw error;
    }
  }
}
