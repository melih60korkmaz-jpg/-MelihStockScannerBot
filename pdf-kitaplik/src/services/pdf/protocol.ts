/** React Native ile WebView içindeki PDF motoru arasındaki mesajlar. */
export interface Rect {
  /** Sayfa boyutuna göre 0–1 */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EngineHighlight {
  id: string;
  page: number;
  color: string;
  rects: Rect[];
}

export interface ReaderOptions {
  page: number;
  zoom: number;
  mode: 'scroll' | 'paged';
  direction: 'ltr' | 'rtl';
  transition: 'curl' | 'slide' | 'none';
  fit: 'width' | 'page';
  spread: boolean;
  theme: 'light' | 'dark' | 'sepia';
  brightness: number;
  /** Doğal kâğıt görünümü. */
  paper: boolean;
}

export interface SearchMatch {
  page: number;
  before: string;
  match: string;
  after: string;
}

export interface OutlineItem {
  title: string;
  page: number;
  depth: number;
}

export type EngineMessage =
  | { type: 'ready' }
  | { type: 'range'; begin: number; end: number }
  | { type: 'cover'; pageCount: number; image: string; author: string }
  | { type: 'password'; wrong: boolean }
  | { type: 'outline'; items: OutlineItem[] }
  | { type: 'opened'; pageCount: number }
  | { type: 'rendered'; page: number; hasText: boolean }
  | { type: 'position'; page: number; zoom: number }
  | { type: 'tap' }
  | { type: 'turn' }
  | { type: 'selection'; page: number; text: string; rects: Rect[] }
  | { type: 'selection-clear' }
  | { type: 'highlight-tap'; id: string }
  | { type: 'search'; query: string; matches: SearchMatch[]; done: boolean }
  | { type: 'page-text'; page: number; lines: string[]; neighbors: string[][] }
  | { type: 'error'; message: string };
