import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Avatar } from './ui';
import { Icon } from './Icon';
import { authorHighlights, storyTray, STORY_BG, type HighlightRow, type TrayRow } from '../lib/stories';
import { colors } from '../lib/theme';

/** Hikâye tepsisi: ben + takip ettiklerim/arkadaşlarım; görülmemişler halkalı. Hata olursa sessizce gizlenir (akışı bozmaz). */
export function StoryTray() {
  const router = useRouter();
  const [rows, setRows] = useState<TrayRow[] | null>(null);
  useFocusEffect(useCallback(() => { let live = true; storyTray().then((r) => live && setRows(r)).catch(() => live && setRows([])); return () => { live = false; }; }, []));
  const mine = rows?.find((r) => r.is_me); const others = (rows ?? []).filter((r) => !r.is_me);
  const open = (id: string, from: TrayRow[]) => router.push({ pathname: '/story/view', params: { author: id, queue: from.map((r) => r.author_id).join(',') } });
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 6, gap: 14 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={mine ? 'Hikâyen' : 'Hikâye ekle'} onPress={() => mine ? open(mine.author_id, [mine, ...others]) : router.push('/story/new')} style={{ alignItems: 'center', width: 64 }}>
        <View><Avatar url={mine?.avatar_url} name={mine?.username ?? 'Ben'} size={56} />
          <Pressable onPress={() => router.push('/story/new')} accessibilityLabel="Yeni hikâye ekle" hitSlop={8} style={{ position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg }}><Icon name="plus" size={13} color={colors.onBrand} /></Pressable></View>
        <Text numberOfLines={1} style={{ fontSize: 11, color: colors.sub, marginTop: 4 }}>Hikâyen</Text>
      </Pressable>
      {others.map((r) => (
        <Pressable key={r.author_id} onPress={() => open(r.author_id, others.slice(others.indexOf(r)))} accessibilityRole="button" accessibilityLabel={`${r.display_name ?? r.username} hikâyeleri${r.unseen ? ', yeni' : ''}`} style={{ alignItems: 'center', width: 64 }}>
          <View style={{ padding: 2, borderRadius: 32, borderWidth: 2.5, borderColor: r.unseen ? colors.brand : colors.line }}><Avatar url={r.avatar_url} name={r.username} size={52} /></View>
          <Text numberOfLines={1} style={{ fontSize: 11, color: r.unseen ? colors.ink : colors.sub, marginTop: 4, fontWeight: r.unseen ? '700' : '400' }}>{r.display_name ?? r.username}</Text>
        </Pressable>))}
    </ScrollView>
  );
}

/** Profilde "Öne çıkanlar" şeridi. */
export function HighlightsRow({ author, mine }: { author: string; mine?: boolean }) {
  const router = useRouter();
  const [rows, setRows] = useState<HighlightRow[]>([]);
  useFocusEffect(useCallback(() => { let live = true; authorHighlights(author).then((r) => live && setRows(r)).catch(() => {}); return () => { live = false; }; }, [author]));
  if (!rows.length && !mine) return null;
  return (
    <View style={{ marginTop: 10 }}>
      <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink, marginHorizontal: 16, marginBottom: 6 }}>Öne çıkanlar</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}>
        {rows.map((h) => (
          <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.title}, ${h.total} hikâye`} onPress={() => router.push({ pathname: '/story/view', params: { hl: h.id, title: h.title } })} style={{ alignItems: 'center', width: 64 }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: STORY_BG[h.cover_bg ?? 'plum'][0], alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.line }}><Icon name={h.cover_kind === 'image' ? 'image' : 'sparkle'} size={22} color="#fff" /></View>
            <Text numberOfLines={1} style={{ fontSize: 11, color: colors.ink, marginTop: 4 }}>{h.title}</Text>
          </Pressable>))}
        {mine && <Pressable onPress={() => router.push('/story/archive')} accessibilityRole="button" accessibilityLabel="Hikâye arşivi, öne çıkan oluştur" style={{ alignItems: 'center', width: 64 }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.sub, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={22} color={colors.sub} /></View>
          <Text style={{ fontSize: 11, color: colors.sub, marginTop: 4 }}>Arşiv</Text></Pressable>}
      </ScrollView>
    </View>
  );
}
