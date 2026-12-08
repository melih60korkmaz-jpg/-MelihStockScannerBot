import React, { useState } from 'react';
import { Alert, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, ErrorState, H, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';

export default function Collab() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const book = useAsync(() => api.getBook(id), [id]);
  const list = useAsync(() => v2.bookCollaborators(id), [id]);
  const chapters = useAsync(() => api.listChapters(id, false), [id]);
  const assign = useAsync(() => v2.chapterAssignees(id), [id]);
  const contrib = useAsync(() => v2.bookContributions(id), [id]);
  const [name, setName] = useState('');
  const [busy, run] = useBusy();
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (book.loading && !book.data) return <Loading />;
  if (book.error || !book.data) return <ErrorState message={book.error ?? 'Kitap bulunamadı'} onRetry={book.reload} />;
  if (book.data.author_id !== userId) return <ErrorState message="Ortak yazarları yalnızca kitabın sahibi yönetebilir." />;
  const accepted = (list.data ?? []).filter((c) => c.status === 'accepted');
  const label = { invited: 'Davet bekliyor', accepted: 'Kabul etti', declined: 'Reddetti' } as const;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
      <Text style={{ color: colors.sub, lineHeight: 20 }}>Ortak yazarlar, sana ait kitapta yalnızca izin verdiğin bölümleri düzenleyebilir. Yayımlama, silme ve sıralama sende kalır. Her düzenleme sürüm geçmişinde adıyla görünür.</Text>
      <H>Davet et</H>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={name} onChangeText={setName} autoCapitalize="none" placeholder="kullanıcı adı" placeholderTextColor={colors.sub}
          style={{ flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, color: colors.ink }} />
        <Button title="Davet et" disabled={!name.trim() || busy} onPress={() => run(() => guard(async () => { await v2.inviteCollaborator(id, userId!, name); setName(''); await list.reload(); }))} />
      </View>
      <H>Ortak yazarlar</H>
      {!list.data?.length && <Text style={{ color: colors.sub }}>Henüz kimse davet edilmedi.</Text>}
      {(list.data ?? []).map((c) => (
        <View key={c.user_id} style={{ backgroundColor: colors.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.line, gap: 6 }}>
          <Text style={{ color: colors.ink, fontWeight: '600' }}>@{c.profiles?.username} · <Text style={{ color: colors.sub, fontWeight: '400' }}>{label[c.status]}</Text></Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: colors.ink, flex: 1 }}>Tüm bölümlere erişsin</Text>
            <Switch value={c.scope === 'all'} onValueChange={(on) => guard(async () => { await v2.setCollabScope(id, c.user_id, on ? 'all' : 'assigned'); await list.reload(); })} />
          </View>
          <Button kind="ghost" title="Kaldır" onPress={() => Alert.alert('Ortak yazar kaldırılsın mı?', '', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Kaldır', style: 'destructive', onPress: () => guard(async () => { await v2.removeCollab(id, c.user_id); await Promise.all([list.reload(), assign.reload()]); }) }])} />
        </View>))}
      {!!accepted.length && <H>Bölüm atamaları</H>}
      {!!accepted.length && (chapters.data ?? []).map((ch) => (
        <View key={ch.id} style={{ borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 8 }}>
          <Text style={{ color: colors.ink, fontWeight: '600' }}>{ch.position}. {ch.title}</Text>
          {accepted.map((c) => {
            const on = !!assign.data?.some((a) => a.chapter_id === ch.id && a.user_id === c.user_id);
            return (
              <View key={c.user_id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: colors.sub }}>@{c.profiles?.username}{c.scope === 'all' ? ' (tümüne erişir)' : ''}</Text>
                <Switch value={on} onValueChange={(v) => guard(async () => { await v2.setAssignee(ch.id, c.user_id, v); await assign.reload(); })} />
              </View>);
          })}
        </View>))}
      <H>Katkılar</H>
      {!contrib.data?.length && <Text style={{ color: colors.sub }}>Henüz kayıtlı katkı yok.</Text>}
      {(contrib.data ?? []).map((c) => <Text key={c.user_id} style={{ color: colors.ink }}>@{c.username} · {c.chapters_edited} bölüm · {c.versions} sürüm</Text>)}
    </ScrollView>
  );
}
