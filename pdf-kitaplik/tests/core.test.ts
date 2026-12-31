import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { migrate } from '../src/database/migrations/index.ts';
import { deleteBook, listBooks, savePosition, setCover, updateBook } from '../src/database/repositories/bookRepository.ts';
import { createFolder, deleteFolder, listFolders, moveBooks, moveFolders } from '../src/database/repositories/folderRepository.ts';
import { DEFAULT_SETTINGS, loadSettings, saveSetting } from '../src/database/repositories/settingsRepository.ts';
import type { SqlDb } from '../src/database/types.ts';
import { booksUnder, childFolders, folderNameError, folderPath } from '../src/features/library/folders.ts';
import { queryBooks } from '../src/features/library/query.ts';
import { packShelves, spineWidth } from '../src/features/library/shelfLayout.ts';
import { continueBook, recentActivities, summarize } from '../src/features/statistics/summary.ts';
import { importPdf, type BookFiles } from '../src/services/file-import/importPdf.ts';
import { hasPdfHeader, titleFromFileName } from '../src/services/file-import/pdf.ts';
import { formatBytes, greetingFor, initials } from '../src/utils/format.ts';
import { searchKey, trCompare } from '../src/utils/turkish.ts';
import { addBookmark, addHighlight, addNote, deleteMark, listBookmarks, listHighlights, listNotes, updateNote } from '../src/database/repositories/marksRepository.ts';
import { insertSession, listSessions } from '../src/database/repositories/sessionRepository.ts';
import { SpeechController } from '../src/features/audio/speechController.ts';
import { pageSentences, splitSentences } from '../src/features/audio/textCleaning.ts';
import { formatDuration, lastDays, readingSummary, streak } from '../src/features/statistics/reading.ts';
import { SessionTracker } from '../src/features/statistics/sessionTracker.ts';
import { readHeader, writeHeader } from '../src/services/backup/backupFormat.ts';
import { collectManifest, restoreRecords } from '../src/services/backup/restoreData.ts';
import { findAll } from '../src/services/pdf/textMatch.ts';
import { plausibleAuthor } from '../src/services/pdf/metadata.ts';
import { neighborSpread, spreadPages, spreadStart } from '../src/services/pdf/spreads.ts';

function openDb(raw = new DatabaseSync(':memory:')): SqlDb {
  return {
    execAsync: async (sql) => void raw.exec(sql),
    runAsync: async (sql, params) => raw.prepare(sql).run(...params),
    getAllAsync: async (sql, params) => raw.prepare(sql).all(...params) as never,
    getFirstAsync: async (sql, params) => (raw.prepare(sql).get(...params) ?? null) as never,
  };
}

async function freshDb() {
  const db = openDb();
  await migrate(db);
  return db;
}

function memoryFiles(sources: Record<string, string>) {
  const stored = new Map<string, string>();
  const read = (path: string) => stored.get(path) ?? assert.fail(`dosya yok: ${path}`);
  const files: BookFiles = {
    copyIn: async (uri, path) => void stored.set(path, sources[uri]),
    readHead: async (path) => new TextEncoder().encode(read(path).slice(0, 1024)),
    size: (path) => read(path).length,
    hash: async (path) => createHash('md5').update(read(path)).digest('hex'),
    move: async (from, to) => {
      stored.set(to, read(from));
      stored.delete(from);
    },
    remove: (path) => void stored.delete(path),
  };
  return { files, stored };
}

const PDF = '%PDF-1.7\nörnek içerik\n%%EOF';

test('Türkçe arama ve sıralama', () => {
  assert.equal(searchKey('İSTANBUL Şiirleri'), 'istanbul siirleri');
  assert.equal(searchKey('IŞIK'), 'isik');
  const sorted = ['Zaman', 'Çalıkuşu', 'Iğdır', 'İnce Memed', 'Cesur', 'Dune', 'Şeker', 'Sefiller'].sort(trCompare);
  assert.deepEqual(sorted, ['Cesur', 'Çalıkuşu', 'Dune', 'Iğdır', 'İnce Memed', 'Sefiller', 'Şeker', 'Zaman']);
});

test('biçimlendirme', () => {
  assert.equal(formatBytes(900), '900 B');
  assert.equal(formatBytes(1536), '1,5 KB');
  assert.equal(formatBytes(25 * 1024 * 1024), '25 MB');
  assert.equal(initials('ilker ışık'), 'İI');
  assert.equal(greetingFor(new Date(2026, 0, 1, 8)), 'Günaydın');
  assert.equal(greetingFor(new Date(2026, 0, 1, 2)), 'İyi geceler');
});

