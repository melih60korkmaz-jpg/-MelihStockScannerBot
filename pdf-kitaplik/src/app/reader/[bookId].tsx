import Ionicons from '@expo/vector-icons/Ionicons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, FlatList, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { IconButton } from '../../components/common/IconButton';
import { Sheet } from '../../components/common/Sheet';
import { Text } from '../../components/common/Text';
import { TextDialog } from '../../components/common/TextDialog';
import { AudioBar } from '../../components/reader/AudioBar';
import { HIGHLIGHT_COLORS, MarksList } from '../../components/reader/MarksList';
import { ProgressSlider } from '../../components/reader/ProgressSlider';
import { ReaderSettingsScroll } from '../../components/reader/ReaderSettingsSheet';
import { SearchPanel, type SearchState } from '../../components/reader/SearchPanel';
import { pageSentences } from '../../features/audio/textCleaning';
import { useReaderSpeech } from '../../features/audio/useReaderSpeech';
import { useMarks } from '../../features/bookmarks/useMarks';
import { useLibrary } from '../../features/library/LibraryProvider';
import { EngineView, type EngineHandle } from '../../features/pdf-reader/EngineView';
import { usePageFeedback } from '../../features/pdf-reader/usePageFeedback';
import { useReadingSession } from '../../features/pdf-reader/useReadingSession';
import { useSettings } from '../../features/settings/SettingsProvider';
import { PAGE_DWELL } from '../../features/statistics/sessionTracker';
import type { EngineMessage, OutlineItem, ReaderOptions } from '../../services/pdf/protocol';
import { bookFileExists } from '../../services/storage/bookFiles';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import type { Book, HighlightColor } from '../../types/models';

