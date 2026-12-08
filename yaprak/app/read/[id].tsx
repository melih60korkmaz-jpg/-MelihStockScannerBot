import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, FlatList, KeyboardAvoidingView, Modal, NativeScrollEvent, NativeSyntheticEvent, Platform, Pressable, ScrollView, Share, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as api from '../../src/lib/api';
import { loadChapter, offlineChapterList } from '../../src/lib/offline';
import { friendly, useAsync } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { ErrorState, Loading } from '../../src/components/ui';
import { Block, paginate, parseBlocks, parseInline, plain } from '../../src/lib/markup';
import { dateTR } from '../../src/lib/format';
import type { Chapter } from '../../src/lib/types';

const THEMES = { light: { bg: '#FFFFFF', fg: '#202923' }, sepia: { bg: '#F4ECD8', fg: '#4A3B27' }, dark: { bg: '#15181A', fg: '#D8D8D2' } } as const;
type Prefs = { size: number; line: number; para: number; margin: number; theme: keyof typeof THEMES; serif: boolean; mode: 'scroll' | 'page' };
const DEFAULTS: Prefs = { size: 18, line: 1.6, para: 14, margin: 20, theme: 'sepia', serif: true, mode: 'scroll' };
const PREF_KEY = 'yaprak.reader.prefs';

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
  const [panel, setPanel] = useState(false); const [speaking, setSpeaking] = useState(false);
  const [pct, setPct] = useState(0); const [secs, setSecs] = useState(0);
  const [marks, setMarks] = useState<{ hl: Record<number, api.Highlight>; bm: Set<number> }>({ hl: {}, bm: new Set() });
  const [sheet, setSheet] = useState<Block | null>(null); const [noteFor, setNoteFor] = useState<Block | null>(null); const [noteText, setNoteText] = useState('');
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [page, setPage] = useState(0);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pager = useRef<FlatList>(null);
  const pos = useRef({ offset: 0, percent: 0 });
  const restored = useRef(false); const lastLog = useRef(Date.now());

  useEffect(() => { AsyncStorage.getItem(PREF_KEY).then((v) => { if (v) setPrefs({ ...DEFAULTS, ...JSON.parse(v) }); }); }, []);
  const update = (p: Partial<Prefs>) => setPrefs((old) => { const n = { ...old, ...p }; AsyncStorage.setItem(PREF_KEY, JSON.stringify(n)); return n; });

  const load = useCallback(async () => {
    setErr(null); setCh(null); restored.current = false; setPage(0);
    try {
      const r = await loadChapter(id); setCh(r.chapter); setOffline(r.offline);
      try { setChapters(r.offline ? await offlineChapterList(r.chapter.book_id) : await api.listChapters(r.chapter.book_id)); }
      catch { setChapters(await offlineChapterList(r.chapter.book_id)); }
      if (!r.offline) { const m = await api.chapterMarks(id); setMarks({ hl: Object.fromEntries(m.highlights.map((h) => [h.para_index, h])), bm: new Set(m.bookmarks.map((b) => b.para_index)) }); }
    } catch (e) { setErr(friendly(e)); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const blocks = useMemo(() => parseBlocks(ch?.content ?? ''), [ch?.content]);
  const th = THEMES[prefs.theme];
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

  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  const refreshMarks = async () => { const m = await api.chapterMarks(id); setMarks({ hl: Object.fromEntries(m.highlights.map((h) => [h.para_index, h])), bm: new Set(m.bookmarks.map((b) => b.para_index)) }); };

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!ch) return <Loading />;
  const idx = chapters.findIndex((x) => x.id === id);
  const go = (to?: string) => { if (to) { save(); logTime(); router.replace(`/read/${to}`); } };
  const toggleSpeak = () => {
    if (speaking) { Speech.stop(); setSpeaking(false); return; }
    setSpeaking(true);
    Speech.speak(blocks.map((b) => plain(b.text)).join('\n'), { language: 'tr-TR', onDone: () => setSpeaking(false), onStopped: () => setSpeaking(false), onError: () => { setSpeaking(false); Alert.alert('Seslendirme', 'Cihazınızda Türkçe seslendirme başlatılamadı.'); } });
  };
  const font = prefs.serif ? 'Georgia' : undefined;
  const btn = (label: string, on: () => void, active = false) => (
    <Pressable key={label} onPress={on} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: th.fg + '55', backgroundColor: active ? th.fg + '22' : 'transparent' }}>
      <Text style={{ color: th.fg }}>{label}</Text></Pressable>
  );
  const renderBlock = (b: Block, key: string) => {
    const hl = marks.hl[b.index]; const bm = marks.bm.has(b.index);
    const base = { color: th.fg, fontSize: prefs.size, lineHeight: prefs.size * prefs.line, fontFamily: font };
    if (b.type === 'hr') return <Text key={key} style={{ ...base, textAlign: 'center', marginVertical: prefs.para }}>• • •</Text>;
    if (b.type === 'img') return <Image key={key} source={{ uri: b.text }} style={{ width: '100%', aspectRatio: 1.5, borderRadius: 8, marginVertical: prefs.para }} contentFit="contain" />;
    const style = b.type === 'h' ? { ...base, fontSize: prefs.size + 4, fontWeight: '700' as const }
      : b.type === 'q' ? { ...base, fontStyle: 'italic' as const, paddingLeft: 12, borderLeftWidth: 3, borderLeftColor: th.fg + '55' } : base;
    return (
      <Pressable key={key} onLongPress={() => !offline && setSheet(b)} delayLongPress={350}
        style={{ marginBottom: prefs.para, backgroundColor: hl ? '#E8C25C55' : 'transparent', borderRadius: 4, paddingHorizontal: hl ? 4 : 0 }}>
        <Text selectable style={style}>
          {bm ? '🔖 ' : ''}{parseInline(b.text).map((sp, i) => <Text key={i} style={{ fontWeight: sp.b ? '700' : undefined, fontStyle: sp.i ? 'italic' : undefined }}>{sp.t}</Text>)}
        </Text>
        {hl?.note ? <Text style={{ color: th.fg + 'AA', fontSize: 13, marginTop: 4 }}>📝 {hl.note}</Text> : null}
      </Pressable>
    );
  };
  const nav = (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 24 }}>
      {btn('‹ Önceki', () => go(chapters[idx - 1]?.id))}{btn('💬 Yorumlar', () => setCommentsOpen(true))}{btn('Sonraki ›', () => go(chapters[idx + 1]?.id))}
    </View>
  );
  const sheetOpts = sheet ? [
    { l: marks.hl[sheet.index] ? 'Vurguyu kaldır' : 'Vurgula', f: () => guard(async () => { if (marks.hl[sheet.index]) await api.removeHighlight(marks.hl[sheet.index].id); else await api.saveHighlight(userId!, ch.book_id, id, sheet.index, plain(sheet.text), null); await refreshMarks(); }) },
    { l: 'Not ekle', f: () => { setNoteText(marks.hl[sheet.index]?.note ?? ''); setNoteFor(sheet); } },
    { l: marks.bm.has(sheet.index) ? 'Yer imini kaldır' : 'Yer imi ekle', f: () => guard(async () => { await api.toggleBookmark(userId!, ch.book_id, id, sheet.index, !marks.bm.has(sheet.index)); await refreshMarks(); }) },
    { l: 'Alıntıyı paylaş', f: () => Share.share({ message: `“${plain(sheet.text).slice(0, 400)}”\n— ${ch.title}, Yaprak\nyaprak://book/${ch.book_id}` }) },
  ] : [];

  return (
    <View style={{ flex: 1, backgroundColor: th.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, height: 44 }}>
        <Pressable onPress={() => router.back()} hitSlop={12}><Text style={{ color: th.fg, fontSize: 16 }}>‹ Kapat</Text></Pressable>
        <Text style={{ color: th.fg + 'AA', fontSize: 12 }}>{offline ? '📴 çevrimdışı · ' : ''}%{Math.round(pct * 100)} · {Math.floor(secs / 60)} dk</Text>
        <Pressable onPress={() => setPanel(!panel)} hitSlop={12}><Text style={{ color: th.fg, fontSize: 16 }}>Aa</Text></Pressable>
      </View>
      {panel && (
        <View style={{ padding: 12, gap: 10, borderBottomWidth: 1, borderColor: th.fg + '22' }}>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {btn('A−', () => update({ size: Math.max(13, prefs.size - 1) }))}{btn('A+', () => update({ size: Math.min(30, prefs.size + 1) }))}
            {btn(prefs.serif ? 'Serif' : 'Sans', () => update({ serif: !prefs.serif }))}
            {btn('Satır', () => update({ line: prefs.line >= 2 ? 1.3 : +(prefs.line + 0.15).toFixed(2) }))}
            {btn('Paragraf', () => update({ para: prefs.para >= 30 ? 6 : prefs.para + 6 }))}
            {btn('Kenar', () => update({ margin: prefs.margin >= 40 ? 12 : prefs.margin + 8 }))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {(Object.keys(THEMES) as (keyof typeof THEMES)[]).map((k) => btn({ light: 'Açık', sepia: 'Sepya', dark: 'Koyu' }[k], () => update({ theme: k }), prefs.theme === k))}
            {btn(prefs.mode === 'scroll' ? '↕ Kaydır' : '▭ Sayfa', () => update({ mode: prefs.mode === 'scroll' ? 'page' : 'scroll' }))}
            {btn(speaking ? '■ Durdur' : '🔊 Dinle', toggleSpeak)}
          </View>
        </View>
      )}
      {prefs.mode === 'scroll' ? (
        <ScrollView ref={scroll} onScroll={onScroll} scrollEventThrottle={100} contentContainerStyle={{ padding: prefs.margin, paddingBottom: 60 }}>
          <Text style={{ color: th.fg, fontSize: prefs.size + 6, fontWeight: '700', marginBottom: 16, fontFamily: font }}>{ch.title}</Text>
          {blocks.length ? blocks.map((b) => renderBlock(b, String(b.index))) : <Text style={{ color: th.fg }}>Bu bölümün içeriği boş.</Text>}
          {nav}
          <Text style={{ color: th.fg + '88', fontSize: 12, textAlign: 'center', marginTop: 12 }}>Vurgu, not ve yer imi için paragrafa uzun bas. {dateTR(ch.published_at)}</Text>
        </ScrollView>
      ) : (
        <>
          <FlatList ref={pager} data={pages} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onPage} keyExtractor={(_, i) => String(i)}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            renderItem={({ item, index }: { item: Block[]; index: number }) => (
              <View style={{ width, paddingHorizontal: prefs.margin, paddingTop: 8 }}>
                {index === 0 && <Text style={{ color: th.fg, fontSize: prefs.size + 6, fontWeight: '700', marginBottom: 12, fontFamily: font }}>{ch.title}</Text>}
                {(item as Block[]).map((b: Block, i: number) => renderBlock(b, `${index}-${i}`))}
                {index === pages.length - 1 && nav}
              </View>)} />
          <Text style={{ color: th.fg + '88', textAlign: 'center', fontSize: 12, paddingBottom: insets.bottom + 6 }}>{page + 1} / {pages.length}</Text>
        </>
      )}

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
              {btn('Kaydet', () => { const b = noteFor!; setNoteFor(null); guard(async () => { await api.saveHighlight(userId!, ch.book_id, id, b.index, plain(b.text), noteText.trim() || null); await refreshMarks(); }); })}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <CommentsModal open={commentsOpen} onClose={() => setCommentsOpen(false)} bookId={ch.book_id} chapterId={id} th={th} disabled={offline} />
    </View>
  );
}

