import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, AppState, FlatList, KeyboardAvoidingView, Modal, NativeScrollEvent, NativeSyntheticEvent, Platform, Pressable, ScrollView, Share, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as api from '../../src/lib/api';
import { loadChapter, offlineChapterList } from '../../src/lib/offline';
import { friendly, useAsync } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { Button, ErrorState, Loading } from '../../src/components/ui';
import { colors } from '../../src/lib/theme';
import { Block, applyRanges, paginate, parseBlocks, parseInline, plain, tokenize } from '../../src/lib/markup';
import { dateTR } from '../../src/lib/format';
import type { Chapter } from '../../src/lib/types';
import { SERIF, SERIF_BOLD, SERIF_ITALIC } from '../../src/lib/fonts';
import { DoneMark, FadeIn, SmoothBar } from '../../src/components/Motion';
import { animateLayout, useColorFade, useReduceMotion } from '../../src/lib/motion';
import { Icon, IconName } from '../../src/components/Icon';
import { CheckRow } from '../../src/components/kit';
import { useBusy } from '../../src/lib/useBusy';
import * as v2 from '../../src/lib/api2';
import * as a3 from '../../src/lib/api3';
import { InlineSheet, type InlineState } from '../../src/components/InlineSheet';
import { type InlineComment, listInline } from '../../src/lib/inline';
import { makeAnchor, planMoves, resolveAnchor } from '../../src/lib/anchor';

const AFlatList = Animated.createAnimatedComponent(FlatList) as unknown as typeof FlatList;
const THEMES = { light: { bg: '#F5EBDD', fg: '#30251F' }, sepia: { bg: '#EBDCC3', fg: '#4A3426' }, dark: { bg: '#211914', fg: '#EADBC8' } } as const;
type Prefs = { size: number; line: number; para: number; margin: number; v?: number; theme: keyof typeof THEMES; serif: boolean; mode: 'scroll' | 'page' };
const DEFAULTS: Prefs = { size: 18, line: 1.6, para: 14, margin: 20, theme: 'sepia', serif: true, mode: 'page' };
const PREF_KEY = 'yaprak.reader.prefs';
const HL_COLOR = '#C99A6B88';
function groupHl(list: api.Highlight[]): Record<number, api.Highlight[]> { const o: Record<number, api.Highlight[]> = {}; for (const h of list) (o[h.para_index] ??= []).push(h); return o; }

