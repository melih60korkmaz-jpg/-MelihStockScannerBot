import React, { useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Empty, ErrorState, Field, H, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as a3 from '../../src/lib/api3';
import * as g from '../../src/lib/groups';
import * as chat from '../../src/lib/chat';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

const TABS = [['reports', 'Bildirimler'], ['users', 'Kullanıcılar'], ['removed', 'Kaldırılanlar'], ['appeals', 'İtirazlar'], ['support', 'Destek'], ['rooms', 'Odalar'], ['chatmod', 'Sohbet'], ['picks', 'Seçki'], ['log', 'Günlük']] as const;
type Tab = typeof TABS[number][0];
const TYPE: Record<string, string> = { book: 'Kitap', chapter: 'Bölüm', comment: 'Yorum', user: 'Kullanıcı', post: 'Gönderi', quote: 'Alıntı', chat_group: 'Grup/Oda', group_message: 'Grup mesajı', dm_message: 'Özel mesaj', group_admin: 'Grup yöneticisi' };

export default function Admin() {
  const { userId } = useAuth();
  const role = useAsync(() => api.myRole(userId!), [userId]);
  const [tab, setTab] = useState<Tab>('reports');
  if (role.error) return <ErrorState message={role.error} onRetry={role.reload} />;
  if (!role.data) return <Loading />;
  if (role.data !== 'admin' && role.data !== 'moderator') return <Empty text="Bu sayfa yalnızca moderatör ve yöneticiler içindir." />;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 12, gap: 8 }}>
        {TABS.map(([k, l]) => <Pressable key={k} onPress={() => setTab(k)} style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, backgroundColor: tab === k ? colors.brand : colors.card, borderWidth: 1, borderColor: colors.line }}><Text style={{ color: tab === k ? colors.onBrand : colors.ink }}>{l}</Text></Pressable>)}
      </ScrollView>
      {tab === 'reports' && <Reports />}
      {tab === 'users' && <Users isAdmin={role.data === 'admin'} me={userId!} />}
      {tab === 'removed' && <Removed />}
      {tab === 'appeals' && <Appeals />}
      {tab === 'support' && <SupportTab />}
      {tab === 'rooms' && <RoomsTab />}
      {tab === 'chatmod' && <ChatModTab />}
      {tab === 'picks' && <Picks />}
      {tab === 'log' && <Log />}
    </View>
  );
}

