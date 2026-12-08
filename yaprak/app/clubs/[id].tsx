import { CheckRow } from '../../src/components/kit';
import React, { useState } from 'react';
import { Alert, ScrollView, Text, View, Pressable } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorState, Field, H, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';
import { useBusy } from '../../src/lib/useBusy';
import * as v2 from '../../src/lib/api2';
import { useRealtimeReload } from '../../src/lib/useRealtime';

export default function ClubPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const router = useRouter();
  const club = useAsync(async () => (await api.listClubs()).find((c) => c.id === id) ?? null, [id]);
  const members = useAsync(() => api.clubMembers(id), [id]);
  const posts = useAsync(() => api.clubPosts(id).catch(() => []), [id]);
  const events = useAsync(() => api.clubEvents(id).catch(() => []), [id]);
  const plan = useAsync(() => v2.clubPlan(id).catch(() => []), [id]);
  const prog = useAsync(() => v2.clubProgress(id).catch(() => []), [id]);
  useRealtimeReload(`club-${id}`, 'group_posts', `group_id=eq.${id}`, () => posts.reload(), 10000);
  const [pTitle, setPTitle] = useState(''); const [pWeek, setPWeek] = useState(''); const [pFrom, setPFrom] = useState(''); const [pTo, setPTo] = useState(''); const [pNote, setPNote] = useState('');
  const [announce, setAnnounce] = useState(false);
  const [posting, lockPost] = useBusy();
  const [post, setPost] = useState(''); const [evTitle, setEvTitle] = useState(''); const [evAt, setEvAt] = useState('');
  const [invite, setInvite] = useState<string | null>(null);
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (club.error) return <ErrorState message={club.error} onRetry={club.reload} />;
  if (!club.data || !members.data) return club.loading || members.loading ? <Loading /> : <ErrorState message="Kulüp bulunamadı veya erişimin yok." onRetry={club.reload} />;
  const c = club.data;
  const me = members.data.find((m) => m.user_id === userId);
  const isMember = !!me; const isAdmin = me?.role === 'owner' || me?.role === 'admin'; const isOwner = me?.role === 'owner';
  const reload = () => Promise.all([club.reload(), members.reload(), posts.reload(), events.reload()]);
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: c.name }} />
      <Text style={{ fontSize: 20, fontWeight: '800', color: colors.ink }}>{c.name}</Text>
      <Text style={{ color: colors.sub }}>{c.member_count} üye · {c.kind === 'private' ? 'Özel' : c.kind === 'invite' || !c.is_public ? 'Davetli' : 'Herkese açık'}</Text>
      {!!c.description && <Text style={{ color: colors.ink, marginTop: 8 }}>{c.description}</Text>}
      {!!c.weekly_goal && <Text style={{ color: colors.brandDark, marginTop: 8 }}>Haftalık hedef: {c.weekly_goal}</Text>}
      {c.book_id && <Button kind="ghost" title="Ortak kitaba git" onPress={() => router.push(`/book/${c.book_id}`)} />}
      <View style={{ marginVertical: 12, gap: 8 }}>
        {!isMember && <Button title="Kulübe katıl" onPress={() => guard(async () => { await api.rpcVoid('join_club', { p_group: id }); await reload(); })} />}
        {isMember && !isOwner && <Button kind="ghost" title="Kulüpten ayrıl" onPress={() => guard(async () => { await api.deleteRow('group_members', { group_id: id, user_id: userId }); router.back(); })} />}
        {isOwner && <Button kind="ghost" title="Kulübü sil" onPress={() => Alert.alert('Kulüp silinsin mi?', 'Bu işlem geri alınamaz.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: () => guard(async () => { await api.deleteRow('reading_groups', { id }); router.back(); }) }])} />}
        {isAdmin && <Button kind="ghost" title={invite ? `Davet kodu: ${invite}` : 'Davet kodunu göster'} onPress={() => guard(async () => { setInvite((await api.rpcVoid('club_invite_code', { p_group: id })) as string); })} />}
      </View>
      <H>Üyeler</H>
      {members.data.map((m) => (
        <View key={m.user_id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}>
          <Pressable onPress={() => router.push(`/user/${m.user_id}`)}><Text style={{ color: colors.ink }}>@{m.profiles?.username} <Text style={{ color: colors.sub }}>{m.role === 'owner' ? '· sahip' : m.role === 'admin' ? '· yönetici' : ''}</Text></Text></Pressable>
          {isOwner && m.role !== 'owner' && <Pressable onPress={() => guard(async () => { await api.rpcVoid('set_member_role', { p_group: id, p_user: m.user_id, p_role: m.role === 'admin' ? 'member' : 'admin' }); await members.reload(); })}><Text style={{ color: colors.brand }}>{m.role === 'admin' ? 'Yöneticiliği al' : 'Yönetici yap'}</Text></Pressable>}
        </View>))}
      {isMember && (
        <>
          <H>Haftalık okuma planı</H>
          {(plan.data ?? []).map((x) => <View key={x.id} style={{ paddingVertical: 6 }}><Text style={{ color: colors.ink, fontWeight: '600' }}>{x.title}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>{x.week_start} haftası{x.chapter_from ? ` · bölüm ${x.chapter_from}${x.chapter_to ? `–${x.chapter_to}` : ''}` : ''}{x.note ? ` · ${x.note}` : ''}</Text></View>)}
          {!plan.data?.length && <Text style={{ color: colors.sub }}>Henüz plan yok.</Text>}
          {isAdmin && (
            <View style={{ marginTop: 8 }}>
              <Field label="Plan başlığı" value={pTitle} onChangeText={setPTitle} maxLength={80} />
              <Field label="Hafta başı (YYYY-AA-GG)" value={pWeek} onChangeText={setPWeek} />
              <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Field label="Bölüm (başlangıç)" value={pFrom} onChangeText={setPFrom} keyboardType="number-pad" /></View><View style={{ flex: 1 }}><Field label="Bölüm (bitiş)" value={pTo} onChangeText={setPTo} keyboardType="number-pad" /></View></View>
              <Field label="Not" value={pNote} onChangeText={setPNote} maxLength={200} />
              <Button kind="ghost" title="Plan ekle" disabled={!pTitle.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(pWeek.trim())} onPress={() => guard(async () => { await v2.addPlan(id, userId!, { week_start: pWeek.trim(), title: pTitle.trim(), chapter_from: pFrom ? Number(pFrom) : null, chapter_to: pTo ? Number(pTo) : null, note: pNote.trim() }); setPTitle(''); setPFrom(''); setPTo(''); setPNote(''); await plan.reload(); })} />
            </View>)}
          {!!c.book_id && <><H>Üye ilerlemesi</H>{(prog.data ?? []).map((m) => <Text key={m.user_id} style={{ color: colors.ink, paddingVertical: 2 }}>@{m.username}: {m.chapters_read}/{m.chapters_total} bölüm{m.completed ? ' · tamamladı' : ''}</Text>)}</>}
          <H>Etkinlikler</H>
          {(events.data ?? []).map((e) => <View key={e.id} style={{ paddingVertical: 6 }}><Text style={{ color: colors.ink, fontWeight: '600' }}>{e.title}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>{dateTR(e.starts_at)}</Text></View>)}
          {!events.data?.length && <Text style={{ color: colors.sub }}>Planlanmış etkinlik yok.</Text>}
          {isAdmin && (
            <View style={{ marginTop: 8 }}>
              <Field label="Etkinlik başlığı" value={evTitle} onChangeText={setEvTitle} maxLength={80} />
              <Field label="Başlangıç (YYYY-AA-GG SS:DD)" value={evAt} onChangeText={setEvAt} />
              <Button kind="ghost" title="Etkinlik ekle" disabled={!evTitle.trim() || !evAt.trim()} onPress={() => guard(async () => {
                const d = new Date(evAt.trim().replace(' ', 'T')); if (isNaN(d.getTime())) throw new Error('Tarih biçimi hatalı. Örnek: 2026-12-20 20:00');
                await api.insertRow('group_events', { group_id: id, title: evTitle.trim(), starts_at: d.toISOString(), created_by: userId }); setEvTitle(''); setEvAt(''); await events.reload(); })} />
            </View>)}
          <H>Tartışma</H>
          <Field label="Mesaj yaz" value={post} onChangeText={setPost} multiline maxLength={1000} />
          {isAdmin && <CheckRow on={announce} color={colors.brand} onPress={() => setAnnounce(!announce)} label="Duyuru olarak gönder (tüm üyelere bildirim gider)" style={{ marginVertical: 4 }} />}
          <Button title={posting ? '…' : 'Gönder'} disabled={!post.trim() || posting} onPress={() => lockPost(() => guard(async () => { await api.insertRow('group_posts', { group_id: id, user_id: userId, body: post.trim(), kind: announce && isAdmin ? 'announcement' : 'post' }); setPost(''); await posts.reload(); }))} />
          {(posts.data ?? []).map((p) => (
            <View key={p.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line }}>
              <Text style={{ color: colors.sub, fontSize: 12 }}>{(p as { kind?: string }).kind === 'announcement' ? 'Duyuru · ' : ''}@{p.profiles?.username} · {dateTR(p.created_at)}</Text>
              <Text style={{ color: colors.ink }}>{p.body}</Text>
              {(p.user_id === userId || isAdmin) && <Pressable onPress={() => guard(async () => { await api.deleteRow('group_posts', { id: p.id }); await posts.reload(); })}><Text style={{ color: colors.sub, fontSize: 12 }}>Sil</Text></Pressable>}
            </View>))}
        </>)}
    </ScrollView>
  );
}
