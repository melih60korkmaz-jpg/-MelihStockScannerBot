import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Book, Chapter } from './types';
import { getBook, getChapter, listChapters } from './api';

/** Çevrimdışı okuma: kontrollü saklama (en çok 10 kitap, kitap başına en çok 150 bölüm). */
const IDX = 'yaprak.offline.index';
const MAX_BOOKS = 10, MAX_CH = 150;
export type OfflineEntry = { bookId: string; title: string; author: string; chapterIds: string[]; savedAt: string };

export async function offlineIndex(): Promise<OfflineEntry[]> {
  try { return JSON.parse((await AsyncStorage.getItem(IDX)) ?? '[]'); } catch { return []; }
}
export async function isDownloaded(bookId: string) { return (await offlineIndex()).some((e) => e.bookId === bookId); }

export async function downloadBook(bookId: string): Promise<OfflineEntry> {
  const idx = await offlineIndex();
  if (!idx.some((e) => e.bookId === bookId) && idx.length >= MAX_BOOKS) throw new Error(`En fazla ${MAX_BOOKS} kitap indirilebilir. Önce birini sil.`);
  const book: Book = await getBook(bookId);
  const list = (await listChapters(bookId)).slice(0, MAX_CH);
  const full: Chapter[] = [];
  for (const c of list) full.push(await getChapter(c.id));
  await AsyncStorage.multiSet([
    ...full.map((c) => [`yaprak.offline.ch.${c.id}`, JSON.stringify(c)] as [string, string]),
    [`yaprak.offline.book.${bookId}`, JSON.stringify(book)],
  ]);
  const entry: OfflineEntry = { bookId, title: book.title, author: book.profiles?.username ?? '', chapterIds: full.map((c) => c.id), savedAt: new Date().toISOString() };
  await AsyncStorage.setItem(IDX, JSON.stringify([entry, ...idx.filter((e) => e.bookId !== bookId)]));
  return entry;
}
export async function removeDownload(bookId: string) {
  const idx = await offlineIndex(); const e = idx.find((x) => x.bookId === bookId);
  if (e) await AsyncStorage.multiRemove([...e.chapterIds.map((id) => `yaprak.offline.ch.${id}`), `yaprak.offline.book.${bookId}`]);
  await AsyncStorage.setItem(IDX, JSON.stringify(idx.filter((x) => x.bookId !== bookId)));
}
export async function cachedChapter(id: string): Promise<Chapter | null> {
  const v = await AsyncStorage.getItem(`yaprak.offline.ch.${id}`); return v ? JSON.parse(v) : null;
}
/** Önce ağ; ağ yoksa indirilmiş kopya. */
export async function loadChapter(id: string): Promise<{ chapter: Chapter; offline: boolean }> {
  try { return { chapter: await getChapter(id), offline: false }; }
  catch (e) { const c = await cachedChapter(id); if (c) return { chapter: c, offline: true }; throw e; }
}
export async function offlineChapterList(bookId: string): Promise<Chapter[]> {
  const e = (await offlineIndex()).find((x) => x.bookId === bookId); if (!e) return [];
  const out: Chapter[] = []; for (const id of e.chapterIds) { const c = await cachedChapter(id); if (c) out.push(c); } return out;
}
