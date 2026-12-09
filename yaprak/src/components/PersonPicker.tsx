import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { Avatar } from './ui';
import { BottomSheet } from './kit';
import { searchUsers, listBooks } from '../lib/api';
import { colors } from '../lib/theme';

export type Pick = { type: 'user' | 'book'; id: string; label: string; avatar?: string | null };
/** Kişi (ve isteğe bağlı kitap) arama + seçme sayfası; hikâye etiketi ve "seçtiğim kişiler" için. */
export function PersonPicker({ visible, onClose, onPick, title, books = false }: { visible: boolean; onClose: () => void; onPick: (p: Pick) => void; title: string; books?: boolean }) {
  const [q, setQ] = useState(''); const [rows, setRows] = useState<Pick[]>([]);
  useEffect(() => {
    if (!visible || q.trim().length < 2) { setRows([]); return; }
    let live = true; const h = setTimeout(async () => {
      try {
        const [u, b] = await Promise.all([searchUsers(q), books ? listBooks({ q }) : Promise.resolve([])]);
        if (live) setRows([...u.map((x) => ({ type: 'user' as const, id: x.id, label: x.username, avatar: x.avatar_url })), ...b.slice(0, 5).map((x) => ({ type: 'book' as const, id: x.id, label: x.title }))]);
      } catch { if (live) setRows([]); }
    }, 300);
    return () => { live = false; clearTimeout(h); };
  }, [q, visible, books]);
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title}>
      <TextInput value={q} onChangeText={setQ} autoFocus placeholder={books ? 'Kullanıcı veya kitap ara…' : 'Kullanıcı ara…'} placeholderTextColor={colors.sub} accessibilityLabel="Ara"
        style={{ minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, color: colors.ink, marginBottom: 8 }} />
      <FlatList data={rows} keyExtractor={(r) => r.type + r.id} style={{ maxHeight: 320 }} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={{ color: colors.sub, paddingVertical: 12 }}>{q.trim().length < 2 ? 'En az 2 harf yaz.' : 'Sonuç yok.'}</Text>}
        renderItem={({ item }) => <Pressable onPress={() => { onPick(item); onClose(); setQ(''); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
          {item.type === 'user' ? <Avatar url={item.avatar} name={item.label} size={34} /> : <View style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: colors.lavenderTint, alignItems: 'center', justifyContent: 'center' }}><Text>📖</Text></View>}
          <Text style={{ color: colors.ink, fontWeight: '600', flex: 1 }}>{item.type === 'user' ? '@' : ''}{item.label}</Text></Pressable>} />
    </BottomSheet>
  );
}
