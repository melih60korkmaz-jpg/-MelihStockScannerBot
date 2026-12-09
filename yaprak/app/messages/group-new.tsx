import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Loading } from '../../src/components/ui';
import * as g from '../../src/lib/groups';
import { useBusy } from '../../src/lib/useBusy';
import { friendly } from '../../src/lib/useAsync';
import { colors, rounds } from '../../src/lib/theme';

const inp = { backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink } as const;
const KINDS: { v: g.GKind; label: string; hint: string }[] = [
  { v: 'public', label: 'Herkese açık', hint: 'Herkes keşfedip doğrudan katılır.' },
  { v: 'approval', label: 'Onaylı', hint: 'Keşfedilir; katılmak için yönetici onayı gerekir.' },
  { v: 'private', label: 'Davetli', hint: 'Keşifte görünmez; yalnızca davet veya bağlantıyla girilir.' }];

export default function GroupForm() {
  const { id, room } = useLocalSearchParams<{ id?: string; room?: string }>();
  const isRoom = !!room;
  const router = useRouter();
  const [busy, lock] = useBusy();
  const [loaded, setLoaded] = useState(!id);
  const [f, setF] = useState({ name: '', description: '', category: g.CATEGORIES[0], rules: '', kind: 'public' as g.GKind });
  useEffect(() => { if (id) g.groupInfo(id).then((x) => { if (x) setF({ name: x.name, description: x.description, category: x.category, rules: x.rules, kind: x.kind }); setLoaded(true); }); }, [id]);
  const save = () => lock(async () => {
    try { if (id) { await g.updateGroup(id, f); router.back(); } else { const nid = isRoom ? await g.createRoom(f) : await g.createGroup(f); router.replace(`/messages/group/${nid}`); } }
    catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); }
  });
  if (!loaded) return <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: id ? 'Düzenle' : isRoom ? 'Oda kur' : 'Grup kur' }} />
      <Text style={{ color: colors.ink, fontWeight: '700' }}>Grup adı</Text>
      <TextInput value={f.name} onChangeText={(v) => setF({ ...f, name: v })} maxLength={50} placeholder="En az 3 karakter" placeholderTextColor={colors.sub} style={inp} />
      <Text style={{ color: colors.ink, fontWeight: '700' }}>Açıklama</Text>
      <TextInput value={f.description} onChangeText={(v) => setF({ ...f, description: v })} maxLength={500} multiline placeholder="Grup ne hakkında?" placeholderTextColor={colors.sub} style={[inp, { minHeight: 70 }]} />
      <Text style={{ color: colors.ink, fontWeight: '700' }}>Kategori</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {g.CATEGORIES.map((c) => { const on = c === f.category; return (
          <Pressable key={c} onPress={() => setF({ ...f, category: c })} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ minHeight: 34, paddingHorizontal: 12, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: on ? colors.brand : colors.lavenderTint }}>
            <Text style={{ color: on ? colors.onBrand : colors.ink, fontSize: 13 }}>{c}</Text></Pressable>); })}
      </View>
      <Text style={{ color: colors.ink, fontWeight: '700' }}>Grup kuralları</Text>
      <TextInput value={f.rules} onChangeText={(v) => setF({ ...f, rules: v })} maxLength={1500} multiline placeholder="Üyelerin uyması gereken kurallar" placeholderTextColor={colors.sub} style={[inp, { minHeight: 90 }]} />
      {!isRoom && <Text style={{ color: colors.ink, fontWeight: '700' }}>Grup türü</Text>}
      {isRoom && <Text style={{ color: colors.sub }}>Odalar herkese açıktır ve onay beklemeden hemen açılır. Sorun çıkarsa yöneticiler odayı kapatabilir; kuralları net yaz.</Text>}
      {!isRoom && KINDS.map((k) => { const on = k.v === f.kind; return (
        <Pressable key={k.v} onPress={() => setF({ ...f, kind: k.v })} accessibilityRole="radio" accessibilityState={{ selected: on }}
          style={{ padding: 12, borderRadius: 12, borderWidth: 1, borderColor: on ? colors.brand : colors.line, backgroundColor: on ? colors.lavenderTint : colors.card }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{k.label}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>{k.hint}</Text></Pressable>); })}
      <Button title={id ? 'Kaydet' : isRoom ? 'Odayı kur' : 'Grubu kur'} disabled={busy || f.name.trim().length < 3} onPress={save} />
    </ScrollView>
  );
}
