import React, { useState } from 'react';
import { Alert, FlatList, Pressable, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Empty, ErrorState, Field, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

export default function Clubs() {
  const { userId } = useAuth();
  const router = useRouter();
  const clubs = useAsync(api.listClubs, []);
  const mine = useAsync(() => api.myClubIds(userId!), [userId]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState(''); const [desc, setDesc] = useState(''); const [pub, setPub] = useState(true); const [goal, setGoal] = useState(''); const [code, setCode] = useState('');
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (clubs.error) return <ErrorState message={clubs.error} onRetry={clubs.reload} />;
  if (!clubs.data || !mine.data) return <Loading />;
  const list = [...clubs.data].sort((a, b) => Number(mine.data!.includes(b.id)) - Number(mine.data!.includes(a.id)));
  return (
    <FlatList data={list} keyExtractor={(c) => c.id} contentContainerStyle={{ padding: 16, gap: 10 }}
      ListHeaderComponent={
        <View style={{ gap: 8, marginBottom: 8 }}>
          <Button title={creating ? 'Vazgeç' : 'Yeni kulüp kur'} onPress={() => setCreating(!creating)} />
          {creating && (
            <View>
              <Field label="Kulüp adı" value={name} onChangeText={setName} maxLength={60} />
              <Field label="Açıklama" value={desc} onChangeText={setDesc} multiline maxLength={500} />
              <Field label="Haftalık okuma hedefi (isteğe bağlı)" value={goal} onChangeText={setGoal} maxLength={120} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}><Text style={{ color: colors.ink }}>Herkese açık kulüp</Text><Switch value={pub} onValueChange={setPub} /></View>
              <Button title="Kulübü oluştur" disabled={name.trim().length < 3} onPress={() => guard(async () => { const id = await api.createClub(userId!, { name: name.trim(), description: desc.trim(), is_public: pub, weekly_goal: goal.trim() || null }); setCreating(false); setName(''); setDesc(''); setGoal(''); router.push(`/clubs/${id}`); })} />
            </View>)}
          <Field label="Davet kodunla katıl" value={code} onChangeText={setCode} autoCapitalize="none" />
          <Button kind="ghost" title="Koda katıl" disabled={!code.trim()} onPress={() => guard(async () => { const id = await api.rpcVoid('join_club_by_code', { p_code: code }); setCode(''); router.push(`/clubs/${id}`); })} />
        </View>}
      ListEmptyComponent={<Empty text="Henüz herkese açık kulüp yok. İlk kulübü sen kur!" />}
      renderItem={({ item: c }) => (
        <Pressable onPress={() => router.push(`/clubs/${c.id}`)} style={{ backgroundColor: colors.card, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line }}>
          <Text style={{ fontWeight: '700', color: colors.ink }}>{c.name}{mine.data!.includes(c.id) ? '  ✓ Üyesin' : ''}</Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{c.member_count} üye · {c.is_public ? 'Herkese açık' : 'Davetle'}</Text>
          {!!c.description && <Text style={{ color: colors.ink, marginTop: 4 }} numberOfLines={2}>{c.description}</Text>}
        </Pressable>)} />
  );
}