function Reports() {
  const router = useRouter();
  const [status, setStatus] = useState<'open' | 'resolved' | 'dismissed'>('open');
  const ov = useAsync(api.adminOverview, []);
  const list = useAsync(() => api.adminReports(status), [status]);
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); await Promise.all([list.reload(), ov.reload()]); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={list.loading} onRefresh={() => { list.reload(); ov.reload(); }} />}>
      {!!list.data?.length && status === 'open' && <Text style={{ color: colors.ink, fontWeight: '700', marginBottom: 6 }}>{list.data.length} açık bildirim · en çok bildirilenler üstte</Text>}
      {ov.data && <Text style={{ color: colors.sub, marginBottom: 10 }}>{ov.data.users} kullanıcı · {ov.data.books} yayımlı kitap · {ov.data.chapters} bölüm · {ov.data.comments} yorum · {ov.data.suspended} askıda · {ov.data.removed_books} kaldırılmış kitap</Text>}
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {(['open', 'resolved', 'dismissed'] as const).map((s) => <Pressable key={s} onPress={() => setStatus(s)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 14, backgroundColor: status === s ? colors.tint : 'transparent', borderWidth: 1, borderColor: colors.line }}><Text style={{ color: colors.ink }}>{{ open: `Açık${ov.data ? ` (${ov.data.open_reports})` : ''}`, resolved: 'Çözülen', dismissed: 'Reddedilen' }[s]}</Text></Pressable>)}
      </View>
      {!list.data ? <Loading /> : !list.data.length ? <Empty text={status === 'open' ? 'Açık bildirim yok.' : 'Kayıt yok.'} /> : [...list.data].sort((x, y) => status !== 'open' ? 0 : (y.same_target - x.same_target) || (y.subject_count - x.subject_count) || (+new Date(x.created_at) - +new Date(y.created_at))).map((r) => (
        <View key={r.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, marginBottom: 10 }}>
          {status === 'open' && (r.same_target > 2 || r.subject_count > 2) && <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 12 }}>ÖNCELİKLİ · birden çok kişi bildirdi</Text>}
          <Text style={{ color: colors.sub, fontSize: 12 }}>{TYPE[r.target_type]} · {dateTR(r.created_at)} · bildiren @{r.reporter}{r.same_target > 1 ? ` · bu içerik için ${r.same_target} bildirim` : ''}</Text>
          <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 4 }}>{r.summary ?? '(içerik silinmiş)'}</Text>
          {!!r.owner_name && r.target_type !== 'user' && <Text style={{ color: colors.sub, fontSize: 12 }}>Sahibi: @{r.owner_name}</Text>}
          <Text style={{ color: colors.ink, marginTop: 4 }}>Gerekçe: {r.reason}</Text>
          {r.subject_count > 1 && <Text style={{ color: colors.sub, fontSize: 12 }}>Bu kullanıcı son 30 günde {r.subject_count} farklı kişi tarafından bildirildi.</Text>}
          {!!r.evidence && !r.evidence.startsWith('grup:') && <Text style={{ color: colors.sub, marginTop: 2, fontSize: 12 }}>Delil kopyası: {r.evidence}</Text>}
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {r.book_id && <Button kind="ghost" title="Aç" onPress={() => router.push(`/book/${r.book_id}`)} />}
            {r.target_type === 'user' && <Button kind="ghost" title="Profil" onPress={() => router.push(`/user/${r.target_id}`)} />}
            {r.status === 'open' && ['dm_message','group_message','user','group_admin'].includes(r.target_type) && !!r.owner_id && <>
              <Button kind="ghost" title="Uyar" onPress={() => guard(() => chat.adminSanction(r.owner_id!, 'warning', null, r.reason, r.id))} />
              <Button kind="ghost" title="24 sa sustur" onPress={() => guard(() => chat.adminSanction(r.owner_id!, 'mute', 24, r.reason, r.id))} />
              <Button kind="ghost" title="7 gün sustur" onPress={() => guard(() => chat.adminSanction(r.owner_id!, 'mute', 168, r.reason, r.id))} />
              <Button kind="ghost" title="Sohbet yasağı" onPress={() => Alert.alert('Süresiz sohbet yasağı?', 'Kullanıcı mesaj ve istek gönderemez; itiraz edebilir.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Yasakla', style: 'destructive', onPress: () => guard(() => chat.adminSanction(r.owner_id!, 'ban', null, r.reason, r.id)) }])} />
            </>}
            {r.status === 'open' && <>
              <Button kind="ghost" title="Reddet" onPress={() => guard(() => api.adminAct(r.id, 'dismiss'))} />
              <Button kind="ghost" title="Çözüldü" onPress={() => guard(() => api.adminAct(r.id, 'resolve'))} />
              <Button title={{ book: 'Kitabı kaldır', chapter: 'Bölümü gizle', comment: 'Yorumu sil', user: 'Askıya al', post: 'Gönderiyi sil', quote: 'Alıntıyı sil', chat_group: 'Odayı/grubu kapat', group_message: 'Mesajı sil', group_admin: 'Yöneticilikten al', dm_message: 'Askıya al' }[r.target_type]} onPress={() => Alert.alert('Emin misin?', 'Bu işlem kayıt altına alınır.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Onayla', style: 'destructive', onPress: () => guard(() => api.adminAct(r.id, 'remove')) }])} />
            </>}
          </View>
        </View>))}
    </ScrollView>
  );
}