test('PDF başlığı ve dosya adından başlık', () => {
  assert.ok(hasPdfHeader(new TextEncoder().encode('junk\n%PDF-1.4')));
  assert.ok(!hasPdfHeader(new TextEncoder().encode('<html>')));
  assert.ok(!hasPdfHeader(new Uint8Array()));
  // iOS dosya adları ayrışık (NFD) Unicode gelebilir.
  assert.equal(titleFromFileName('Çalıkuşu_-_Reşat.PDF'.normalize('NFD')).title, 'Çalıkuşu - Reşat');
  assert.equal(titleFromFileName('.pdf').title, 'Adsız kitap');
});

test('geçiş tekrar çalıştırılabilir', async () => {
  const db = await freshDb();
  await migrate(db);
  assert.deepEqual(await listBooks(db), []);
});

test('içe aktarma: ekleme, tekrar, geçersiz, iptal; artık dosya kalmaz', async () => {
  const db = await freshDb();
  const { files, stored } = memoryFiles({ a: PDF, b: PDF, bad: 'merhaba', empty: '', c: `${PDF}c` });

  const added = await importPdf(db, files, { uri: 'a', name: 'Kürk Mantolu Madonna.pdf' });
  assert.equal(added.status, 'added');
  assert.equal(stored.size, 1);

  const duplicate = await importPdf(db, files, { uri: 'b', name: 'kopya.pdf' });
  assert.deepEqual(duplicate, { status: 'duplicate', name: 'kopya.pdf', existingTitle: 'Kürk Mantolu Madonna' });
  assert.equal((await importPdf(db, files, { uri: 'bad', name: 'x.pdf' })).status, 'invalid');
  assert.equal((await importPdf(db, files, { uri: 'empty', name: 'y.pdf' })).status, 'invalid');

  let checks = 0;
  const cancelled = await importPdf(db, files, { uri: 'c', name: 'c.pdf' }, () => ++checks > 1);
  assert.equal(cancelled.status, 'cancelled');

  assert.equal(stored.size, 1);
  assert.equal((await listBooks(db)).length, 1);
});

test('içe aktarma: kayıt veya kopyalama hatasında dosya silinir', async () => {
  const db = await freshDb();
  const { files, stored } = memoryFiles({ a: PDF });
  const failingDb: SqlDb = { ...db, runAsync: async () => Promise.reject(new Error('disk dolu')) };
  const result = await importPdf(failingDb, files, { uri: 'a', name: 'a.pdf' });
  assert.equal(result.status, 'failed');
  assert.equal(stored.size, 0);
  const copyFails = { ...files, copyIn: async () => Promise.reject(new Error('erişim yok')) };
  assert.equal((await importPdf(db, copyFails, { uri: 'a', name: 'a.pdf' })).status, 'failed');
});

test('güncelleme, silme ve ilişkili kayıtlar', async () => {
  const raw = new DatabaseSync(':memory:');
  const db = openDb(raw);
  await migrate(db);
  const { files } = memoryFiles({ a: PDF });
  const result = await importPdf(db, files, { uri: 'a', name: 'a.pdf' });
  assert.ok(result.status === 'added');
  const { id } = result.book;

  await updateBook(db, id, { title: "O'Brien'ın Kitabı", readingStatus: 'completed', isFavorite: true }, 123);
  let [book] = await listBooks(db);
  assert.equal(book.title, "O'Brien'ın Kitabı");
  assert.equal(book.completedAt, 123);
  assert.ok(book.isFavorite);
  await updateBook(db, id, { readingStatus: 'reading' });
  [book] = await listBooks(db);
  assert.equal(book.completedAt, null);
  assert.equal(continueBook([book])?.id, id);

  raw.prepare('INSERT INTO bookmarks VALUES (?,?,?,?,?)').run('m', id, 1, 't', 1);
  await deleteBook(db, id);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM bookmarks').get()!.n, 0);
  assert.deepEqual(await listBooks(db), []);
});