export default function Reader() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { userId } = useAuth();
  const [ch, setCh] = useState<Chapter | null>(null); const [offline, setOffline] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState(false); const [speaking, setSpeaking] = useState(false);
  const [pct, setPct] = useState(0); const [secs, setSecs] = useState(0);
  const [marks, setMarks] = useState<{ hl: Record<number, api.Highlight[]>; bm: Set<number>; bmRows: api.BookmarkRow[] }>({ hl: {}, bm: new Set(), bmRows: [] });
  const healed = useRef(new Set<string>());
  const [sheet, setSheet] = useState<Block | null>(null); const [noteFor, setNoteFor] = useState<{ b: Block; range?: { start: number; end: number } } | null>(null); const [picker, setPicker] = useState<Block | null>(null); const [noteText, setNoteText] = useState('');
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [inl, setInl] = useState<InlineComment[]>([]); const [inlSheet, setInlSheet] = useState<InlineState | null>(null); const [bookAuthor, setBookAuthor] = useState<string | undefined>();
  const refreshInline = useCallback(async () => { try { setInl(await listInline(id)); } catch { /* satır içi yorumlar yüklenemedi: okuma etkilenmez */ } }, [id]);
  const [warn, setWarn] = useState<{ bookId: string; title: string; mature: boolean; text: string | null } | null>(null);
  const [page, setPage] = useState(0);
  const [toc, setToc] = useState(false);
  const scrollX = useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  const [story, setStory] = useState<{ interactive: boolean; choices: v2.Choice[]; hasAudio: boolean; firstId?: string }>({ interactive: false, choices: [], hasAudio: false });
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pager = useRef<FlatList>(null);
  const pos = useRef({ offset: 0, percent: 0 });
  const restored = useRef(false); const lastLog = useRef(Date.now());

  useEffect(() => { AsyncStorage.getItem(PREF_KEY).then((v) => { if (v) { const o = JSON.parse(v); setPrefs({ ...DEFAULTS, ...o, ...(o.v === 2 ? {} : { mode: 'page', v: 2 }) }); } }); }, []);
  const update = (p: Partial<Prefs>) => setPrefs((old) => { const n = { ...old, ...p }; AsyncStorage.setItem(PREF_KEY, JSON.stringify(n)); return n; });

  const load = useCallback(async () => {
    setErr(null); setCh(null); restored.current = false; setPage(0);
    try {
      const r = await loadChapter(id); setCh(r.chapter); setOffline(r.offline);
      try { setChapters(r.offline ? await offlineChapterList(r.chapter.book_id) : await api.listChapters(r.chapter.book_id)); }
      catch { setChapters(await offlineChapterList(r.chapter.book_id)); }
      if (!r.offline) {
        const [inter, choices] = await Promise.all([v2.bookIsInteractive(r.chapter.book_id).catch(() => false), v2.chapterChoices(id).catch(() => [])]);
        setStory({ interactive: inter, choices, hasAudio: false });
      } else setStory({ interactive: false, choices: [], hasAudio: false });
      if (!r.offline) {
        try {
          const bk = await api.getBook(r.chapter.book_id); setBookAuthor(bk.author_id);
          if ((bk.mature || bk.content_warning || bk.content_tags?.length || (bk.age_rating && bk.age_rating !== 'all')) && bk.author_id !== userId) {
            const seen = await AsyncStorage.getItem(`yaprak.warn.ok.${bk.id}`);
            if (!seen) setWarn({ bookId: bk.id, title: bk.title, mature: bk.mature, text: [bk.content_tags?.length ? bk.content_tags.map((t) => api.CONTENT_TAGS[t] ?? t).join(', ') : '', bk.content_warning ?? ''].filter(Boolean).join(' — ') || null });
          }
        } catch { /* uyarı bilgisi alınamazsa okuma engellenmez; erişim kuralı sunucuda uygulanır */ }
      }
      if (!r.offline) void refreshInline(); else setInl([]);
      if (!r.offline) { const m = await api.chapterMarks(id); setMarks({ hl: groupHl(m.highlights), bm: new Set(m.bookmarks.map((b) => b.para_index)), bmRows: m.bookmarks }); }
    } catch (e) { setErr(friendly(e)); }
  }, [id, refreshInline]);
  useEffect(() => { load(); }, [load]);

  const blocks = useMemo(() => parseBlocks(ch?.content ?? ''), [ch?.content]);
  const th = THEMES[prefs.theme];
  // Yorumların metindeki yeri her açılışta alıntı+bağlamla yeniden çözülür; bulunamayanlar "yetim" listelenir (silinmez)
  const inlMap = useMemo(() => {
    const byPara: Record<number, string[]> = {}; const rng: Record<number, { start: number; end: number }[]> = {}; const orphan = new Set<string>();
    for (const c of inl) { const r = resolveAnchor(blocks, c.anchor); if (r) { (byPara[r.index] ??= []).push(c.id); (rng[r.index] ??= []).push({ start: r.start, end: r.end }); } else orphan.add(c.id); }
    return { byPara, rng, orphan };
  }, [inl, blocks]);
  // Bölüm düzenlenip vurgu/yer imi kaydıysa (alıntı başka yerde bulunuyorsa) kayıtlar yeni konuma taşınır
  useEffect(() => {
    if (offline || !ch || !blocks.length) return;
    const hl = Object.values(marks.hl).flat();
    const m = planMoves(blocks, hl, marks.bmRows);
    const jobs: Promise<unknown>[] = [];
    for (const x of m.hl) if (!healed.current.has('h' + x.id)) { healed.current.add('h' + x.id); jobs.push(api.moveHighlight(x.id, x.para, x.start, x.end)); }
    for (const x of m.bm) if (!healed.current.has('b' + x.id)) { healed.current.add('b' + x.id); jobs.push(api.moveBookmark(x.id, x.para)); }
    if (jobs.length) Promise.allSettled(jobs).then(() => api.chapterMarks(id)).then((mm) => setMarks({ hl: groupHl(mm.highlights), bm: new Set(mm.bookmarks.map((b) => b.para_index)), bmRows: mm.bookmarks })).catch(() => {});
  }, [blocks, marks, offline, ch, id]);
  const bgFade = useColorFade(th.bg);
  const pageW = width - prefs.margin * 2;
  const pageH = height - insets.top - insets.bottom - 150;
  const pages = useMemo(() => {
    if (prefs.mode !== 'page') return [];
    const lineH = prefs.size * prefs.line;
    return paginate(blocks, Math.max(4, Math.floor(pageH / lineH) - 1), Math.max(10, Math.floor(pageW / (prefs.size * 0.52))));
  }, [blocks, prefs.mode, prefs.size, prefs.line, pageH, pageW]);

  // kaldığı yeri geri yükle (kaydırma: piksel, sayfa: yüzde)
  useEffect(() => {
    if (!ch || restored.current || offline) return;
    api.getProgress(ch.book_id).then((p) => {
      restored.current = true;
      // Yeni bölüm açıldı: ilerleme 20 sn beklemeden kaydedilsin (uygulama hemen kapansa bile "kaldığı yer" doğru olur)
      if (!p || p.chapter_id !== id) setTimeout(() => api.recordRead(id, pos.current.percent, pos.current.offset).catch(() => {}), 1500);
      if (p && p.chapter_id === id) {
        if (prefs.mode === 'scroll' && p.scroll_offset > 0) setTimeout(() => scroll.current?.scrollTo({ y: p.scroll_offset, animated: false }), 200);
        if (prefs.mode === 'page' && pages.length > 1) { const i = Math.min(pages.length - 1, Math.round(p.percent * (pages.length - 1))); setPage(i); setTimeout(() => pager.current?.scrollToIndex({ index: i, animated: false }), 200); }
      }
    }).catch(() => {});
  }, [ch, id, offline, prefs.mode, pages.length]);

  const save = useCallback(() => { if (!offline) api.recordRead(id, pos.current.percent, pos.current.offset).catch(() => {}); }, [id, offline]);
  const logTime = useCallback(() => { const now = Date.now(); const s = Math.min(120, (now - lastLog.current) / 1000); lastLog.current = now; if (s >= 5 && AppState.currentState === 'active' && !offline) api.logReading(s).catch(() => {}); }, [offline]);
  useEffect(() => {
    const t = setInterval(() => { save(); logTime(); }, 20000);
    const sub = AppState.addEventListener('change', (st) => { if (st !== 'active') { save(); logTime(); } else lastLog.current = Date.now(); });
    return () => { clearInterval(t); sub.remove(); save(); logTime(); Speech.stop(); };
  }, [save, logTime]);
  useEffect(() => { const t = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(t); }, []);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const p = Math.min(1, contentOffset.y / Math.max(1, contentSize.height - layoutMeasurement.height));
    pos.current = { offset: contentOffset.y, percent: p }; setPct(p);
  };
  const onPage = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width); setPage(i);
    const p = pages.length > 1 ? i / (pages.length - 1) : 1; pos.current = { offset: i, percent: p }; setPct(p);
  };

  const goPage = (i: number) => {
    if (i < 0) return go(chapters[idx - 1]?.id);
    if (i >= pages.length) return go(chapters[idx + 1]?.id);
    pager.current?.scrollToIndex({ index: i, animated: !reduce }); setPage(i);
    const p = pages.length > 1 ? i / (pages.length - 1) : 1; pos.current = { offset: i, percent: p }; setPct(p);
  };
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  const refreshMarks = async () => { const m = await api.chapterMarks(id); setMarks({ hl: groupHl(m.highlights), bm: new Set(m.bookmarks.map((b) => b.para_index)), bmRows: m.bookmarks }); };

  // Serinin sonraki kitabı: yalnızca son bölümde ve çevrimiçi iken sorgulanır
  const lastChapter = !!ch && chapters.length > 0 && chapters[chapters.length - 1]?.id === id;
  const nextBook = useAsync(async () => { if (!lastChapter || offline || !ch) return null; const b = await api.getBook(ch.book_id); return a3.nextInSeries(b); }, [lastChapter, ch?.book_id, offline]);
  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!ch) return <Loading />;
  if (warn) return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 28, justifyContent: 'center', gap: 14 }}>
      <Text accessibilityRole="header" style={{ fontSize: 22, color: colors.ink, fontWeight: '800' }}>{warn.mature ? '18+ içerik uyarısı' : 'İçerik uyarısı'}</Text>
      <Text style={{ color: colors.ink, fontSize: 16 }}>“{warn.title}”</Text>
      {warn.mature && <Text style={{ color: colors.sub, lineHeight: 21 }}>Bu kitap yetişkinlere yönelik içerik barındırıyor.</Text>}
      {!!warn.text && <Text style={{ color: colors.ink, lineHeight: 21 }}>Yazarın notu: {warn.text}</Text>}
      <Button title="Anladım, okumaya devam et" onPress={() => { AsyncStorage.setItem(`yaprak.warn.ok.${warn.bookId}`, '1').catch(() => {}); setWarn(null); }} />
      <Button kind="ghost" title="Geri dön" onPress={() => router.back()} />
    </View>);
  const idx = chapters.findIndex((x) => x.id === id);
  const go = (to?: string) => { if (to) { save(); logTime(); router.replace(`/read/${to}`); } };
  const toggleSpeak = () => {
    if (speaking) { Speech.stop(); setSpeaking(false); return; }
    setSpeaking(true);
    Speech.speak(blocks.map((b) => plain(b.text)).join('\n'), { language: 'tr-TR', onDone: () => setSpeaking(false), onStopped: () => setSpeaking(false), onError: () => { setSpeaking(false); Alert.alert('Seslendirme', 'Cihazınızda Türkçe seslendirme başlatılamadı.'); } });
  };
  const font = prefs.serif ? SERIF : undefined;
  const btn = (label: string, on: () => void, active = false, icon?: IconName) => (
    <Pressable key={label} onPress={on} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: th.fg + '55', backgroundColor: active ? th.fg + '22' : 'transparent' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{!!icon && <Icon name={icon} size={16} color={th.fg} />}<Text style={{ color: th.fg }}>{label}</Text></View></Pressable>
  );
  const renderBlock = (b: Block, key: string) => {
    const hls = marks.hl[b.index] ?? []; const bm = marks.bm.has(b.index);
    const base = { color: th.fg, fontSize: prefs.size, lineHeight: prefs.size * prefs.line, fontFamily: font };
    if (b.type === 'hr') return <Text key={key} style={{ ...base, textAlign: 'center', marginVertical: prefs.para }}>• • •</Text>;
    if (b.type === 'img') return <Image key={key} source={{ uri: b.text }} style={{ width: '100%', aspectRatio: 1.5, borderRadius: 8, marginVertical: prefs.para }} contentFit="contain" />;
    const style0 = b.type === 'h' ? { ...base, fontSize: prefs.size + 4, fontWeight: '700' as const }
      : b.type === 'q' ? { ...base, fontStyle: 'italic' as const, paddingLeft: 12, borderLeftWidth: 3, borderLeftColor: th.fg + '55' } : base;
    const style = b.align ? { ...style0, textAlign: b.align } : style0;
    // vurgu aralıkları: özgün paragraf koordinatlarından (sayfa modunda parça ofsetine göre) bu parçaya çevrilir
    const orig = blocks.find((x) => x.index === b.index) ?? b;
    const origLen = plain(orig.text).length; const shift = b.rawStart ? plain(orig.text.slice(0, b.rawStart)).length : 0; const pieceLen = plain(b.text).length;
    const ranges = hls.map((h) => ({ start: (h.start_char ?? 0) - shift, end: (h.end_char ?? origLen) - shift })).map((r) => ({ start: Math.max(0, r.start), end: Math.min(pieceLen, r.end) })).filter((r) => r.end > r.start);
    const cr = (inlMap.rng[orig.index] ?? []).map((r) => ({ start: Math.max(0, r.start - shift), end: Math.min(pieceLen, r.end - shift) })).filter((r) => r.end > r.start);
    const spans = applyRanges(applyRanges(parseInline(b.text), ranges), cr, 'c');
    return (
      <Pressable key={key} onPress={() => { animateLayout(); setChrome((c) => !c); if (chrome) setPanel(false); }} onLongPress={() => !offline && setSheet(orig)} delayLongPress={350} style={{ marginBottom: prefs.para }}>
        <Text selectable style={style}>
          {spans.map((sp, i) => <Text key={i} style={{ fontWeight: sp.b ? '700' : undefined, fontStyle: sp.i ? 'italic' : undefined, fontFamily: prefs.serif ? (sp.b ? SERIF_BOLD : sp.i ? SERIF_ITALIC : SERIF) : undefined, backgroundColor: sp.h ? HL_COLOR : undefined, textDecorationLine: sp.c ? 'underline' : undefined, textDecorationStyle: sp.c ? 'dotted' : undefined, textDecorationColor: sp.c ? colors.brand : undefined }}>{sp.t}</Text>)}
        </Text>
        {!b.rawStart && !!inlMap.byPara[orig.index]?.length && <Pressable onPress={() => setInlSheet({ mode: 'thread', ids: inlMap.byPara[orig.index] })} accessibilityRole="button" accessibilityLabel={`${inlMap.byPara[orig.index].length} yorum`} hitSlop={8} style={{ position: 'absolute', right: -6, bottom: -8, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10, backgroundColor: colors.brand }}><Icon name="message" size={12} color={colors.onBrand} /><Text style={{ color: colors.onBrand, fontSize: 11, fontWeight: '700' }}>{inlMap.byPara[orig.index].length}</Text></Pressable>}
        {bm && <View pointerEvents="none" accessibilityLabel="Yer imi" style={{ position: 'absolute', right: -4, top: -6 }}><Icon name="bookmark" size={18} color={colors.blush} fill /></View>}
        {hls.filter((h) => h.note && (!b.rawStart)).map((h) => <Text key={h.id} style={{ color: th.fg + 'AA', fontSize: 13, marginTop: 4 }}>{h.start_char !== null ? `“${h.quote.slice(0, 40)}” — ` : ''}{h.note}</Text>)}
      </Pressable>
    );
  };
  const pick = (c: v2.Choice) => guard(async () => { await v2.pickChoice(userId!, c); go(c.to_chapter_id); });
  const nav = story.interactive ? (
    <View style={{ marginTop: 24, gap: 10 }}>
      {story.choices.length > 0 ? <>
        <Text style={{ color: th.fg, fontFamily: SERIF_BOLD, fontSize: prefs.size }}>Ne yapmalı?</Text>
        {story.choices.map((c) => <Pressable key={c.id} onPress={() => pick(c)} accessibilityRole="button" style={{ padding: 14, borderRadius: 12, borderWidth: 1.5, borderColor: colors.brand, backgroundColor: th.fg + '0D' }}><Text style={{ color: th.fg, fontSize: prefs.size - 1 }}>{c.label}</Text></Pressable>)}
      </> : <Text style={{ color: th.fg, textAlign: 'center', fontFamily: SERIF_BOLD }}>{(ch as Chapter & { is_ending?: boolean }).is_ending ? '— Hikâyenin sonu —' : '— Bu yolun devamı henüz yazılmadı —'}</Text>}
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>{btn('Başa dön', () => go(chapters[0]?.id))}{btn('Yorumlar', () => setCommentsOpen(true))}</View>
    </View>
  ) : (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 24 }}>
      {btn('Önceki', () => go(chapters[idx - 1]?.id))}{btn('Yorumlar', () => setCommentsOpen(true))}{btn('Sonraki', () => go(chapters[idx + 1]?.id))}
    </View>
  );
  const navPage = story.interactive ? nav : (
    <View style={{ alignItems: 'center', gap: 10, marginTop: 24 }}>
      {btn('Yorumlar', () => setCommentsOpen(true))}
      <Text style={{ color: th.fg + '88', fontSize: 12 }}>{chapters[idx + 1] ? 'Sonraki bölüm için sola kaydır →' : 'Son bölümdesin'}</Text>
    </View>
  );
  const sheetHl = sheet ? marks.hl[sheet.index] ?? [] : [];
  const sheetOpts = sheet ? [
    { l: 'Kelime seç: vurgula, not al, alıntı kartı yap', f: () => setPicker(sheet) },
    { l: sheetHl.some((h) => h.start_char === null) ? 'Tüm paragraf vurgusunu kaldır' : 'Tüm paragrafı vurgula', f: () => guard(async () => {
      if (sheetHl.some((h) => h.start_char === null)) await api.removeHighlight(sheetHl.find((h) => h.start_char === null)!.id); else await api.saveHighlight(userId!, ch.book_id, id, sheet.index, plain(sheet.text), null); await refreshMarks(); }) },
    ...(sheetHl.length ? [{ l: `Bu paragrafın tüm vurgularını kaldır (${sheetHl.length})`, f: () => guard(async () => { await api.removeParagraphHighlights(userId!, id, sheet.index); await refreshMarks(); }) }] : []),
    { l: 'Paragrafa not ekle', f: () => { setNoteText(sheetHl.find((h) => h.start_char === null)?.note ?? ''); setNoteFor({ b: sheet }); } },
    { l: marks.bm.has(sheet.index) ? 'Yer imini kaldır' : 'Yer imi ekle', f: () => guard(async () => { await api.toggleBookmark(userId!, ch.book_id, id, sheet.index, !marks.bm.has(sheet.index), plain(sheet.text).slice(0, 120)); await refreshMarks(); }) },
  ] : [];

  return (
    <Animated.View style={{ flex: 1, backgroundColor: bgFade, paddingTop: insets.top }}>
      {chrome && <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, height: 44 }}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kapat" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="back" size={20} color={th.fg} /><Text style={{ color: th.fg, fontSize: 16 }}>Kapat</Text></Pressable>
        <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 8 }}>
          <Text numberOfLines={1} style={{ color: th.fg, fontSize: 13, fontFamily: SERIF_BOLD }}>{ch.title}</Text>
          <Text style={{ color: th.fg + '99', fontSize: 11 }}>{offline ? 'çevrimdışı · ' : ''}{chapters.length > 1 && idx >= 0 ? `Bölüm ${idx + 1}/${chapters.length} · ` : ''}%{Math.round(pct * 100)} · {Math.floor(secs / 60)} dk</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          {chapters.length > 1 && <Pressable onPress={() => setToc(true)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Bölüm listesi"><Icon name="list" size={20} color={th.fg} /></Pressable>}
          <Pressable onPress={() => setPanel(!panel)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Okuma ayarları"><Text style={{ color: th.fg, fontSize: 17, fontFamily: SERIF_BOLD }}>Aa</Text></Pressable>
        </View>
      </View>}
      {chrome && panel && (
        <View style={{ padding: 12, gap: 10, borderBottomWidth: 1, borderColor: th.fg + '22' }}>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {btn('A−', () => update({ size: Math.max(13, prefs.size - 1) }))}{btn('A+', () => update({ size: Math.min(30, prefs.size + 1) }))}
            {btn(prefs.serif ? 'Serif' : 'Sans', () => update({ serif: !prefs.serif }))}
            {btn('Satır', () => update({ line: prefs.line >= 2 ? 1.3 : +(prefs.line + 0.15).toFixed(2) }))}
            {btn('Paragraf', () => update({ para: prefs.para >= 30 ? 6 : prefs.para + 6 }))}
            {btn('Kenar', () => update({ margin: prefs.margin >= 40 ? 12 : prefs.margin + 8 }))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {(Object.keys(THEMES) as (keyof typeof THEMES)[]).map((k) => (
              <Pressable key={k} onPress={() => update({ theme: k })} accessibilityRole="button" accessibilityLabel={{ light: 'Açık tema', sepia: 'Sepya tema', dark: 'Koyu tema' }[k]} accessibilityState={{ selected: prefs.theme === k }}
                style={{ width: 52, height: 40, borderRadius: 10, backgroundColor: THEMES[k].bg, borderWidth: prefs.theme === k ? 2.5 : 1, borderColor: prefs.theme === k ? colors.brand : th.fg + '44', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: THEMES[k].fg, fontFamily: SERIF_BOLD, fontSize: 17 }}>Aa</Text></Pressable>))}
            {btn('Kaydır', () => update({ mode: 'scroll' }), prefs.mode === 'scroll', 'sort')}{btn('Sayfa çevir', () => update({ mode: 'page' }), prefs.mode === 'page', 'book')}
            {btn(speaking ? 'Durdur' : 'Cihaz sesi', toggleSpeak, speaking, 'volume')}
          </View>
        </View>
      )}
      <View accessibilityRole="progressbar" accessibilityLabel="Okuma ilerlemesi" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}><SmoothBar pct={pct} color={colors.brand} track={th.fg + '14'} /></View>
      {prefs.mode === 'scroll' ? (
        <ScrollView ref={scroll} onScroll={onScroll} scrollEventThrottle={100} contentContainerStyle={{ padding: prefs.margin, paddingBottom: 60 }}>
          <FadeIn duration={450}>
          <Text accessibilityRole="header" style={{ color: th.fg, fontSize: prefs.size + 6, fontFamily: SERIF_BOLD, marginBottom: 16 }}>{ch.title}</Text>
          {blocks.length ? blocks.map((b) => renderBlock(b, String(b.index))) : <Text style={{ color: th.fg }}>Bu bölümün içeriği boş.</Text>}
          </FadeIn>
          {nav}
          {lastChapter && pct >= 0.97 && <DoneMark label="Bu kitabı bitirdin" />}
          {lastChapter && !!nextBook.data && <Pressable onPress={() => router.replace(`/book/${nextBook.data!.id}`)} accessibilityRole="button" style={{ marginTop: 16, padding: 14, borderRadius: 12, backgroundColor: colors.brand }}><Text style={{ color: '#fff', fontWeight: '700', textAlign: 'center' }}>Serinin sonraki kitabı: {nextBook.data.title}</Text></Pressable>}
          <Text style={{ color: th.fg + '88', fontSize: 12, textAlign: 'center', marginTop: 12 }}>Vurgu, not ve yer imi için paragrafa uzun bas. {dateTR(ch.published_at)}</Text>
        </ScrollView>
      ) : (
        <>
          <View style={{ flex: 1 }}>
          <AFlatList ref={pager} data={pages} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onPage} keyExtractor={(_, i) => String(i)}
            alwaysBounceHorizontal bounces onScrollEndDrag={(e) => { const x = e.nativeEvent.contentOffset.x; if (story.interactive) return; if (x > (pages.length - 1) * width + 45) go(chapters[idx + 1]?.id); else if (x < -45) go(chapters[idx - 1]?.id); }}
            scrollEventThrottle={16} onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true })}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            renderItem={({ item, index }: { item: Block[]; index: number }) => {
              const r = [(index - 1) * width, index * width, (index + 1) * width];
              const anim = reduce ? {} : { opacity: scrollX.interpolate({ inputRange: r, outputRange: [0.25, 1, 0.25], extrapolate: 'clamp' }),
                transform: [{ perspective: 1100 }, { translateX: scrollX.interpolate({ inputRange: r, outputRange: [width * 0.18, 0, -width * 0.18], extrapolate: 'clamp' }) },
                  { rotateY: scrollX.interpolate({ inputRange: r, outputRange: ['-38deg', '0deg', '38deg'], extrapolate: 'clamp' }) },
                  { scale: scrollX.interpolate({ inputRange: r, outputRange: [0.92, 1, 0.92], extrapolate: 'clamp' }) }] };
              return (
              <Animated.View style={[{ width, paddingHorizontal: prefs.margin, paddingTop: 8 }, anim]}>
                {index === 0 && <Text style={{ color: th.fg, fontSize: prefs.size + 6, fontWeight: '700', marginBottom: 12, fontFamily: font }}>{ch.title}</Text>}
                {(item as Block[]).map((b: Block, i: number) => renderBlock(b, `${index}-${i}`))}
                {index === pages.length - 1 && navPage}
              </Animated.View>); }} />
          <Pressable onPress={() => goPage(page - 1)} accessibilityRole="button" accessibilityLabel="Önceki sayfa" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: width * 0.12 }} />
          <Pressable onPress={() => goPage(page + 1)} accessibilityRole="button" accessibilityLabel="Sonraki sayfa" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: width * 0.12 }} />
          </View>
          <Text style={{ color: th.fg + '88', textAlign: 'center', fontSize: 12, paddingBottom: insets.bottom + 6 }}>{page + 1} / {pages.length}{chapters.length > 1 && idx >= 0 ? `  ·  Bölüm ${idx + 1}/${chapters.length}` : ''}</Text>
        </>
      )}

      <Modal visible={toc} transparent animationType="slide" onRequestClose={() => setToc(false)}>
        <Pressable style={{ flex: 1, backgroundColor: '#0006', justifyContent: 'flex-end' }} onPress={() => setToc(false)}>
          <View style={{ backgroundColor: th.bg, maxHeight: '70%', borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingBottom: insets.bottom + 8 }}>
            <Text style={{ color: th.fg, fontFamily: SERIF_BOLD, fontSize: 18, padding: 16, paddingBottom: 8 }}>Bölümler</Text>
            <FlatList data={chapters} keyExtractor={(c) => c.id} initialScrollIndex={idx > 2 ? idx - 2 : 0} getItemLayout={(_, i) => ({ length: 52, offset: 52 * i, index: i })}
              renderItem={({ item: c, index: i }) => (
                <Pressable onPress={() => { setToc(false); if (c.id !== id) go(c.id); }} accessibilityRole="button" style={{ height: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.id === id ? th.fg + '14' : 'transparent' }}>
                  <Text style={{ color: th.fg + '88', width: 28 }}>{i + 1}</Text>
                  <Text numberOfLines={1} style={{ flex: 1, color: th.fg, fontFamily: c.id === id ? SERIF_BOLD : SERIF }}>{c.title}</Text>
                  {c.id === id && <Icon name="check" size={18} color={colors.brand} />}
                </Pressable>)} />
          </View>
        </Pressable>
      </Modal>
      <Modal visible={!!sheet} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
        <Pressable style={{ flex: 1, backgroundColor: '#0006', justifyContent: 'flex-end' }} onPress={() => setSheet(null)}>
          <View style={{ backgroundColor: th.bg, padding: 16, paddingBottom: insets.bottom + 16, borderTopLeftRadius: 16, borderTopRightRadius: 16, gap: 4 }}>
            {sheetOpts.map((o) => <Pressable key={o.l} onPress={() => { setSheet(null); o.f(); }} style={{ paddingVertical: 14 }}><Text style={{ color: th.fg, fontSize: 16 }}>{o.l}</Text></Pressable>)}
          </View>
        </Pressable>
      </Modal>
      <Modal visible={!!noteFor} transparent animationType="slide" onRequestClose={() => setNoteFor(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: '#0006', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: th.bg, padding: 16, paddingBottom: insets.bottom + 16, borderTopLeftRadius: 16, borderTopRightRadius: 16 }}>
            <Text style={{ color: th.fg, fontWeight: '700', marginBottom: 8 }}>Not</Text>
            <TextInput value={noteText} onChangeText={setNoteText} multiline maxLength={1000} autoFocus placeholder="Notunu yaz…" placeholderTextColor={th.fg + '88'}
              style={{ color: th.fg, borderWidth: 1, borderColor: th.fg + '33', borderRadius: 10, padding: 10, minHeight: 90, textAlignVertical: 'top' }} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              {btn('Vazgeç', () => setNoteFor(null))}
              {btn('Kaydet', () => { const nf = noteFor!; setNoteFor(null); guard(async () => { const full = plain(nf.b.text); await api.saveHighlight(userId!, ch.book_id, id, nf.b.index, nf.range ? full.slice(nf.range.start, nf.range.end) : full, noteText.trim() || null, nf.range); await refreshMarks(); }); })}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <WordPicker block={picker} th={th} onClose={() => setPicker(null)}
        onHighlight={(range) => { const b = picker!; setPicker(null); guard(async () => { await api.saveHighlight(userId!, ch.book_id, id, b.index, plain(b.text).slice(range.start, range.end), null, range); await refreshMarks(); }); }}
        onComment={(range) => { const b = picker!; const an = makeAnchor(b, range); setPicker(null); if (an) setInlSheet({ mode: 'new', anchor: an }); }}
        onNote={(range) => { const b = picker!; setPicker(null); setNoteText(''); setNoteFor({ b, range }); }}
        onQuote={(range) => { const b = picker!; setPicker(null); const t = plain(b.text).slice(range.start, range.end).trim(); save(); router.push({ pathname: '/quote/new', params: { bookId: ch.book_id, chapterId: id, text: t } }); }} />
      <InlineSheet state={inlSheet} items={inl} bookId={ch.book_id} chapterId={id} bookAuthorId={bookAuthor} th={th} orphan={inlMap.orphan} onClose={() => setInlSheet(null)} onChanged={refreshInline} />
      <CommentsModal inlineItems={inl} orphan={inlMap.orphan} onOpenInline={(cid) => { setCommentsOpen(false); setTimeout(() => setInlSheet({ mode: 'thread', ids: [cid] }), 350); }} open={commentsOpen} onClose={() => setCommentsOpen(false)} bookId={ch.book_id} chapterId={id} th={th} disabled={offline} />
    </Animated.View>
  );
}