function Users({ isAdmin, me }: { isAdmin: boolean; me: string }) {
  const [q, setQ] = useState(''); const [term, setTerm] = useState('');
  const res = useAsync(() => (term.length >= 2 ? api.adminFindUser(term) : Promise.resolve([])), [term]);
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); await res.reload(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Field label="Kullanıcı adı ara (en az 2 harf)" value={q} onChangeText={setQ} autoCapitalize="none" onSubmitEditing={() => setTerm(q.trim())} returnKeyType="search" />
      <Button title="Ara" onPress={() => setTerm(q.trim())} />
      {res.error ? <ErrorState message={res.error} onRetry={res.reload} /> : (res.data ?? []).map((u) => (
        <View key={u.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, marginTop: 10 }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>@{u.username} <Text style={{ color: colors.sub, fontWeight: '400' }}>· {u.role}{u.suspended ? ' · askıda' : ''} · {u.books} kitap</Text></Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>Katılım: {dateTR(u.created_at)}</Text>
          {u.id !== me && (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <Button kind="ghost" title={u.suspended ? 'Askıyı kaldır' : 'Askıya al'} onPress={() => guard(() => api.adminSetSuspended(u.id, !u.suspended, 'panel'))} />
              {isAdmin && (['user', 'moderator', 'admin'] as const).filter((r) => r !== u.role).map((r) => <Button key={r} kind="ghost" title={`Rol: ${r}`} onPress={() => Alert.alert('Rol değişsin mi?', `@${u.username} için rol: ${r}`, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Onayla', onPress: () => guard(() => api.adminSetRole(u.id, r)) }])} />)}
            </View>)}
        </View>))}
      {term.length >= 2 && res.data && !res.data.length && <Empty text="Kullanıcı bulunamadı." />}
    </ScrollView>
  );
}

function Removed() {
  const list = useAsync(api.adminRemovedBooks, []);
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      {!list.data.length ? <Empty text="Kaldırılmış kitap yok." /> : list.data.map((b) => (
        <View key={b.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, marginBottom: 10 }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{b.title}</Text><Text style={{ color: colors.sub }}>@{b.author}</Text>
          <View style={{ marginTop: 8 }}><Button kind="ghost" title="Taslak olarak geri yükle" onPress={async () => { try { await api.adminRestoreBook(b.id); await list.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); } }} /></View>
        </View>))}
    </ScrollView>
  );
}

function Picks() {
  const router = useRouter();
  const list = useAsync(api.pickedBooks, []);
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <Text style={{ color: colors.sub, marginBottom: 10 }}>Yeni kitap eklemek için kitabın sayfasındaki “Editör seçkisine ekle” düğmesini kullan.</Text>
      {!list.data.length ? <Empty text="Seçkide kitap yok." /> : list.data.map((b) => (
        <View key={b.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, marginBottom: 10 }}>
          <Pressable onPress={() => router.push(`/book/${b.id}`)}><Text style={{ color: colors.ink, fontWeight: '700' }}>{b.title}</Text><Text style={{ color: colors.sub }}>@{b.profiles?.username}</Text></Pressable>
          <View style={{ marginTop: 8 }}><Button kind="ghost" title="Seçkiden çıkar" onPress={async () => { try { await api.setPick(b.id, false); await list.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); } }} /></View>
        </View>))}
    </ScrollView>
  );
}

function Log() {
  const list = useAsync(api.adminLog, []);
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      {!list.data.length ? <Empty text="Henüz işlem kaydı yok." /> : list.data.map((a) => (
        <View key={a.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}>
          <Text style={{ color: colors.ink }}>@{a.actor ?? '?'} · {a.action}{a.target_type ? ` · ${TYPE[a.target_type] ?? a.target_type}` : ''}</Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{dateTR(a.created_at)}{a.note ? ` · ${a.note}` : ''}</Text>
        </View>))}
    </ScrollView>
  );
}

function Appeals() {
  const list = useAsync(() => a3.adminAppeals('open'), []);
  const [note, setNote] = useState('');
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  const resolve = async (id: string, accept: boolean) => {
    try { await a3.adminResolveAppeal(id, accept, note.trim() || undefined); setNote(''); await list.reload(); }
    catch (e) { Alert.alert('Hata', friendly(e)); }
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      {!list.data.length ? <Empty text="Bekleyen itiraz yok." /> : <>
        <Field label="Moderatör notu (isteğe bağlı, yazara gösterilir)" value={note} onChangeText={setNote} maxLength={500} />
        {list.data.map((a) => (
          <View key={a.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, marginBottom: 10, gap: 4 }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>{a.title}</Text>
            <Text style={{ color: colors.sub }}>@{a.author} · {dateTR(a.created_at)}</Text>
            <Text style={{ color: colors.ink }}>{a.message}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <View style={{ flex: 1 }}><Button title="Kabul et" onPress={() => resolve(a.id, true)} /></View>
              <View style={{ flex: 1 }}><Button kind="ghost" title="Reddet" onPress={() => resolve(a.id, false)} /></View>
            </View>
          </View>))}
      </>}
    </ScrollView>
  );
}

