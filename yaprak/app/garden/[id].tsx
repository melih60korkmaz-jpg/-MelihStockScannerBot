import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Switch, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Avatar, ErrorState, H, Loading } from '../../src/components/ui';
import { useAsync } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useReduceMotion } from '../../src/lib/motion';
import * as v2 from '../../src/lib/api2';
import { colors } from '../../src/lib/theme';

// Mevsim gerçek tarihten gelir.
function season(d = new Date()): 'spring' | 'summer' | 'autumn' | 'winter' {
  const m = d.getMonth(); return m >= 2 && m <= 4 ? 'spring' : m >= 5 && m <= 7 ? 'summer' : m >= 8 && m <= 10 ? 'autumn' : 'winter';
}
/** Okuma süresi (saat, ondalıklı) → '12 dk' / '1,5 sa' */
const fmtReading = (h: number) => { const m = Math.round((h || 0) * 60); return m < 60 ? `${m} dk` : `${(m / 60).toFixed(1).replace('.', ',')} sa`; };
const SEASON_LEAF: Record<string, string[]> = { spring: ['#7DBB8A', '#9AD0A5', '#F2B8C6'], summer: ['#6F8A64', '#8C9B83', '#A8B89F'], autumn: ['#D08A3C', '#B8632B', '#E3B04B'], winter: ['#9DB8A8', '#B9CCC0', '#DCE7E0'] };
const SEASON_NAME = { spring: 'İlkbahar', summer: 'Yaz', autumn: 'Sonbahar', winter: 'Kış' } as const;
const SEASON_SKY = { spring: '#EDF1E8', summer: '#E5EAE1', autumn: '#F4E8E1', winter: '#EEE6E0' } as const;
// Kategori slug'ına göre bahçe teması: gövde/vurgu rengi.
function themeTint(theme: string): string {
  const t = theme.toLowerCase();
  if (/fant|büyü|buyu/.test(t)) return '#6A5ACD'; if (/ask|aşk|roman/.test(t)) return '#D86A8A'; if (/korku|gerilim|polis/.test(t)) return '#6B6F76';
  if (/bilim|uzay/.test(t)) return '#3E7FA6'; if (/tarih/.test(t)) return '#A27B4B'; return '#8C9B83';
}

function TreeSvg({ stage, leaf, tint, size = 84 }: { stage: 1 | 2 | 3 | 4; leaf: string; tint: string; size?: number }) {
  return (
    <Svg width={size} height={size * 1.2} viewBox="0 0 84 100">
      <Ellipse cx="42" cy="94" rx="26" ry="5" fill="#000" opacity={0.08} />
      {stage === 1 && <G><Path d="M42 92 C42 80 42 74 42 66" stroke="#4E8B66" strokeWidth="3" fill="none" strokeLinecap="round" /><Path d="M42 70 C32 68 28 60 30 56 C38 56 42 62 42 70Z" fill={leaf} /><Path d="M42 66 C52 64 56 56 54 52 C46 52 42 58 42 66Z" fill={leaf} /></G>}
      {stage === 2 && <G><Rect x="39.5" y="52" width="5" height="40" rx="2.5" fill="#8B6B4A" /><Circle cx="42" cy="46" r="20" fill={leaf} /><Circle cx="32" cy="54" r="11" fill={leaf} opacity={0.9} /><Circle cx="53" cy="53" r="11" fill={leaf} opacity={0.9} /></G>}
      {stage === 3 && <G><Rect x="38" y="48" width="8" height="44" rx="3" fill="#7A5C3E" /><Circle cx="42" cy="34" r="26" fill={leaf} /><Circle cx="26" cy="46" r="15" fill={leaf} opacity={0.92} /><Circle cx="58" cy="46" r="15" fill={leaf} opacity={0.92} /><Circle cx="42" cy="22" r="13" fill={leaf} opacity={0.85} /></G>}
      {stage === 4 && <G><Rect x="36" y="46" width="12" height="46" rx="4" fill="#6B4E33" /><Circle cx="42" cy="30" r="30" fill={leaf} /><Circle cx="22" cy="46" r="17" fill={leaf} opacity={0.94} /><Circle cx="62" cy="46" r="17" fill={leaf} opacity={0.94} /><Circle cx="42" cy="14" r="14" fill={leaf} opacity={0.88} />
        <Circle cx="30" cy="30" r="3.2" fill={tint} /><Circle cx="52" cy="24" r="3.2" fill={tint} /><Circle cx="44" cy="42" r="3.2" fill={tint} /><Circle cx="18" cy="48" r="3" fill={tint} /><Circle cx="64" cy="46" r="3" fill={tint} /></G>}
    </Svg>
  );
}