test('ayarlar kalıcı; bozuk değer varsayılana döner', async () => {
  const db = await freshDb();
  assert.deepEqual(await loadSettings(db), DEFAULT_SETTINGS);
  await saveSetting(db, 'userName', 'Şule');
  await saveSetting(db, 'dailyGoalMinutes', 30);
  await saveSetting(db, 'dailyGoalMinutes', 45);
  await db.runAsync("INSERT INTO settings VALUES ('themeMode', '{bozuk')", []);
  assert.deepEqual(await loadSettings(db), { ...DEFAULT_SETTINGS, userName: 'Şule', dailyGoalMinutes: 45 });
});

test('kitaplık sorgusu ve özetler', () => {
  const base = {
    filePath: '', fileSize: 10, contentHash: '', pageCount: null, coverUri: null, lastReadPage: 1, progress: 0,
    completedAt: null, collectionId: null, zoom: 1,
  };
  const books = [
    { ...base, id: '1', title: 'Zeytin', author: 'Ömer', addedAt: 1, lastOpenedAt: 9, readingStatus: 'reading' as const, isFavorite: false },
    { ...base, id: '2', title: 'Ada', author: 'Işıl', addedAt: 2, lastOpenedAt: null, readingStatus: 'unread' as const, isFavorite: true },
  ];
  const ids = (list: { id: string }[]) => list.map((b) => b.id);
  assert.deepEqual(ids(queryBooks(books, '', 'all', 'title')), ['2', '1']);
  assert.deepEqual(ids(queryBooks(books, '', 'all', 'author')), ['2', '1']);
  assert.deepEqual(ids(queryBooks(books, '', 'all', 'addedAt')), ['2', '1']);
  assert.deepEqual(ids(queryBooks(books, '', 'all', 'lastOpenedAt')), ['1', '2']);
  assert.deepEqual(ids(queryBooks(books, 'omer', 'all', 'title')), ['1']);
  assert.deepEqual(ids(queryBooks(books, '', 'favorite', 'title')), ['2']);
  assert.deepEqual(ids(queryBooks(books, '', 'completed', 'title')), []);
  assert.equal(summarize(books).totalBytes, 20);
  assert.equal(continueBook(books)?.id, '1');
  assert.equal(recentActivities(books, 2)[0].type, 'opened');
});

test('klasörler: iç içe, taşıma, ad denetimi; silmek kitap silmez', async () => {
  const db = await freshDb();
  let folders = await listFolders(db);
  assert.deepEqual(childFolders(folders, null).map((f) => f.name), ['Psikoloji', 'Romanlar']);

  const roman = folders.find((f) => f.name === 'Romanlar')!;
  const turk = await createFolder(db, 'Türk Romanı', roman.id);
  const klasik = await createFolder(db, 'Klasikler', turk);
  const { files } = memoryFiles({ a: PDF, b: `${PDF}b` });
  await importPdf(db, files, { uri: 'a', name: 'a.pdf' }, undefined, klasik);
  await importPdf(db, files, { uri: 'b', name: 'b.pdf' });
  folders = await listFolders(db);
  let books = await listBooks(db);
  assert.equal(booksUnder(folders, books, roman.id).length, 1);
  assert.deepEqual(folderPath(folders, klasik).map((f) => f.name), ['Romanlar', 'Türk Romanı', 'Klasikler']);
  assert.ok(folderNameError(folders, ' TÜRK ROMANI ', roman.id));
  assert.equal(folderNameError(folders, 'Türk Romanı', null), null);
  assert.ok(folderNameError(folders, '  ', null));

  await moveBooks(db, books.map((b) => b.id), turk);
  await deleteFolder(db, folders.find((f) => f.id === turk)!);
  folders = await listFolders(db);
  books = await listBooks(db);
  assert.equal(books.length, 2);
  assert.ok(books.every((b) => b.collectionId === roman.id));
  assert.equal(folders.find((f) => f.id === klasik)!.parentId, roman.id);
});

test('raf dizilimi ve kapak kaydı', async () => {
  assert.equal(spineWidth(null), 32);
  assert.equal(spineWidth(10), 28);
  assert.equal(spineWidth(5000), 44);
  assert.deepEqual(packShelves([40, 40, 40, 200, 10], (w) => w, 100, 1), [[40, 40], [40], [200], [10]]);
  assert.deepEqual(packShelves([], (w: number) => w, 100, 1), []);

  const db = await freshDb();
  const { files } = memoryFiles({ a: PDF });
  const result = await importPdf(db, files, { uri: 'a', name: 'a.pdf' });
  assert.ok(result.status === 'added');
  await setCover(db, result.book.id, 312, 'covers/a.jpg');
  const [book] = await listBooks(db);
  assert.equal(book.pageCount, 312);
  assert.equal(book.coverUri, 'covers/a.jpg');
});

