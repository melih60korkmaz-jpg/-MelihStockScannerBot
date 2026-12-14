/**
 * Depolama soyutlaması. İlk sürüm localStorage kullanır.
 * Supabase'e geçişte aynı arayüzü uygulayan yeni bir adaptör yazmak yeterlidir
 * (ör. `SupabaseAdapter` → load/save içinde `supabase.from('progress')...`).
 */
export interface StorageAdapter { load(): unknown | null; save(data: unknown): void; clear(): void }
const KEY = 'lingua.v1';
export const localAdapter: StorageAdapter = {
  load() { try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch { return null; } },
  save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* kota dolu olabilir */ } },
  clear() { try { localStorage.removeItem(KEY); } catch { /* yok say */ } },
};
export let storage: StorageAdapter = localAdapter;
export const setStorage = (a: StorageAdapter) => { storage = a; };