export default function ReaderRoute() {
  const { bookId, page } = useLocalSearchParams<{ bookId: string; page?: string }>();
  const book = useLibrary().books.find((b) => b.id === bookId);
  if (!book || !bookFileExists(book.filePath)) {
    return (
      <SafeAreaView style={styles.center}>
        <EmptyState icon="alert-circle-outline" title="Kitap açılamadı" message="Dosya cihazda bulunamadı. Kitabı silip yeniden ekleyebilirsin." />
        <Button variant="secondary" label="Geri dön" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }
  return <Reader key={book.id} book={book} startPage={Number(page) || book.lastReadPage} />;
}

type Panel = 'menu' | 'contents' | 'marks' | 'search' | 'settings' | null;
type Selection = Extract<EngineMessage, { type: 'selection' }>;

function Reader({ book, startPage }: { book: Book; startPage: number }) {
  const { settings } = useSettings();
  const { isDark, colors } = useTheme();
  const { savePosition, update } = useLibrary();
  const engine = useRef<EngineHandle>(null);
  const marks = useMarks(book.id);
  const touch = useReadingSession(book.id, startPage);

  const [page, setPage] = useState(startPage);
  const [pageCount, setPageCount] = useState(book.pageCount ?? 0);
  const [opened, setOpened] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [search, setSearch] = useState<SearchState | null>(null);
  const [searching, setSearching] = useState(false);
  const [audio, setAudio] = useState(false);
  const [outline, setOutline] = useState<OutlineItem[]>([]);
  // Parola saklanmaz; her açılışta sorulur.
  const [password, setPassword] = useState<{ wrong: boolean } | null>(null);
  const passwordSent = useRef(false);
  const passwordAsked = useRef(0);
  // Sayfa → metin katmanı var mı; mesajlar konumdan önce gelebileceği için sayfa başına tutulur.
  const [textPages, setTextPages] = useState<Record<number, boolean>>({});
  const [dialog, setDialog] = useState<'jump' | 'note' | 'bookmark' | null>(null);

  const feedback = usePageFeedback();
  const dims = useWindowDimensions();
  const twoUp = settings.pageMode === 'paged' && (settings.twoPages || (settings.landscapeSpread && dims.width > dims.height));
  const theme = settings.readerTheme === 'auto' ? (isDark ? 'dark' : 'light') : settings.readerTheme;
  const options: ReaderOptions = {
    page: startPage,
    zoom: book.zoom,
    mode: settings.pageMode,
    direction: settings.pageDirection,
    transition: settings.pageTransition,
    fit: settings.pageFit,
    spread: twoUp,
    theme,
    brightness: settings.brightness,
    paper: settings.paperEffect,
  };
  // İlk açılış seçenekleri sabit kalır; sonraki değişiklikler `update` ile gönderilir.
  const [initial] = useState(options);

  const call = useCallback((command: string, ...args: unknown[]) => engine.current?.call(command, ...args), []);
  const speech = useReaderSpeech({
    pageCount,
    requestPage: (p) => call('pageText', p),
    onSentence: (p, sentence) => {
      call('speak', p, sentence);
      if (p !== null) touch(p);
    },
  });

  useEffect(() => {
    if (!opened) return;
    const { page: _, zoom: __, ...rest } = options;
    call('update', rest);
  }, [opened, options.mode, options.direction, options.transition, options.fit, options.spread, options.theme, options.brightness, options.paper]);

  useEffect(() => {
    if (!opened) return;
    call('setHighlights', marks.highlights.map((h) => ({ id: h.id, page: h.pageNumber, color: h.color, rects: JSON.parse(h.position) })));
  }, [opened, marks.highlights]);

  useEffect(() => {
    if (!settings.keepAwake) return;
    activateKeepAwakeAsync('reader').catch(() => {});
    return () => void deactivateKeepAwake('reader').catch(() => {});
  }, [settings.keepAwake]);

  // Konum sık yazılmaz: değişiklikler biriktirilir, çıkışta ve arka planda hemen kaydedilir.
  const pending = useRef<{ page: number; progress: number; zoom: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const save = useRef(savePosition);
  save.current = savePosition;
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const position = pending.current;
    pending.current = null;
    if (position) save.current(book.id, position.page, position.progress, position.zoom).catch(() => {});
  }, [book.id]);
  const remember = (next: number, zoom: number, count = pageCount) => {
    pending.current = { page: next, progress: count ? next / count : 0, zoom };
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1500);
  };
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => state !== 'active' && flush());
    return () => {
      subscription.remove();
      flush();
    };
  }, [flush]);

  // Son sayfada biraz kalınca kitap tamamlanmış sayılır.
  useEffect(() => {
    // Açık kitapta son açılımın sol sayfası da son sayfa sayılır.
    const atEnd = page >= pageCount - (twoUp && pageCount % 2 === 1 ? 1 : 0);
    if (!opened || pageCount < 2 || !atEnd || book.readingStatus === 'completed') return;
    const done = setTimeout(() => {
      flush();
      update(book.id, { readingStatus: 'completed' }).catch(() => {});
    }, PAGE_DWELL);
    return () => clearTimeout(done);
  }, [opened, page, pageCount, twoUp, book.readingStatus]);

  const onMessage = (message: EngineMessage) => {
    switch (message.type) {
      case 'opened':
        setPageCount(message.pageCount);
        setOpened(true);
        call('outline');
        setPage(Math.min(startPage, message.pageCount));
        remember(Math.min(startPage, message.pageCount), book.zoom, message.pageCount);
        break;
      case 'password':
        passwordSent.current = false;
        passwordAsked.current++;
        setPassword({ wrong: message.wrong });
        break;
      case 'outline':
        setOutline(message.items);
        break;
      case 'position':
        setPage(message.page);
        setSelection(null);
        touch(message.page);
        remember(message.page, message.zoom);
        break;
      case 'rendered':
        setTextPages((current) =>
          current[message.page] === message.hasText ? current : { ...current, [message.page]: message.hasText },
        );
        break;
      case 'turn':
        // Sesli okuma sayfayı kendisi çevirirken hışırtı konuşmayı bölmesin.
        feedback(speech.state.status === 'playing');
        break;
      case 'tap':
        touch();
        setChrome((value) => !value);
        break;
      case 'selection':
        touch();
        setSelection(message);
        break;
      case 'selection-clear':
        setSelection(null);
        break;
      case 'highlight-tap': {
        const highlight = marks.highlights.find((h) => h.id === message.id);
        if (!highlight) break;
        Alert.alert('Vurgu', highlight.selectedText.slice(0, 200), [
          { text: 'Vazgeç', style: 'cancel' },
          { text: 'Vurguyu kaldır', style: 'destructive', onPress: () => marks.remove('highlight', highlight.id) },
        ]);
        break;
      }
      case 'search':
        setSearch((current) => (current?.query === message.query ? { ...current, matches: message.matches, done: message.done } : current));
        break;
      case 'page-text':
        speech.controller.provide(message.page, pageSentences(message.lines, message.neighbors));
        break;
      case 'error':
        // Açıldıktan sonraki tek sayfalık hata okumayı kesmez.
        if (!opened) setError('PDF açılamadı. Dosya bozuk olabilir.');
        break;
    }
  };

  const goTo = (target: number) => {
    const next = Math.min(Math.max(1, target), pageCount || 1);
    touch(next);
    call('goTo', next);
  };

  const startSearch = (query: string) => {
    setSearch({ query, matches: [], done: false, index: 0 });
    call('markSearch', query);
    call('search', query);
  };
  const openResult = (index: number) => {
    if (!search?.matches[index]) return;
    setSearch({ ...search, index });
    setSearching(true);
    setPanel(null);
    goTo(search.matches[index].page);
  };
  const closeSearch = () => {
    setSearching(false);
    setSearch(null);
    call('cancelSearch');
    call('markSearch', '');
  };

  const clearSelection = () => {
    call('clearSelection');
    setSelection(null);
  };
  const highlight = (color: HighlightColor) => {
    if (!selection?.rects.length) return;
    marks.addHighlight(selection.page, selection.text, color, JSON.stringify(selection.rects));
    clearSelection();
  };

  const bookmark = marks.bookmarks.find((b) => b.pageNumber === page);
  const noText = textPages[page] === false;
  // İçinde bulunulan bölüm: başlangıcı geçerli sayfadan sonra olmayan son başlık.
  const chapter = outline.reduce((found, item, i) => (item.page <= page ? i : found), -1);
  const background = { light: '#ecebe6', dark: '#151614', sepia: '#e6dcc4' }[theme];

  if (error) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState icon="alert-circle-outline" title="Kitap açılamadı" message={error} />
        <Button
          label="Tekrar dene"
          onPress={() => {
            setError(null);
            setOpened(false);
            setAttempt(attempt + 1);
          }}
        />
        <Button variant="secondary" label="Geri dön" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const bar = [styles.bar, { backgroundColor: colors.card, borderColor: colors.divider }];
  const menu: [keyof typeof Ionicons.glyphMap, string, () => void][] = [
    ...(outline.length ? [['list-outline', 'İçindekiler', () => setPanel('contents')] as (typeof menu)[number]] : []),
    ['bookmarks-outline', 'Yer imleri, notlar, vurgular', () => setPanel('marks')],
    ['create-outline', 'Bu sayfaya not ekle', () => { setPanel(null); setDialog('note'); }],
    ['volume-high-outline', 'Sesli oku', () => { setPanel(null); setAudio(true); speech.controller.start(page); }],
    ['settings-outline', 'Okuma ayarları', () => setPanel('settings')],
    ['expand-outline', 'Tam ekran', () => { setPanel(null); setChrome(false); }],
    ['information-circle-outline', 'Kitap bilgileri', () => { setPanel(null); router.push({ pathname: '/book/[bookId]', params: { bookId: book.id } }); }],
  ];

  return (
    <SafeAreaView edges={chrome ? ['top', 'left', 'right', 'bottom'] : ['left', 'right']} style={[styles.fill, { backgroundColor: chrome ? colors.card : background }]}>
      <StatusBar hidden={!chrome} style={isDark ? 'light' : 'dark'} />
      {chrome && (
        <View style={[bar, styles.top]}>
          <IconButton icon="chevron-back" label="Geri dön" onPress={() => router.back()} />
          <Text variant="heading" numberOfLines={1} style={styles.title}>
            {book.title}
          </Text>
          <IconButton
            accent={!!bookmark}
            icon={bookmark ? 'bookmark' : 'bookmark-outline'}
            label={bookmark ? 'Yer imini kaldır' : 'Yer imi ekle'}
            onPress={() => (bookmark ? marks.remove('bookmark', bookmark.id) : setDialog('bookmark'))}
          />
          <IconButton icon="search" label="Kitapta ara" onPress={() => setPanel('search')} />
          <IconButton icon="ellipsis-horizontal" label="Diğer işlemler" onPress={() => setPanel('menu')} />
        </View>
      )}

      <View style={[styles.fill, { backgroundColor: background }]}>
        <EngineView
          key={attempt}
          ref={engine}
          filePath={book.filePath}
          fileSize={book.fileSize}
          reader={initial}
          onMessage={onMessage}
          onFail={setError}
        />
        {!opened && (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text variant="caption" tone="secondary">
              Kitap açılıyor…
            </Text>
          </View>
        )}
        {noText && chrome && (
          <View style={[styles.notice, { backgroundColor: colors.card }]}>
            <Text variant="small" tone="secondary">
              Bu sayfada metin katmanı yok (taranmış olabilir): seçim, arama ve sesli okuma çalışmaz.
            </Text>
          </View>
        )}
      </View>

      {selection && (
        <View style={[bar, styles.selection]}>
          {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((color) => (
            <Pressable
              key={color}
              accessibilityRole="button"
              accessibilityLabel={`${{ yellow: 'Sarı', green: 'Yeşil', blue: 'Mavi', pink: 'Pembe' }[color]} ile vurgula`}
              onPress={() => highlight(color)}
              style={[styles.color, { backgroundColor: HIGHLIGHT_COLORS[color] }]}
            />
          ))}
          <IconButton icon="create-outline" label="Seçime not ekle" onPress={() => setDialog('note')} />
          <IconButton icon="close" label="Seçimi kapat" onPress={clearSelection} />
        </View>
      )}

      {searching && search && (
        <View style={[bar, styles.selection]}>
          <IconButton icon="chevron-back" label="Önceki sonuç" onPress={() => openResult(search.index - 1)} />
          <Text variant="caption">
            “{search.query}” {search.index + 1}/{search.matches.length}
          </Text>
          <IconButton icon="chevron-forward" label="Sonraki sonuç" onPress={() => openResult(search.index + 1)} />
          <IconButton icon="list" label="Sonuç listesi" onPress={() => setPanel('search')} />
          <IconButton icon="close" label="Aramayı kapat" onPress={closeSearch} />
        </View>
      )}

      {audio && (
        <>
          <AudioBar state={speech.state} controller={speech.controller} page={page} />
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              speech.controller.stop();
              setAudio(false);
            }}
            style={[styles.closeAudio, { backgroundColor: colors.card }]}>
            <Text variant="caption" tone="accent">
              Sesli okumayı kapat
            </Text>
          </Pressable>
        </>
      )}

      {chrome && (
        <View style={[bar, styles.bottom]}>
          <IconButton icon="arrow-back" label="Önceki sayfa" onPress={() => { touch(); call('previous'); }} />
          <ProgressSlider page={pageCount ? page : 1} pageCount={pageCount || 2} onChange={goTo} />
          <Pressable accessibilityRole="button" accessibilityLabel="Sayfaya git" onPress={() => setDialog('jump')} style={styles.pageLabel}>
            <Text variant="caption">
              {page} / {pageCount || '…'}
            </Text>
          </Pressable>
          <IconButton icon="arrow-forward" label="Sonraki sayfa" onPress={() => { touch(); call('next'); }} />
        </View>
      )}

      {panel === 'menu' && (
        <Sheet title={book.title.slice(0, 40)} onClose={() => setPanel(null)}>
          {menu.map(([icon, label, onPress]) => (
            <Pressable key={label} accessibilityRole="button" onPress={onPress} style={[styles.menuRow, { borderColor: colors.divider }]}>
              <Ionicons name={icon} size={22} color={colors.accent} />
              <Text>{label}</Text>
            </Pressable>
          ))}
        </Sheet>
      )}
      {panel === 'contents' && (
        <Sheet title="İçindekiler" onClose={() => setPanel(null)}>
          <FlatList
            data={outline}
            keyExtractor={(_, i) => String(i)}
            renderItem={({ item, index }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: index === chapter }}
                onPress={() => {
                  setPanel(null);
                  goTo(item.page);
                }}
                style={[styles.menuRow, { borderColor: colors.divider, paddingLeft: item.depth * spacing.lg }]}>
                <Text style={styles.title} numberOfLines={2} tone={index === chapter ? 'accent' : 'primary'}>
                  {item.title}
                </Text>
                <Text variant="caption" tone="secondary">
                  {item.page}
                </Text>
              </Pressable>
            )}
          />
        </Sheet>
      )}
      {password && (
        <TextDialog
          key={passwordAsked.current}
          title={password.wrong ? 'Parola yanlış' : 'Parola korumalı PDF'}
          label="Parola"
          secure
          maxLength={128}
          validate={(value) => (value ? null : 'Parolayı gir')}
          onSubmit={(value) => {
            passwordSent.current = true;
            call('password', value);
          }}
          onClose={() => {
            setPassword(null);
            if (!passwordSent.current) router.back();
          }}
        />
      )}
      {panel === 'marks' && (
        <Sheet title="İşaretlerim" onClose={() => setPanel(null)}>
          <ScrollView>
            <MarksList
              store={marks}
              onOpenPage={(target) => {
                setPanel(null);
                goTo(target);
              }}
            />
          </ScrollView>
        </Sheet>
      )}
      {panel === 'search' && (
        <Sheet title="Kitapta ara" onClose={() => setPanel(null)}>
          <SearchPanel state={search} onSearch={startSearch} onOpen={openResult} />
        </Sheet>
      )}
      {panel === 'settings' && (
        <Sheet title="Okuma ayarları" onClose={() => setPanel(null)}>
          <ReaderSettingsScroll />
        </Sheet>
      )}

      {dialog === 'jump' && (
        <TextDialog
          title="Sayfaya git"
          label="Sayfa numarası"
          numeric
          maxLength={6}
          validate={(value) => (/^\d+$/.test(value.trim()) && +value >= 1 && +value <= pageCount ? null : `1 ile ${pageCount} arasında bir sayı gir`)}
          onSubmit={(value) => goTo(Number(value))}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'bookmark' && (
        <TextDialog
          title="Yer imi"
          label="Ad"
          initialValue={`Sayfa ${page}`}
          maxLength={60}
          onSubmit={(value) => marks.addBookmark(page, value)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'note' && (
        <TextDialog
          title={`Not · sayfa ${selection?.page ?? page}`}
          label="Not"
          multiline
          maxLength={4000}
          onSubmit={(value) => {
            marks.addNote(selection?.page ?? page, value, selection?.text ?? null);
            clearSelection();
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, pointerEvents: 'none' },
  notice: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: spacing.sm, padding: spacing.sm, borderRadius: radius.md },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.xs, borderColor: 'transparent' },
  top: { borderBottomWidth: StyleSheet.hairlineWidth },
  bottom: { borderTopWidth: StyleSheet.hairlineWidth, minHeight: 52 },
  title: { flex: 1, marginHorizontal: spacing.xs },
  pageLabel: { minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center' },
  selection: { justifyContent: 'space-around', minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth },
  color: { width: 32, height: 32, borderRadius: 16 },
  closeAudio: { alignItems: 'center', paddingBottom: spacing.sm },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 50, borderBottomWidth: StyleSheet.hairlineWidth },
});