test('metin eşleştirme: boşluk, tire ve büyük harf farkı yok sayılır', () => {
  const text = 'İnsanın an-\nlam arayışı ve ANLAM';
  assert.deepEqual(findAll(text, 'anlam').map(([a, b]) => text.slice(a, b)), ['an-\nlam', 'ANLAM']);
  assert.equal(findAll(text, 'insanın')[0][0], 0);
  assert.deepEqual(findAll(text, '   '), []);
});

test('sesli okuma metni temizlenir', () => {
  const lines = ['KÜRK MANTOLU MADONNA 12', 'Raif Efendi sessiz bir adam-', 'dı. Dr. Ahmet A. Bey geldi.', '"Nasılsın?" dedi. 3. bölüm', 'burada biter…', '13'];
  const sentences = pageSentences(lines, [['KÜRK MANTOLU MADONNA 11']]);
  assert.deepEqual(sentences, ['Raif Efendi sessiz bir adamdı.', 'Dr. Ahmet A. Bey geldi.', '"Nasılsın?" dedi.', '3. bölüm burada biter…']);
  assert.ok(splitSentences('a '.repeat(400)).every((s) => s.length <= 300));
  assert.deepEqual(pageSentences([], []), []);
});

test('sesli okuma denetimi: sırayla okur, duraklatır, boş sayfayı atlar', () => {
  const spoken: string[] = [];
  let done = () => {};
  const requested: number[] = [];
  const controller = new SpeechController(
    { speak: (text, cb) => { spoken.push(text); done = cb.onDone; }, stop: () => {} },
    (page) => requested.push(page),
    () => 3,
    () => {},
  );
  controller.start(1);
  controller.provide(1, ['Bir.', 'İki.']);
  const stale = done;
  controller.pause();
  stale();
  assert.equal(controller.state.index, 0);
  controller.resume();
  done();
  done();
  assert.equal(controller.state.status, 'loading');
  controller.provide(2, []);
  controller.provide(3, ['Üç.']);
  done();
  assert.equal(controller.state.status, 'idle');
  assert.deepEqual(spoken, ['Bir.', 'Bir.', 'İki.', 'Üç.']);
  assert.deepEqual(requested, [1, 2, 3]);
});

test('okuma süresi: açık bırakılan kitap sayılmaz', () => {
  const minute = 60_000;
  const t = new SessionTracker(1, 0);
  t.activity(1 * minute, 2);
  t.activity(2 * minute, 3);
  t.activity(32 * minute, 3); // yarım saat hareketsiz
  t.activity(33 * minute, 4);
  const session = t.finish(90 * minute)!;
  assert.equal(session.duration, 4 * 60);
  assert.equal(session.pagesRead, 4);
  assert.equal(new SessionTracker(1, 0).finish(5_000), null);
  assert.equal(new SessionTracker(1, 0).finish(60 * minute)!.duration, 60);
});

test('istatistik: gün, seri ve en çok okunan', () => {
  const at = (day: number) => new Date(2026, 2, day, 21).getTime();
  const s = (day: number, duration: number, bookId = 'a') => ({ id: `${day}${bookId}`, bookId, startedAt: at(day), endedAt: at(day), duration, pagesRead: 2 });
  const sessions = [s(25, 100), s(27, 1300), s(28, 600, 'b'), s(29, 1500)];
  assert.equal(streak(sessions, at(30)), 3);
  assert.equal(streak(sessions, at(31)), 0);
  assert.equal(lastDays(sessions, 7, at(29)).at(-1)!.seconds, 1500);
  const summary = readingSummary(sessions, [], 20, at(29));
  assert.equal(summary.totalSeconds, 3500);
  assert.equal(summary.todaySeconds, 1500);
  assert.equal(summary.goalDaysThisWeek, 2);
  assert.equal(summary.mostRead!.seconds, 2900);
  assert.equal(formatDuration(3720), '1 sa 2 dk');
});

