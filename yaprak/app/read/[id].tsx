import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as api from '../../src/lib/api';
import { useAsync } from '../../src/lib/useAsync';
import { ErrorState, Loading } from '../../src/components/ui';

const THEMES = { light: { bg: '#FFFFFF', fg: '#1F2A24' }, sepia: { bg: '#F4ECD8', fg: '#4A3B27' }, dark: { bg: '#15181A', fg: '#D8D8D2' } } as const;
type Prefs = { size: number; line: number; margin: number; theme: keyof typeof THEMES; serif: boolean };
const DEFAULTS: Prefs = { size: 18, line: 1.6, margin: 20, theme: 'sepia', serif: true };
const PREF_KEY = 'yaprak.reader.prefs';

export default function Reader() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const ch = useAsync(() => api.getChapter(id), [id]);
  const list = useAsync(async () => (ch.data ? api.listChapters(ch.data.book_id) : []), [ch.data?.book_id]);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [panel, setPanel] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pos = useRef({ offset: 0, percent: 0 });
  const startedAt = useRef(Date.now());
  const [secs, setSecs] = useState(0);
  const [pct, setPct] = useState(0);
  const restored = useRef(false);

  useEffect(() => { AsyncStorage.getItem(PREF_KEY).then((v) => { if (v) setPrefs({ ...DEFAULTS, ...JSON.parse(v) }); }); }, []);
  const update = (p: Partial<Prefs>) => setPrefs((old) => { const n = { ...old, ...p }; AsyncStorage.setItem(PREF_KEY, JSON.stringify(n)); return n; });

  // kaldığı yeri geri yükle
  useEffect(() => {
    if (!ch.data || restored.current) return;
    api.getProgress(ch.data.book_id).then((p) => {
      restored.current = true;
      if (p && p.chapter_id === id && p.scroll_offset > 0) setTimeout(() => scroll.current?.scrollTo({ y: p.scroll_offset, animated: false }), 150);
    }).catch(() => {});
  }, [ch.data, id]);

  const save = useCallback(() => { api.recordRead(id, pos.current.percent, pos.current.offset).catch(() => {}); }, [id]);
  // 10 sn'de bir, çıkarken ve arka plana geçerken kaydet
  useEffect(() => { const t = setInterval(save, 10000); return () => { clearInterval(t); save(); Speech.stop(); }; }, [save]);
  useEffect(() => { const t = setInterval(() => setSecs(Math.round((Date.now() - startedAt.current) / 1000)), 1000); return () => clearInterval(t); }, []);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const max = Math.max(1, contentSize.height - layoutMeasurement.height);
    const p = Math.min(1, contentOffset.y / max);
    pos.current = { offset: contentOffset.y, percent: p };
    setPct(p);
  };

  if (ch.loading && !ch.data) return <Loading />;
  if (ch.error || !ch.data) return <ErrorState message={ch.error ?? 'Bölüm açılamadı'} onRetry={ch.reload} />;
  const c = ch.data; const th = THEMES[prefs.theme];
  const chapters = list.data ?? [];
  const idx = chapters.findIndex((x) => x.id === id);
  const go = (to?: string) => { if (to) { save(); router.replace(`/read/${to}`); } };
  const toggleSpeak = () => {
    if (speaking) { Speech.stop(); setSpeaking(false); return; }
    setSpeaking(true);
    Speech.speak(c.content, { language: 'tr-TR', onDone: () => setSpeaking(false), onStopped: () => setSpeaking(false), onError: () => { setSpeaking(false); Alert.alert('Seslendirme', 'Cihazınızda Türkçe seslendirme başlatılamadı.'); } });
  };
  const btn = (label: string, on: () => void, active = false) => (
    <Pressable onPress={on} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: th.fg + '55', backgroundColor: active ? th.fg + '22' : 'transparent' }}>
      <Text style={{ color: th.fg }}>{label}</Text></Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: th.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, height: 44 }}>
        <Pressable onPress={() => router.back()} hitSlop={12}><Text style={{ color: th.fg, fontSize: 16 }}>‹ Kapat</Text></Pressable>
        <Text style={{ color: th.fg + 'AA', fontSize: 12 }}>%{Math.round(pct * 100)} · {Math.floor(secs / 60)} dk</Text>
        <Pressable onPress={() => setPanel(!panel)} hitSlop={12}><Text style={{ color: th.fg, fontSize: 16 }}>Aa</Text></Pressable>
      </View>
      {panel && (
        <View style={{ padding: 12, gap: 10, borderBottomWidth: 1, borderColor: th.fg + '22' }}>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {btn('A−', () => update({ size: Math.max(13, prefs.size - 1) }))}{btn('A+', () => update({ size: Math.min(30, prefs.size + 1) }))}
            {btn(prefs.serif ? 'Serif' : 'Sans', () => update({ serif: !prefs.serif }))}
            {btn('Aralık', () => update({ line: prefs.line >= 2 ? 1.3 : +(prefs.line + 0.15).toFixed(2) }))}
            {btn('Kenar', () => update({ margin: prefs.margin >= 40 ? 12 : prefs.margin + 8 }))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(Object.keys(THEMES) as (keyof typeof THEMES)[]).map((k) => <React.Fragment key={k}>{btn({ light: 'Açık', sepia: 'Sepya', dark: 'Koyu' }[k], () => update({ theme: k }), prefs.theme === k)}</React.Fragment>)}
            {btn(speaking ? '■ Durdur' : '🔊 Dinle', toggleSpeak)}
          </View>
        </View>
      )}
      <ScrollView ref={scroll} onScroll={onScroll} scrollEventThrottle={100} contentContainerStyle={{ padding: prefs.margin, paddingBottom: 60 }}>
        <Text style={{ color: th.fg, fontSize: prefs.size + 6, fontWeight: '700', marginBottom: 16, fontFamily: prefs.serif ? 'Georgia' : undefined }}>{c.title}</Text>
        <Text selectable style={{ color: th.fg, fontSize: prefs.size, lineHeight: prefs.size * prefs.line, fontFamily: prefs.serif ? 'Georgia' : undefined }}>{c.content || 'Bu bölümün içeriği boş.'}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 32, paddingBottom: insets.bottom }}>
          {btn('‹ Önceki', () => go(chapters[idx - 1]?.id))}{btn('Sonraki ›', () => go(chapters[idx + 1]?.id))}
        </View>
      </ScrollView>
    </View>
  );
}