function Leaves({ colorsList, width }: { colorsList: string[]; width: number }) {
  const vals = useRef([0, 1, 2, 3, 4, 5].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const loops = vals.map((v, i) => { const l = Animated.loop(Animated.timing(v, { toValue: 1, duration: 7000 + i * 900, delay: i * 1200, easing: Easing.linear, useNativeDriver: true })); l.start(); return l; });
    return () => loops.forEach((l) => l.stop());
  }, [vals]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 260, overflow: 'hidden' }}>
      {vals.map((v, i) => (
        <Animated.View key={i} style={{ position: 'absolute', left: ((i + 0.5) / 6) * width, width: 10, height: 10, borderRadius: 5, backgroundColor: colorsList[i % colorsList.length], opacity: 0.8,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-10, 250] }) }, { translateX: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 18, -8] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '320deg'] }) }] }} />))}
    </View>
  );
}

function Grow({ children, grew, simple }: { children: React.ReactNode; grew: boolean; simple: boolean }) {
  const reduce = useReduceMotion();
  const s = useRef(new Animated.Value(grew && !reduce && !simple ? 0.6 : 1)).current;
  useEffect(() => { if (grew && !reduce && !simple) Animated.spring(s, { toValue: 1, friction: 4, tension: 70, useNativeDriver: true }).start(); }, [grew, reduce, simple, s]);
  return <Animated.View style={{ transform: [{ scale: s }] }}>{children}</Animated.View>;
}

const KEY_SIMPLE = 'garden:simple'; const KEY_STAGES = (u: string) => `garden:stages:${u}`;