test('yer imi, not, vurgu, konum ve yedekten geri yükleme', async () => {
  const db = await freshDb();
  const { files } = memoryFiles({ a: PDF });
  const result = await importPdf(db, files, { uri: 'a', name: 'a.pdf' });
  assert.ok(result.status === 'added');
  const { id, filePath } = result.book;
  await addBookmark(db, id, 3, 'Başlangıç');
  await addNote(db, id, 4, 'not', 'seçim');
  await addHighlight(db, id, 5, 'metin', 'pink', '[]');
  const [note] = await listNotes(db, id);
  await updateNote(db, note.id, 'yeni');
  await savePosition(db, id, 7, 0.5, 1.5, 99);
  await insertSession(db, { id: 's', bookId: id, startedAt: 1, endedAt: 2, duration: 30, pagesRead: 1 });
  const [book] = await listBooks(db);
  assert.deepEqual([book.lastReadPage, book.zoom, book.readingStatus, book.lastOpenedAt], [7, 1.5, 'reading', 99]);

  const bytes: number[] = [];
  const manifest = await collectManifest(db, (path) => (path === filePath ? 4 : null));
  await writeHeader({ write: async (b) => void bytes.push(...b) }, manifest);
  let offset = 0;
  const parsed = await readHeader({ read: async (n) => Uint8Array.from(bytes.slice(offset, (offset += n))) });
  assert.deepEqual(parsed.files, [{ path: filePath, size: 4 }]);

  const other = await freshDb();
  assert.deepEqual(await restoreRecords(other, parsed), { added: 1, skipped: 0 });
  assert.deepEqual(await restoreRecords(other, parsed), { added: 0, skipped: 1 });
  assert.equal((await listBookmarks(other, id)).length, 1);
  assert.equal((await listNotes(other, id))[0].content, 'yeni');
  assert.equal((await listHighlights(other, id))[0].color, 'pink');
  assert.equal((await listSessions(other)).length, 1);

  await deleteMark(other, 'note', note.id);
  assert.equal((await listNotes(other, id)).length, 0);
});

test('yedek: güvensiz yol ve yabancı dosya reddedilir', async () => {
  const from = (text: string) => {
    const data = new TextEncoder().encode(text);
    let offset = 0;
    return { read: async (n: number) => data.slice(offset, (offset += n)) };
  };
  await assert.rejects(readHeader(from('merhaba dünya, bu yedek değil')));
  const json = JSON.stringify({ version: 1, files: [{ path: '../SQLite/raf.db', size: 1 }] });
  await assert.rejects(readHeader(from(`RAFB1\n${String(json.length).padStart(12, '0')}${json}`)), /bozuk/);
});

test('klasör kendi altına taşınamaz', async () => {
  const db = await freshDb();
  const a = await createFolder(db, 'A', null);
  const b = await createFolder(db, 'B', a);
  await moveFolders(db, [a], b);
  assert.equal((await listFolders(db)).find((f) => f.id === a)!.parentId, null);
  await moveFolders(db, [b], null);
  assert.equal((await listFolders(db)).find((f) => f.id === b)!.parentId, null);
});

test('açık kitap: kapak tek, sonrası ikişer; uçlarda taşma yok', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((p) => spreadStart(p, true)), [1, 2, 2, 4, 4]);
  assert.deepEqual(spreadPages(1, true, 9), [1]);
  assert.deepEqual(spreadPages(8, true, 8), [8]);
  assert.equal(neighborSpread(1, 1, true, 9), 2);
  assert.equal(neighborSpread(3, -1, true, 9), 1);
  assert.equal(neighborSpread(1, -1, true, 9), null);
  assert.equal(neighborSpread(8, 1, true, 9), null);
  assert.equal(neighborSpread(5, 1, false, 9), 6);
});

test('PDF yazar adı: yalnızca kişi adına benzeyen alınır ve elle girilen korunur', async () => {
  assert.equal(plausibleAuthor('  Joe  Navarro '), 'Joe Navarro');
  assert.equal(plausibleAuthor('Sabahattin Ali'), 'Sabahattin Ali');
  for (const bad of ['Admin', 'user', 'Microsoft Office User', 'DESKTOP-4F2 PC', 'www.kitap.com indir', 'Ali', '', undefined]) {
    assert.equal(plausibleAuthor(bad), '', String(bad));
  }
  const db = await freshDb();
  const { files } = memoryFiles({ a: PDF });
  const result = await importPdf(db, files, { uri: 'a', name: 'a.pdf' });
  assert.ok(result.status === 'added');
  await setCover(db, result.book.id, 10, 'covers/a.jpg', 'Joe Navarro');
  assert.equal((await listBooks(db))[0].author, 'Joe Navarro');
  await setCover(db, result.book.id, 10, 'covers/a.jpg', 'Başka Biri');
  assert.equal((await listBooks(db))[0].author, 'Joe Navarro');
});
