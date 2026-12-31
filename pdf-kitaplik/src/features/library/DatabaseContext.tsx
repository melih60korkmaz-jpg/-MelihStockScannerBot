import { createContext, useContext } from 'react';

import type { SqlDb } from '../../database/types';

export const DatabaseContext = createContext<SqlDb | null>(null);

export function useDatabase(): SqlDb {
  const db = useContext(DatabaseContext);
  if (!db) throw new Error('Veritabanı hazır değil');
  return db;
}
