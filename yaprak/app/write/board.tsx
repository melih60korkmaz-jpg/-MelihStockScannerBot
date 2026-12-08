import { animateLayout } from '../../src/lib/motion';
import { Icon } from '../../src/components/Icon';
import React, { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Empty, ErrorState, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

/** Bölüm panosu: bölümleri kart olarak gör, oklarla sırala, açıklamayı (plan) doğrudan düzenle. */
export default function Board() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { userId } = useAuth(); const router = useRouter();
  const book = useAsync(() => api.getBook(id), [id]);
  const list = useAsync(() => api.listChapters(id, false), [id]);
  const [edit, setEdit] = useState<Record<string, string>>({});
  useFocusEffect(useCallback(() => { list.reload(); }, [])); // eslint-disable-line
  if (book.loading && !book.data) return <Loading />;
  if (!book.data || book.data.author_id !== userId) return <ErrorState message="Bölüm panosunu yalnızca kitabın sahibi kullanır." />;
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (list.loading && !list.data) return <Loading />;
  const items = list.data ?? [];
  async function move(cid: string, dir: -1 | 1) { try { await api.moveChapter(cid, dir); animateLayout(); await list.reload(); } catch (e) { Alert.alert('Taşınamadı', friendly(e)); } }
  async function saveSummary(cid: string) {
    const v = edit[cid]; if (v === undefined) return;
    try { await api.saveChapter(cid, { summary: v }); setEdit((x) => { const n = { ...x }; delete n[cid]; return n; }); await list.reload(); } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); }
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: colors.sub, lineHeight: 19 }}>Her kart bir bölümdür. Sırayı yukarı/aşağı oklarıyla değiştir, bölümün planını (açıklamasını) buradan yaz. Bölüm açıklamaları kitap sayfasındaki bölüm listesinde okurlara da görünür; gizli notların için Hikâye planı’nı kullan.</Text>
        {!items.length && <Empty text="Henüz bölüm yok." />}
        {items.map((c, i) => (
          <View key={c.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 6, borderLeftWidth: 4, borderLeftColor: c.status === 'published' ? colors.brand : colors.accent }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/write/chapter', params: { id: c.id } })} accessibilityRole="button"><Text style={{ color: colors.ink, fontWeight: '700' }}>{c.position}. {c.title}</Text>
                <Text style={{ color: colors.sub, fontSize: 12 }}>{c.status === 'published' ? 'Yayımlandı' : c.status === 'scheduled' ? 'Zamanlandı' : 'Taslak'} · {c.word_count} kelime</Text></Pressable>
              <Pressable disabled={i === 0} onPress={() => move(c.id, -1)} hitSlop={8} style={{ padding: 10, opacity: i === 0 ? 0.3 : 1 }} accessibilityLabel="Yukarı taşı"><Icon name="up" size={20} color={colors.ink} /></Pressable>
              <Pressable disabled={i === items.length - 1} onPress={() => move(c.id, 1)} hitSlop={8} style={{ padding: 10, opacity: i === items.length - 1 ? 0.3 : 1 }} accessibilityLabel="Aşağı taşı"><Icon name="down" size={20} color={colors.ink} /></Pressable>
            </View>
            <TextInput value={edit[c.id] ?? c.summary ?? ''} onChangeText={(t) => setEdit((x) => ({ ...x, [c.id]: t }))} onBlur={() => saveSummary(c.id)} placeholder="Bu bölümde ne olacak?" placeholderTextColor={colors.sub} multiline maxLength={500}
              accessibilityLabel={`${c.title} bölüm planı`} style={{ backgroundColor: colors.bg, borderRadius: 8, borderWidth: 1, borderColor: colors.line, padding: 8, color: colors.ink, minHeight: 44, textAlignVertical: 'top' }} />
            {edit[c.id] !== undefined && <Button kind="ghost" title="Kaydet" onPress={() => saveSummary(c.id)} />}
          </View>))}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
