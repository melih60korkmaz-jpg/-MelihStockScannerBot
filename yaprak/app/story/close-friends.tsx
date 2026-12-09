import React, { useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { Avatar, Button, ErrorState } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { ListSkeleton } from '../../src/components/Motion';
import { PersonPicker } from '../../src/components/PersonPicker';
import * as st from '../../src/lib/stories';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';

/** Yakın arkadaş listesi ve hikâyelerini gizlediğin kişiler. */
export default function CloseFriends() {
  const cf = useAsync(st.myCloseFriends, []); const hid = useAsync(st.myStoryHidden, []);
  const [picker, setPicker] = useState<'cf' | 'hide' | null>(null);
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); cf.reload(); hid.reload(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (cf.error) return <ErrorState message={cf.error} onRetry={cf.reload} />;
  if (!cf.data || !hid.data) return <ListSkeleton rows={4} />;
  const row = (p: st.Person, label: string, onPress: () => void) => (
    <View key={p.user_id} style={{ flexDirection: 'row', gap: 12, padding: 14, alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line }}>
      <Avatar url={p.avatar_url} name={p.username} size={40} /><Text style={{ flex: 1, color: colors.ink, fontWeight: '600' }}>{p.display_name ?? p.username}</Text>
      <Pressable onPress={onPress} accessibilityRole="button"><Text style={{ color: colors.brand, fontWeight: '700' }}>{label}</Text></Pressable></View>);
  return (
    <FlatList data={[0]} keyExtractor={() => 'x'} renderItem={() => (
      <View>
        <Text style={{ fontWeight: '800', color: colors.ink, padding: 14, fontSize: 16 }}>Yakın arkadaşlarım ({cf.data!.length})</Text>
        <Text style={{ color: colors.sub, paddingHorizontal: 14 }}>Hikâyeni yalnızca bu kişilere gösterebilirsin. Kişi eklendiğinde bildirim gitmez.</Text>
        <View style={{ padding: 14 }}><Button kind="ghost" title="Kişi ekle" onPress={() => setPicker('cf')} /></View>
        {!cf.data!.length && <EmptyArt kind="chat" title="Liste boş" text="Yakın arkadaş eklemek için yukarıdan kişi ara." />}
        {cf.data!.map((p) => row(p, 'Çıkar', () => act(() => st.setCloseFriend(p.user_id, false))))}
        <Text style={{ fontWeight: '800', color: colors.ink, padding: 14, fontSize: 16, marginTop: 10 }}>Hikâyelerimi gizlediklerim ({hid.data!.length})</Text>
        <Text style={{ color: colors.sub, paddingHorizontal: 14 }}>Buradaki kişiler hangi kitleyi seçersen seç hikâyelerini göremez.</Text>
        <View style={{ padding: 14 }}><Button kind="ghost" title="Kişi gizle" onPress={() => setPicker('hide')} /></View>
        {hid.data!.map((p) => row(p, 'Göster', () => act(() => st.hideStoriesFrom(p.user_id, false))))}
        <PersonPicker visible={picker !== null} onClose={() => setPicker(null)} title={picker === 'hide' ? 'Hikâyelerimi gizle' : 'Yakın arkadaş ekle'}
          onPick={(p) => { if (p.type === 'user') act(() => (picker === 'hide' ? st.hideStoriesFrom(p.id, true) : st.setCloseFriend(p.id, true))); }} />
      </View>)} />
  );
}
