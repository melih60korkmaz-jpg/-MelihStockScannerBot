import { animateLayout } from '../../src/lib/motion';
import { Icon } from '../../src/components/Icon';
import React, { useCallback, useRef, useState } from 'react';
import { Alert, Animated, KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { dragSteps } from '../../src/lib/drag';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Empty, ErrorState, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

/** Sürükleme tutacağı: dikey kaydırmayı yakalar; bırakınca onEnd(dy) çağrılır. */
function Grip({ onStart, onEnd, dy }: { onStart: () => void; onEnd: (dy: number) => void; dy: Animated.Value }) {
  const cb = useRef({ onStart, onEnd }); cb.current = { onStart, onEnd };
  const pr = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => cb.current.onStart(),
    onPanResponderMove: (_, g) => dy.setValue(g.dy),
    onPanResponderRelease: (_, g) => cb.current.onEnd(g.dy),
    onPanResponderTerminate: () => cb.current.onEnd(0),
  })).current;
  return <View {...pr.panHandlers} accessibilityLabel="Sürükleyerek taşı" accessibilityHint="Basılı tutup yukarı veya aşağı sürükle" style={{ paddingVertical: 10, paddingRight: 8, paddingLeft: 2 }}><Icon name="grip" size={20} color={colors.sub} /></View>;
}

/** Bölüm panosu: bölümleri kart olarak gör, oklarla sırala, açıklamayı (plan) doğrudan düzenle. */
export default function Board() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { userId } = useAuth(); const router = useRouter();
  const book = useAsync(() => api.getBook(id), [id]);
  const list = useAsync(() => api.listChapters(id, false), [id]);
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const dy = useRef(new Animated.Value(0)).current;
  const hs = useRef<Record<string, number>>({});
  useFocusEffect(useCallback(() => { list.reload(); }, [])); // eslint-disable-line
  if (book.loading && !book.data) return <Loading />;
  if (!book.data || book.data.author_id !== userId) return <ErrorState message="Bölüm panosunu yalnızca kitabın sahibi kullanır." />;
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (list.loading && !list.data) return <Loading />;
  const items = list.data ?? [];
  async function move(cid: string, dir: -1 | 1) { try { await api.moveChapter(cid, dir); animateLayout(); await list.reload(); } catch (e) { Alert.alert('Taşınamadı', friendly(e)); } }
  async function drop(cid: string, i: number, d: number) {
    const steps = dragSteps(d, items.map((x) => (hs.current[x.id] ?? 120) + 10), i);
    setDragId(null); dy.setValue(0);
    if (!steps) return;
    try { for (let k = 0; k < Math.abs(steps); k++) await api.moveChapter(cid, steps > 0 ? 1 : -1); animateLayout(); } catch (e) { Alert.alert('Taşınamadı', friendly(e)); }
    await list.reload();
  }
  async function saveSummary(cid: string) {
    const v = edit[cid]; if (v === undefined) return;
    try { await api.saveChapter(cid, { summary: v }); setEdit((x) => { const n = { ...x }; delete n[cid]; return n; }); await list.reload(); } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); }
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView scrollEnabled={!dragId} contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: colors.sub, lineHeight: 19 }}>Her kart bir bölümdür. Sırayı sol taraftaki tutaçtan sürükleyerek (veya oklarla) değiştir, bölümün planını (açıklamasını) buradan yaz. Bölüm açıklamaları kitap sayfasındaki bölüm listesinde okurlara da görünür; gizli notların için Hikâye planı’nı kullan.</Text>
        {!items.length && <Empty text="Henüz bölüm yok." />}
        {items.map((c, i) => (
          <Animated.View key={c.id} onLayout={(e) => { hs.current[c.id] = e.nativeEvent.layout.height; }} style={[{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 6, borderLeftWidth: 4, borderLeftColor: c.status === 'published' ? colors.sage : colors.blush }, dragId === c.id && { zIndex: 10, elevation: 8, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, transform: [{ translateY: dy }, { scale: 1.02 }] }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Grip dy={dy} onStart={() => { dy.setValue(0); setDragId(c.id); }} onEnd={(d) => drop(c.id, i, d)} />
              <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/write/chapter', params: { id: c.id } })} accessibilityRole="button"><Text style={{ color: colors.ink, fontWeight: '700' }}>{c.position}. {c.title}</Text>
                <Text style={{ color: colors.sub, fontSize: 12 }}>{c.status === 'published' ? 'Yayımlandı' : c.status === 'scheduled' ? 'Zamanlandı' : 'Taslak'} · {c.word_count} kelime</Text></Pressable>
              <Pressable disabled={i === 0} onPress={() => move(c.id, -1)} hitSlop={8} style={{ padding: 10, opacity: i === 0 ? 0.3 : 1 }} accessibilityLabel="Yukarı taşı"><Icon name="up" size={20} color={colors.ink} /></Pressable>
              <Pressable disabled={i === items.length - 1} onPress={() => move(c.id, 1)} hitSlop={8} style={{ padding: 10, opacity: i === items.length - 1 ? 0.3 : 1 }} accessibilityLabel="Aşağı taşı"><Icon name="down" size={20} color={colors.ink} /></Pressable>
            </View>
            <TextInput value={edit[c.id] ?? c.summary ?? ''} onChangeText={(t) => setEdit((x) => ({ ...x, [c.id]: t }))} onBlur={() => saveSummary(c.id)} placeholder="Bu bölümde ne olacak?" placeholderTextColor={colors.sub} multiline maxLength={500}
              accessibilityLabel={`${c.title} bölüm planı`} style={{ backgroundColor: colors.bg, borderRadius: 8, borderWidth: 1, borderColor: colors.line, padding: 8, color: colors.ink, minHeight: 44, textAlignVertical: 'top' }} />
            {edit[c.id] !== undefined && <Button kind="ghost" title="Kaydet" onPress={() => saveSummary(c.id)} />}
          </Animated.View>))}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
