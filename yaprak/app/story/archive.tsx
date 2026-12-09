import React, { useState } from 'react';
import { Alert, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, ErrorState } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { ListSkeleton } from '../../src/components/Motion';
import { toast } from '../../src/components/kit';
import * as st from '../../src/lib/stories';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';

/** Hikâye arşivi (son 30 gün): seçip "Öne çıkan" oluştur. Süresi dolan hikâye yalnızca öne çıkanda yaşar. */
export default function StoryArchive() {
  const router = useRouter(); const q = useAsync(() => st.myStoryArchive(), []);
  const [sel, setSel] = useState<string[]>([]); const [title, setTitle] = useState(''); const [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy || !sel.length || !title.trim()) return; setBusy(true);
    try { await st.createHighlight(title.trim(), sel); toast('Öne çıkan oluşturuldu'); router.back(); } catch (e) { Alert.alert('Oluşturulamadı', friendly(e)); } finally { setBusy(false); }
  };
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data) return <ListSkeleton rows={4} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList data={q.data} keyExtractor={(s) => s.id} contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }}
        ListHeaderComponent={<Text style={{ color: colors.sub, marginBottom: 6 }}>Öne çıkana eklemek istediğin hikâyeleri seç. Seçilenler süreleri dolsa da profilinde kalır.</Text>}
        ListEmptyComponent={<EmptyArt kind="books" title="Arşivde hikâye yok" text="Son 30 günde paylaştığın hikâyeler burada görünür." />}
        renderItem={({ item }) => { const on = sel.includes(item.id); const live = new Date(item.expires_at) > new Date(); return (
          <Pressable onPress={() => setSel((s) => on ? s.filter((x) => x !== item.id) : [...s, item.id])} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 10, borderRadius: 12, borderWidth: 1.5, borderColor: on ? colors.brand : colors.line }}>
            <View style={{ width: 44, height: 64, borderRadius: 8, backgroundColor: st.STORY_BG[item.bg ?? 'night'][0] }} />
            <View style={{ flex: 1 }}><Text numberOfLines={2} style={{ color: colors.ink }}>{item.kind === 'image' ? (item.body || '📷 Fotoğraf') : item.body || item.kind}</Text>
              <Text style={{ color: colors.sub, fontSize: 12 }}>{new Date(item.created_at).toLocaleDateString('tr-TR')} · {item.views} görüntülenme{live ? ' · yayında' : ''}</Text></View>
          </Pressable>); }} />
      {!!sel.length && <View style={{ padding: 12, gap: 8, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.bg }}>
        <TextInput value={title} onChangeText={setTitle} maxLength={30} placeholder="Öne çıkan başlığı" placeholderTextColor={colors.sub} accessibilityLabel="Öne çıkan başlığı" style={{ minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, color: colors.ink }} />
        <Button title={busy ? 'Kaydediliyor…' : `Öne çıkan oluştur (${sel.length})`} onPress={save} disabled={busy || !title.trim()} />
      </View>}
    </View>
  );
}