function CommentsModal({ open, onClose, bookId, chapterId, th, disabled }: { open: boolean; onClose: () => void; bookId: string; chapterId: string; th: { bg: string; fg: string }; disabled: boolean }) {
  const { userId } = useAuth(); const insets = useSafeAreaInsets();
  const list = useAsync(() => (open && !disabled ? api.listComments(bookId, chapterId) : Promise.resolve([])), [open, chapterId]);
  const [text, setText] = useState('');
  const send = async () => { try { await api.addComment(bookId, userId!, text, chapterId); setText(''); await list.reload(); } catch (e) { Alert.alert('Yorum gönderilemedi', friendly(e)); } };
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: th.bg, paddingTop: insets.top + 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 12 }}>
          <Text style={{ color: th.fg, fontWeight: '800', fontSize: 18 }}>Bölüm yorumları</Text>
          <Pressable onPress={onClose}><Text style={{ color: th.fg }}>Kapat</Text></Pressable>
        </View>
        {disabled ? <Text style={{ color: th.fg, padding: 16 }}>Yorumlar çevrimdışıyken kullanılamaz.</Text> : list.loading && !list.data ? <ActivityIndicator style={{ margin: 20 }} /> : (
          <ScrollView contentContainerStyle={{ padding: 12 }}>
            {!list.data?.length && <Text style={{ color: th.fg + 'AA' }}>Henüz yorum yok. İlk yorumu sen yaz.</Text>}
            {list.data?.map((c) => (
              <View key={c.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: th.fg + '22' }}>
                <Text style={{ color: th.fg + 'AA', fontSize: 12 }}>@{c.profiles?.username} · {dateTR(c.created_at)}</Text>
                <Text style={{ color: th.fg, marginTop: 2 }}>{c.body}</Text>
                {c.user_id === userId && <Pressable onPress={async () => { await api.deleteComment(c.id).catch(() => {}); list.reload(); }}><Text style={{ color: '#C0553F', fontSize: 12, marginTop: 4 }}>Sil</Text></Pressable>}
              </View>))}
          </ScrollView>)}
        {!disabled && <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom: insets.bottom + 12 }}>
          <TextInput value={text} onChangeText={setText} placeholder="Yorum yaz…" placeholderTextColor={th.fg + '88'} maxLength={2000} multiline style={{ flex: 1, color: th.fg, borderWidth: 1, borderColor: th.fg + '33', borderRadius: 10, padding: 10, maxHeight: 100 }} />
          <Pressable onPress={send} disabled={!text.trim()} style={{ justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: '#2F7055', opacity: text.trim() ? 1 : 0.5 }}><Text style={{ color: '#fff' }}>Gönder</Text></Pressable>
        </View>}
      </KeyboardAvoidingView>
    </Modal>
  );
}