function SupportTab() {
  const list = useAsync(() => g.adminSupport('open'), []);
  const [reply, setReply] = useState<Record<string, string>>({});
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  const send = async (id: string, close: boolean) => {
    try { await g.adminReplySupport(id, reply[id] ?? '', close); setReply((r) => ({ ...r, [id]: '' })); await list.reload(); }
    catch (e) { Alert.alert('Hata', friendly(e)); }
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      {!list.data.length ? <Empty text="Bekleyen destek mesajı yok." /> : list.data.map((s) => (
        <View key={s.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, marginBottom: 10, gap: 4 }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{s.subject}</Text>
          <Text style={{ color: colors.sub }}>@{s.username} · {dateTR(s.created_at)}{s.ref_type ? ` · ${s.ref_type}` : ''}</Text>
          <Text style={{ color: colors.ink }}>{s.body}</Text>
          {s.ref_type === 'chat_group' && !!s.ref_id && <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button kind="ghost" title="Odayı/grubu kapat" onPress={() => Alert.alert('Kapatılsın mı?', 'Yalnızca kullanıcı odaları kapatılır; resmi odalar kapatılamaz.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Kapat', style: 'destructive', onPress: async () => { try { await g.adminSetRoomStatus(s.ref_id!, true, s.subject); Alert.alert('Kapatıldı'); } catch (e) { Alert.alert('Hata', friendly(e)); } } }])} /></View>}
          <Field label="Yanıtın (kullanıcıya gösterilir)" value={reply[s.id] ?? ''} onChangeText={(v) => setReply((r) => ({ ...r, [s.id]: v }))} maxLength={1500} multiline />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button title="Yanıtla" disabled={(reply[s.id] ?? '').trim().length < 2} onPress={() => send(s.id, false)} /></View>
            <View style={{ flex: 1 }}><Button kind="ghost" title="Yanıtla ve kapat" disabled={(reply[s.id] ?? '').trim().length < 2} onPress={() => send(s.id, true)} /></View>
          </View>
        </View>))}
    </ScrollView>
  );
}