function CommentsModal({ inlineItems, orphan, onOpenInline, open, onClose, bookId, chapterId, th, disabled }: { open: boolean; onClose: () => void; bookId: string; chapterId: string; th: { bg: string; fg: string }; disabled: boolean; inlineItems: InlineComment[]; orphan: Set<string>; onOpenInline: (id: string) => void }) {
  const { userId } = useAuth(); const insets = useSafeAreaInsets();
  const list = useAsync(() => (open && !disabled ? api.listComments(bookId, chapterId) : Promise.resolve([])), [open, chapterId]);
  const [text, setText] = useState(''); const [spoil, setSpoil] = useState(false); const [shown, setShown] = useState<Record<string, boolean>>({});
  const [sending, lockSend] = useBusy();
  const send = () => lockSend(async () => { try { await api.addComment(bookId, userId!, text, chapterId, undefined, spoil); setText(''); setSpoil(false); await list.reload(); } catch (e) { Alert.alert('Yorum gönderilemedi', friendly(e)); } });
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: th.bg, paddingTop: insets.top + 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 12 }}>
          <Text style={{ color: th.fg, fontWeight: '800', fontSize: 18 }}>Bölüm yorumları</Text>
          <Pressable onPress={onClose}><Text style={{ color: th.fg }}>Kapat</Text></Pressable>
        </View>
        {disabled ? <Text style={{ color: th.fg, padding: 16 }}>Yorumlar çevrimdışıyken kullanılamaz.</Text> : list.loading && !list.data ? <ActivityIndicator style={{ margin: 20 }} /> : (
          <ScrollView contentContainerStyle={{ padding: 12 }}>
            {inlineItems.length > 0 && <View style={{ marginBottom: 10, paddingBottom: 6, borderBottomWidth: 1, borderColor: th.fg + '22' }}>
              <Text style={{ color: th.fg, fontWeight: '700', marginBottom: 4 }}>Metne bağlı yorumlar ({inlineItems.length})</Text>
              {inlineItems.map((c) => <Pressable key={c.id} onPress={() => onOpenInline(c.id)} accessibilityRole="button" style={{ paddingVertical: 6 }}><Text style={{ color: th.fg, fontStyle: 'italic' }} numberOfLines={1}>“{c.anchor.q}”{orphan.has(c.id) ? ' (metin değişti)' : ''}</Text><Text style={{ color: th.fg + 'AA', fontSize: 12 }}>@{c.username} · ♡ {c.like_count} · {c.reply_count} yanıt</Text></Pressable>)}
            </View>}
            {!list.data?.length && <Text style={{ color: th.fg + 'AA' }}>Henüz yorum yok. İlk yorumu sen yaz.</Text>}
            {list.data?.map((c) => (
              <View key={c.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: th.fg + '22' }}>
                <Text style={{ color: th.fg + 'AA', fontSize: 12 }}>@{c.profiles?.username} · {dateTR(c.created_at)}</Text>
                {c.is_spoiler && c.user_id !== userId && !shown[c.id] ? <Pressable onPress={() => setShown((x) => ({ ...x, [c.id]: true }))} accessibilityRole="button"><Text style={{ color: th.fg + 'AA', marginTop: 2, fontStyle: 'italic' }}>Spoiler içerebilir. Göstermek için dokun.</Text></Pressable> : <Text style={{ color: th.fg, marginTop: 2 }}>{c.is_spoiler ? 'Spoiler: ' : ''}{c.body}</Text>}
                {c.user_id === userId && <Pressable onPress={async () => { await api.deleteComment(c.id).catch(() => {}); list.reload(); }}><Text style={{ color: colors.danger, fontSize: 12, marginTop: 4 }}>Sil</Text></Pressable>}
              </View>))}
          </ScrollView>)}
        {!disabled && <Pressable onPress={() => setSpoil(!spoil)} accessibilityRole="checkbox" accessibilityState={{ checked: spoil }} style={{ paddingHorizontal: 12 }}><CheckRow on={spoil} color={th.fg} label="Spoiler içeriyor (sonraki bölümleri ele veriyor)" onPress={() => setSpoil(!spoil)} /></Pressable>}
        {!disabled && <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom: insets.bottom + 12 }}>
          <TextInput value={text} onChangeText={setText} placeholder="Yorum yaz…" placeholderTextColor={th.fg + '88'} maxLength={2000} multiline style={{ flex: 1, color: th.fg, borderWidth: 1, borderColor: th.fg + '33', borderRadius: 10, padding: 10, maxHeight: 100 }} />
          <Pressable onPress={send} disabled={!text.trim() || sending} style={{ justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.brand, opacity: text.trim() && !sending ? 1 : 0.5 }}><Text style={{ color: '#fff' }}>Gönder</Text></Pressable>
        </View>}
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Kelime seçici: önce başlangıç, sonra bitiş kelimesine dokunulur; seçili aralık vurgulanır veya nota bağlanır. */
function WordPicker({ block, th, onClose, onHighlight, onNote, onQuote, onComment }: { onComment: (r: { start: number; end: number }) => void; block: Block | null; th: { bg: string; fg: string }; onClose: () => void; onHighlight: (r: { start: number; end: number }) => void; onNote: (r: { start: number; end: number }) => void; onQuote: (r: { start: number; end: number }) => void }) {
  const insets = useSafeAreaInsets();
  const [sel, setSel] = useState<{ a: number; z: number } | null>(null);
  useEffect(() => { setSel(null); }, [block]);
  const toks = useMemo(() => tokenize(block ? plain(block.text) : ''), [block]);
  const tap = (i: number) => setSel((s) => (!s || s.a !== s.z ? { a: i, z: i } : { a: Math.min(s.a, i), z: Math.max(s.a, i) }));
  const range = sel ? { start: toks[sel.a].start, end: toks[sel.z].end } : null;
  return (
    <Modal visible={!!block} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#0006', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: th.bg, padding: 16, paddingBottom: insets.bottom + 16, borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: '80%' }}>
          <Text style={{ color: th.fg, fontWeight: '700', marginBottom: 4 }}>Kelimeleri seç (vurgu, not, alıntı, yorum)</Text>
          <Text style={{ color: th.fg + '99', fontSize: 12, marginBottom: 10 }}>Önce ilk kelimeye, sonra son kelimeye dokun. Tek kelime için aynı kelimeye iki kez dokun. Alıntı kartı için en fazla 300 karakter seçebilirsin.</Text>
          <ScrollView style={{ marginBottom: 12 }}>
            <Text style={{ color: th.fg, fontSize: 18, lineHeight: 30 }}>
              {toks.map((t, i) => <Text key={i} onPress={t.word ? () => tap(i) : undefined} style={{ backgroundColor: sel && i >= sel.a && i <= sel.z ? HL_COLOR : undefined }}>{t.t}</Text>)}
            </Text>
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Pressable onPress={onClose} style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: th.fg + '55' }}><Text style={{ color: th.fg }}>Vazgeç</Text></Pressable>
            <Pressable disabled={!range} onPress={() => range && onHighlight(range)} style={{ opacity: range ? 1 : 0.4, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8, backgroundColor: '#E8C25C' }}><Text style={{ color: colors.ink, fontWeight: '700' }}>Vurgula</Text></Pressable>
            <Pressable disabled={!range} onPress={() => range && onComment(range)} accessibilityRole="button" style={{ opacity: range ? 1 : 0.4, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: colors.brand }}><Text style={{ color: th.fg }}>Yorum yap</Text></Pressable>
            <Pressable disabled={!range} onPress={() => range && onNote(range)} style={{ opacity: range ? 1 : 0.4, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: th.fg + '55' }}><Text style={{ color: th.fg }}>Notla vurgula</Text></Pressable>
            <Pressable disabled={!range} onPress={() => range && onQuote(range)} style={{ opacity: range ? 1 : 0.4, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8, backgroundColor: colors.brand }}><Text style={{ color: colors.onBrand, fontWeight: '700' }}>Alıntı kartı</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