export default function GardenScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth(); const router = useRouter();
  const { width } = useWindowDimensions(); const reduce = useReduceMotion();
  const g = useAsync(() => v2.getGarden(id), [id]);
  const ov = useAsync(async () => (id === userId ? v2.readerOverview() : null), [id, userId]);
  const [simple, setSimple] = useState(false);
  const [prev, setPrev] = useState<Record<string, number> | null>(null);
  const sway = useRef(new Animated.Value(0)).current;
  const season_ = season();

  useEffect(() => { AsyncStorage.getItem(KEY_SIMPLE).then((v) => setSimple(v === '1')).catch(() => {}); }, []);
  useEffect(() => { if (id && id !== userId) v2.visitGarden(id).catch(() => {}); }, [id, userId]);
  useEffect(() => {
    if (!g.data || g.data.hidden || !g.data.owner) return;
    const key = KEY_STAGES(id);
    AsyncStorage.getItem(key).then((raw) => {
      setPrev(raw ? JSON.parse(raw) : {});
      const now: Record<string, number> = {}; g.data!.trees.forEach((t) => { now[t.book_id] = t.stage; });
      AsyncStorage.setItem(key, JSON.stringify(now)).catch(() => {});
    }).catch(() => setPrev({}));
  }, [g.data, id]);
  useEffect(() => {
    if (reduce || simple) { sway.setValue(0); return; }
    const l = Animated.loop(Animated.sequence([Animated.timing(sway, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }), Animated.timing(sway, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true })]));
    l.start(); return () => l.stop();
  }, [reduce, simple, sway]);

  const leafColors = SEASON_LEAF[season_];
  const tint = useMemo(() => themeTint(g.data?.theme ?? ''), [g.data?.theme]);
  if (g.loading && !g.data) return <Loading />;
  if (g.error || !g.data) return <ErrorState message={g.error ?? 'Bahçe bulunamadı'} onRetry={g.reload} />;
  const d = g.data;
  if (d.hidden) return <ErrorState message={`@${d.username} bahçesini herkese açmamış.`} />;
  const rot = sway.interpolate({ inputRange: [0, 1], outputRange: ['-1.6deg', '1.6deg'] });
  const favs = d.trees.filter((t) => t.favorite);
  const cell = (width - 32) / 3;
  const Tree = ({ t }: { t: v2.Tree }) => (
    <Pressable key={t.book_id} onPress={() => router.push(`/book/${t.book_id}`)} accessibilityRole="button" accessibilityLabel={`${t.title}, aşama ${t.stage}, ${t.read} / ${t.total} bölüm`} style={{ width: cell, alignItems: 'center', paddingVertical: 8 }}>
      <Grow grew={!!prev && (prev[t.book_id] ?? 0) > 0 && t.stage > (prev[t.book_id] ?? 0)} simple={simple}>
        <Animated.View style={{ transform: [{ rotate: rot }] }}><TreeSvg stage={t.stage} leaf={leafColors[t.book_id.charCodeAt(0) % leafColors.length]} tint={tint} /></Animated.View>
      </Grow>
      <Text numberOfLines={2} style={{ color: colors.ink, fontSize: 12, textAlign: 'center' }}>{t.favorite ? 'Favori · ' : ''}{t.title}</Text>
      <Text style={{ color: colors.sub, fontSize: 11 }}>{t.read}/{t.total} bölüm{t.completed ? ' · tamamlandı' : ''}</Text>
    </Pressable>);
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <Stack.Screen options={{ title: d.owner ? 'Bahçem' : `@${d.username} bahçesi` }} />
      <View style={{ backgroundColor: SEASON_SKY[season_], paddingBottom: 12 }}>
        {!simple && !reduce && <Leaves colorsList={leafColors} width={width} />}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
          <Avatar url={d.avatar_url} name={d.username} size={52} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#30251F', fontWeight: '700', fontSize: 18 }}>{d.owner ? 'Okuma bahçem' : `@${d.username}`}</Text>
            <Text style={{ color: '#6F5F53' }}>{SEASON_NAME[season_]} · {d.streak} gün seri · {d.completed} kitap bitti · {fmtReading(d.hours)} okundu</Text>
          </View>
        </View>
        {d.trees.length === 0 ? <Text style={{ color: '#6F5F53', padding: 16 }}>Bahçe henüz boş. Bir kitap okudukça burada ağaçlar büyür: ilk bölümden sonra fidan, ilerledikçe ağaç, bitirince meyveli ağaç.</Text> : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16 }}>{d.trees.map((t) => <Tree key={t.book_id} t={t} />)}</View>)}
      </View>
      {!!favs.length && <><H>Favori köşe</H><View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16 }}>{favs.map((t) => <Tree key={t.book_id} t={t} />)}</View></>}
      {!!d.author_trees.length && <>
        <H>Yazar bahçesi</H>
        <Text style={{ color: colors.sub, marginHorizontal: 16, marginBottom: 4 }}>Yazdığı kitaplar; okunma arttıkça büyür.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16 }}>
          {d.author_trees.map((t) => (
            <Pressable key={t.book_id} onPress={() => router.push(`/book/${t.book_id}`)} style={{ width: cell, alignItems: 'center', paddingVertical: 8 }}>
              <TreeSvg stage={t.stage} leaf={leafColors[0]} tint={tint} /><Text numberOfLines={2} style={{ color: colors.ink, fontSize: 12, textAlign: 'center' }}>{t.title}</Text><Text style={{ color: colors.sub, fontSize: 11 }}>{t.reads} okuma</Text>
            </Pressable>))}
        </View></>}
      {d.owner && <>
        <H>Ziyaretçiler</H>
        <Text style={{ color: colors.ink, marginHorizontal: 16 }}>{d.visits ?? 0} ziyaret</Text>
        {(d.recent_visitors ?? []).map((v, i) => <Text key={i} style={{ color: colors.sub, marginHorizontal: 16 }}>@{v.username} · {v.day}</Text>)}
        <H>Ayarlar</H>
        <View style={{ marginHorizontal: 16, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: colors.ink, flex: 1 }}>Bahçemi başkaları görebilsin</Text>
            <Switch value={!!ov.data?.garden_public} disabled={!ov.data} onValueChange={async (v) => { try { await v2.updateGoals(userId!, { garden_public: v }); await ov.reload(); } catch { /* ignore */ } }} /></View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: colors.ink, flex: 1 }}>Sade mod (animasyonsuz, düşük performanslı cihazlar için)</Text>
            <Switch value={simple} onValueChange={(v) => { setSimple(v); AsyncStorage.setItem(KEY_SIMPLE, v ? '1' : '0').catch(() => {}); }} /></View>
        </View></>}
    </ScrollView>
  );
}
