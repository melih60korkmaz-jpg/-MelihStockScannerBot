import type { ReadingStatus } from '../types/models.ts';

export const STATUS_LABELS: Record<ReadingStatus, string> = {
  unread: 'Okunmadı',
  reading: 'Okunuyor',
  completed: 'Tamamlandı',
  later: 'Sonra okunacak',
};

export const STATUS_ORDER: ReadingStatus[] = ['unread', 'reading', 'completed', 'later'];

export const UNKNOWN_AUTHOR = 'Bilinmeyen yazar';
