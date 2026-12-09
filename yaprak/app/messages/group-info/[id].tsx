import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Button, ErrorState, Loading } from '../../../src/components/ui';
import { toast } from '../../../src/components/kit';
import * as g from '../../../src/lib/groups';
import * as community from '../../../src/lib/community';
import { useAsync, friendly } from '../../../src/lib/useAsync';
import { useAuth } from '../../../src/lib/auth';
import { colors } from '../../../src/lib/theme';

export default function GroupInfo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const router = useRouter();
  const info = useAsync(() => g.groupInfo(id), [id]);
  const mem = useAsync(() => g.members(id), [id]);
  const reqs = useAsync(() => g.joinRequests(id), [id]);
  const my = useAsync(g.myGroups, []);
  const roomInfo = useAsync(() => g.groupIsRoom(id), [id]);
  const [who, setWho] = useState('');
  const me = mem.data?.find((m) => m.user_id === userId);
  const role = me?.role; const isOwner = role === 'owner'; const isAdmin = isOwner || role === 'admin'; const staff = isAdmin || role === 'moderator';
  const mutedGroup = my.data?.find((x) => x.id === id)?.notif_muted ?? false;
  const run = async (fn: () => Promise<unknown>) => { try { await fn(); mem.reload(); reqs.reload(); info.reload(); my.reload(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (info.error) return <ErrorState message={info.error} onRetry={info.reload} />;
  if (!info.data || !mem.data) return <Loading />;
  const gi = info.data;
  function memberMenu(m: g.Member) {
    if (m.user_id === userId) return;
    const o: { text: string; onPress: () => void; style?: 'destructive' }[] = [{ text: 'Profili aç', onPress: () => router.push(`/user/${m.user_id}`) }];
    if (isOwner && m.role !== 'owner') for (const r of (['admin', 'moderator', 'member'] as g.Role[]).filter((r) => r !== m.role)) o.push({ text: `Rol: ${g.ROLE_LABEL[r]}`, onPress: () => run(() => g.setRole(id, m.user_id, r)) });
    if (staff && m.role !== 'owner' && (isOwner || m.role === 'member' || (isAdmin && m.role === 'moderator'))) {
      o.push({ text: '30 dk sustur', onPress: () => run(() => g.muteMember(id, m.user_id, 30)) });
      o.push({ text: 'Susturmayı kaldır', onPress: () => run(() => g.muteMember(id, m.user_id, 0)) });
      o.push({ text: 'Gruptan çıkar', style: 'destructive', onPress: () => run(() => g.removeMember(id, m.user_id)) });
    }
    if (m.role === 'admin' || m.role === 'owner' || m.role === 'moderator') o.push({ text: 'Yöneticiyi şikâyet et', style: 'destructive', onPress: () => run(async () => { await g.reportGroup(userId!, 'group_admin', m.user_id, `Grup yöneticisi şikâyeti (${gi.name})`, `grup:${id}`); toast('Şikâyetin alındı'); }) });
    Alert.alert(`@${m.username}`, undefined, [...o, { text: 'Vazgeç', style: 'cancel' }]);
  }
  async function invite() {
    try { const u = await community.findUserByUsername(who.trim()); if (!u) { Alert.alert('Kullanıcı bulunamadı'); return; } await g.inviteUser(id, u.id); setWho(''); toast('Davet gönderildi'); }
    catch (e) { Alert.alert('Davet gönderilemedi', friendly(e)); }
  }
  async function link() { try { const c = await g.createLink(id, 24, 1); await Share.share({ message: `“${gi.name}” grubuna katıl: Yaprak > Sohbet > Gruplarım > Davet kodu: ${c} (24 saat geçerli, tek kullanımlık)` }); } catch (e) { Alert.alert('Bağlantı üretilemedi', friendly(e)); } }
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <Stack.Screen options={{ title: 'Grup bilgisi' }} />
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Avatar url={gi.avatar_url} name={gi.name} size={72} />
        <Text style={{ color: colors.ink, fontSize: 20, fontWeight: '800' }}>{gi.name}</Text>
        <Text style={{ color: colors.sub }}>{gi.category} · {g.KIND_LABEL[gi.kind]} · {gi.member_count} üye{gi.status === 'closed' ? ' · kapalı' : ''}</Text>
        {!!gi.description && <Text style={{ color: colors.ink, textAlign: 'center' }}>{gi.description}</Text>}
      </View>
      {!!gi.rules && <View style={{ backgroundColor: colors.lavenderTint, borderRadius: 12, padding: 12 }}><Text style={{ color: colors.ink, fontWeight: '700' }}>Grup kuralları</Text><Text style={{ color: colors.ink }}>{gi.rules}</Text></View>}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button kind="soft" title={mutedGroup ? 'Sesi aç' : 'Sessize al'} onPress={() => run(() => g.setState(id, { muted: !mutedGroup }))} />
        {isAdmin && <Button kind="soft" title="Düzenle" onPress={() => router.push(`/messages/group-new?id=${id}`)} />}
      </View>
      {isAdmin && gi.status === 'active' && <View style={{ gap: 8 }}>
        <Text style={{ color: colors.ink, fontWeight: '700' }}>Davet et</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput value={who} onChangeText={setWho} placeholder="Kullanıcı adı" placeholderTextColor={colors.sub} autoCapitalize="none" autoCorrect={false}
            style={{ flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink }} />
          <Button kind="ghost" title="Davet et" disabled={!who.trim()} onPress={invite} />
        </View>
        <Button kind="soft" title="Süreli davet kodu üret (24 saat, tek kullanım)" onPress={link} />
      </View>}
      {staff && !!reqs.data?.length && <View style={{ gap: 6 }}>
        <Text style={{ color: colors.ink, fontWeight: '700' }}>Katılma istekleri ({reqs.data.length})</Text>
        {reqs.data.map((r) => (
          <View key={r.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Avatar url={r.avatar_url} name={r.username} size={34} /><Text style={{ flex: 1, color: colors.ink }}>@{r.username}</Text>
            <Button title="Kabul" onPress={() => run(() => g.respondJoin(id, r.user_id, true))} /><Button kind="ghost" title="Reddet" onPress={() => run(() => g.respondJoin(id, r.user_id, false))} />
          </View>))}
      </View>}
      <Text style={{ color: colors.ink, fontWeight: '700' }}>Üyeler ({mem.data.length})</Text>
      {mem.data.map((m) => (
        <Pressable key={m.user_id} onPress={() => memberMenu(m)} accessibilityRole="button" accessibilityLabel={`@${m.username}, ${g.ROLE_LABEL[m.role]}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
          <Avatar url={m.avatar_url} name={m.username} size={36} />
          <Text style={{ flex: 1, color: colors.ink }}>{m.display_name ?? m.username}{m.muted_until && new Date(m.muted_until) > new Date() ? '  🔇' : ''}</Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{g.ROLE_LABEL[m.role]}</Text>
        </Pressable>))}
      {roomInfo.data?.official && <Text style={{ color: colors.sub, textAlign: 'center' }}>Bu resmi bir odadır; yönetimi Yaprak ekibi yapar.</Text>}
      <Button kind="soft" title="Yöneticiyle iletişime geç" onPress={() => router.push({ pathname: '/support', params: { ref: id, type: 'chat_group', about: gi.name } })} />
      <Button kind="ghost" title="Grubu şikâyet et" onPress={() => run(async () => { await g.reportGroup(userId!, 'chat_group', id, 'Grup şikâyeti', gi.name); toast('Şikâyetin alındı'); })} />
      <Button kind="ghost" title="Gruptan ayrıl" onPress={() => Alert.alert('Gruptan ayrılmak istiyor musun?', isOwner ? 'Kurucusun; kurucu yetkisi sıradaki üyeye geçer.' : undefined, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Ayrıl', style: 'destructive', onPress: () => run(async () => { await g.leaveGroup(id); router.replace('/messages/groups'); }) }])} />
      {isOwner && gi.status === 'active' && <Button kind="danger" title="Grubu kapat" onPress={() => Alert.alert('Grup kapatılsın mı?', 'Kimse yeni mesaj yazamaz.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Kapat', style: 'destructive', onPress: () => run(() => g.closeGroup(id)) }])} />}
    </ScrollView>
  );
}