function RoomsTab() {
  const list = useAsync(g.adminRooms, []);
  const flag = useAsync(g.chatCreationEnabled, []);
  const [edit, setEdit] = useState<{ id: string | null; name: string; description: string; category: string; rules: string } | null>(null);
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); await Promise.all([list.reload(), flag.reload()]); } catch (e) { Alert.alert('Hata', friendly(e)); } };
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 10 }} keyboardShouldPersistTaps="handled">
      <View style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 6 }}>
        <Text style={{ color: colors.ink, fontWeight: '700' }}>Kullanıcılar oda/grup kurabilsin mi? {flag.data ? '(Açık)' : '(Kapalı)'}</Text>
        <Text style={{ color: colors.sub, fontSize: 12 }}>Kapalıyken yalnızca yöneticiler oda açar. İstediğin zaman buradan açıp kapatabilirsin.</Text>
        <Button kind="ghost" title={flag.data ? 'Kullanıcı kurulumunu kapat' : 'Kullanıcı kurulumunu aç'} onPress={() => guard(() => g.adminSetCreation(!flag.data))} />
      </View>
      <Button title={edit && !edit.id ? 'Vazgeç' : 'Yeni oda aç'} onPress={() => setEdit(edit && !edit.id ? null : { id: null, name: '', description: '', category: 'Kitap Odaları', rules: '' })} />
      {edit && <View style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12 }}>
        <Field label="Oda adı (ör. kitap adı)" value={edit.name} onChangeText={(v) => setEdit({ ...edit, name: v })} maxLength={50} />
        <Field label="Açıklama" value={edit.description} onChangeText={(v) => setEdit({ ...edit, description: v })} maxLength={500} multiline />
        <Field label="Kategori" value={edit.category} onChangeText={(v) => setEdit({ ...edit, category: v })} maxLength={40} />
        <Field label="Kurallar" value={edit.rules} onChangeText={(v) => setEdit({ ...edit, rules: v })} maxLength={1500} multiline />
        <Button title={edit.id ? 'Kaydet' : 'Odayı aç'} disabled={edit.name.trim().length < 3} onPress={() => guard(async () => { if (edit.id) await g.adminUpdateRoom(edit.id, edit); else await g.adminCreateRoom(edit); setEdit(null); })} />
      </View>}
      {list.data.map((r) => (
        <View key={r.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 2 }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{r.name}{r.official ? ' ✓' : ''}{r.status === 'closed' ? ' (kapalı)' : ''}</Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{r.category} · {r.member_count} üye · {r.messages} mesaj{r.owner_name ? ` · kuran @${r.owner_name}` : ''}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <Button kind="ghost" title="Düzenle" onPress={() => setEdit({ id: r.id, name: r.name, description: r.description, category: r.category, rules: r.rules })} />
            <Button kind="ghost" title={r.status === 'closed' ? 'Yeniden aç' : 'Kapat'} onPress={() => guard(() => g.adminToggleRoom(r.id, r.status !== 'closed'))} />
          </View>
        </View>))}
    </ScrollView>
  );
}

function ChatModTab() {
  const ap = useAsync(chat.adminChatAppeals, []);
  const sn = useAsync(chat.adminChatSanctions, []);
  const [note, setNote] = useState('');
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); await Promise.all([ap.reload(), sn.reload()]); } catch (e) { Alert.alert('Hata', friendly(e)); } };
  if (ap.error) return <ErrorState message={ap.error} onRetry={ap.reload} />;
  if (!ap.data || !sn.data) return <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 10 }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: colors.ink, fontWeight: '800', fontSize: 16 }}>Sohbet itirazları ({ap.data.length})</Text>
      {!ap.data.length ? <Empty text="Bekleyen itiraz yok." /> : <>
        <Field label="Not (isteğe bağlı, kullanıcıya gösterilir)" value={note} onChangeText={setNote} maxLength={500} />
        {ap.data.map((a) => (
          <View key={a.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 4 }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>@{a.username} · {a.kind === 'ban' ? 'sohbet yasağı' : 'susturma'}</Text>
            <Text style={{ color: colors.sub, fontSize: 12 }}>Yaptırım gerekçesi: {a.reason} · {dateTR(a.created_at)}</Text>
            <Text style={{ color: colors.ink }}>{a.message}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
              <View style={{ flex: 1 }}><Button title="Kabul et (kaldır)" onPress={() => guard(async () => { await chat.adminResolveChatAppeal(a.id, true, note.trim() || undefined); setNote(''); })} /></View>
              <View style={{ flex: 1 }}><Button kind="ghost" title="Reddet" onPress={() => guard(async () => { await chat.adminResolveChatAppeal(a.id, false, note.trim() || undefined); setNote(''); })} /></View>
            </View>
          </View>))}
      </>}
      <Text style={{ color: colors.ink, fontWeight: '800', fontSize: 16, marginTop: 10 }}>Etkin yaptırımlar ({sn.data.length})</Text>
      {!sn.data.length ? <Empty text="Etkin susturma veya yasak yok." /> : sn.data.map((s) => (
        <View key={s.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 2 }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>@{s.username} · {s.kind === 'ban' ? 'sohbet yasağı' : 'susturma'}</Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{s.reason} · veren @{s.by_name ?? '—'} · {s.expires_at ? `bitiş ${dateTR(s.expires_at)}` : 'süresiz'}</Text>
          <Button kind="ghost" title="Yaptırımı kaldır" onPress={() => guard(() => chat.adminLiftSanction(s.id))} />
        </View>))}
    </ScrollView>
  );
}
