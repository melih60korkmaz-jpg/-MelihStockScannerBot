export type ReadingStatus = 'unread' | 'reading' | 'completed' | 'later';

export interface Book {
  id: string;
  title: string;
  author: string;
  /** Uygulama belge klasörüne göreli yol. iOS'ta mutlak yol güncellemelerde değişebildiği için saklanmaz. */
  filePath: string;
  fileSize: number;
  contentHash: string;
  /** PDF motoru (Aşama 2) okuyana kadar bilinmez. */
  pageCount: number | null;
  coverUri: string | null;
  addedAt: number;
  lastOpenedAt: number | null;
  lastReadPage: number;
  /** 0–1 */
  progress: number;
  readingStatus: ReadingStatus;
  completedAt: number | null;
  collectionId: string | null;
  isFavorite: boolean;
  /** Okuyucuda son kullanılan yakınlaştırma; 1 = sığdırılmış. */
  zoom: number;
}

export interface Bookmark {
  id: string;
  bookId: string;
  pageNumber: number;
  title: string;
  createdAt: number;
}

export interface Note {
  id: string;
  bookId: string;
  pageNumber: number;
  content: string;
  selectedText: string | null;
  createdAt: number;
  updatedAt: number;
}

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';

export interface Highlight {
  id: string;
  bookId: string;
  pageNumber: number;
  selectedText: string;
  color: HighlightColor;
  /** Sayfaya göre normalize edilmiş dikdörtgenler (JSON). */
  position: string;
  createdAt: number;
}

export interface ReadingSession {
  id: string;
  bookId: string;
  startedAt: number;
  endedAt: number;
  /** saniye */
  duration: number;
  pagesRead: number;
}

/** Raf klasörü; `parentId` doluysa başka bir klasörün içindedir. */
export interface Collection {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
}

export type ThemeMode = 'system' | 'light' | 'dark';

export interface Settings {
  themeMode: ThemeMode;
  userName: string;
  dailyGoalMinutes: number;
  libraryView: 'shelf' | 'grid' | 'list';
  /** Okuyucu çerçevesinin teması; PDF içeriği ters çevrilmez. */
  readerTheme: 'auto' | 'light' | 'dark' | 'sepia';
  pageMode: 'scroll' | 'paged';
  pageDirection: 'ltr' | 'rtl';
  pageTransition: 'curl' | 'slide' | 'none';
  pageFit: 'width' | 'page';
  twoPages: boolean;
  paperEffect: boolean;
  /** Yatay tutunca iki sayfa yan yana. */
  landscapeSpread: boolean;
  pageSound: boolean;
  pageHaptic: boolean;
  soundInSilent: boolean;
  /** 0.5–1 arası görüntü parlaklığı. */
  brightness: number;
  keepAwake: boolean;
  speechRate: number;
  speechVoice: string;
  onboardingDone: boolean;
  /** Belge klasörüne göreli yol. */
  profilePhoto: string;
}
