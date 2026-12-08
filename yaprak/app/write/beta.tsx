import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, Switch, Text, View, Pressable } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Button, Empty, ErrorState, Field, H, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as a3 from '../../src/lib/api3';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

const chip = (on: boolean) => ({ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: on ? colors.brand : colors.line, backgroundColor: on ? colors.brand : colors.card } as const);
const ST = { invited: 'Davet bekliyor', accepted: 'Kabul etti', declined: 'Reddetti', revoked: 'İptal edildi' } as const;

/** Beta okuyucular: seçtiğin kişilere taslağı (tümünü ya da seçili bölümleri) süreli olarak okut, notlarını yönet. */
export default function Beta() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { userId } = useAuth();
  const book = useAsync(() => api.getBook(id), [id]);
  const inv = useAsync(() => a3.betaInvites(id), [id]);
  const notes = useAsync(() => a3.betaNotes(id), [id]);
  const chaps = useAsync(() => api.listChapters(id, false), [id]);
  const [name, setName] = useState(''); const [scope, setScope] = useState<'all' | 'chapters'>('all'); const [sel, setSel] = useState<string[]>([]);
  const [days, setDays] = useState(14); const [canC, setCanC] = useState(true); const [busy, setBusy] = useState(false);
  useFocusEffect(useCallback(() => { inv.reload(); notes.reload(); chaps.reload(); }, [])); // eslint-disable-line
  if (book.loading && !book.data) return <Loading />;
  if (!book.data || book.data.author_id !== userId) return <ErrorState message="Beta okuyucuları yalnızca kitabın sahibi yönetir." />;
  if (inv.error) return <ErrorState message={inv.error} onRetry={inv.reload} />;
  if (inv.loading && !inv.data) return <Loading />;
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  const title = (cid: string) => (chaps.data ?? []).find((c) => c.id === cid)?.title ?? 'Bölüm';
  async function invite() { setBusy(true); await guard(async () => { await a3.betaInvite(id, name, { scope, chapter_ids: sel, days, can_comment: canC }); setName(''); setSel([]); await inv.reload(); }); setBusy(false); }
  // Kabul edilen öneriyi metne uygula: alıntı bölümde aynen varsa ilk geçişi değiştirir; sürüm geçmişi eski hâli saklar
  async function apply(n: a3.BetaNote) {
    await guard(async () => {
      const c = await api.getChapter(n.chapter_id);
      if (!n.quote || !n.suggested_text || !c.content.includes(n.quote)) throw new Error('Alıntı bölümde aynen bulunamadı (metin değişmiş olabilir). Öneriyi elle uygula.');
      await api.saveChapter(n.chapter_id, { content: c.content.replace(n.quote, n.suggested_text) }, c.updated_at);
      await a3.betaResolve(n.id, 'accepted'); await notes.reload(); Alert.alert('Uygulandı', 'Eski metin sürüm geçmişinde duruyor.');
    });
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: colors.sub, lineHeight: 19 }}>Yayımlamadan önce kitabını seçtiğin kişilere okut. Davet ettiklerin yalnızca izin verdiğin bölümleri, belirlediğin süre boyunca okuyabilir; taslağın başka kimseye açılmaz. Erişimi istediğin an iptal edebilirsin.</Text>
      <H>Davet et</H>
      <Field label="Kullanıcı adı" value={name} onChangeText={setName} autoCapitalize="none" />
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        <Pressable onPress={() => setScope('all')} style={chip(scope === 'all')}><Text style={{ color: scope === 'all' ? colors.onBrand : colors.ink }}>Tüm bölümler</Text></Pressable>
        <Pressable onPress={() => setScope('chapters')} style={chip(scope === 'chapters')}><Text style={{ color: scope === 'chapters' ? colors.onBrand : colors.ink }}>Seçili bölümler</Text></Pressable>
      </View>
      {scope === 'chapters' && <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>{(chaps.data ?? []).map((c) => { const on = sel.includes(c.id); return <Pressable key={c.id} onPress={() => setSel(on ? sel.filter((x) => x !== c.id) : [...sel, c.id])} style={chip(on)}><Text style={{ color: on ? colors.onBrand : colors.ink }}>{c.position}. {c.title}</Text></Pressable>; })}</View>}
      <Text style={{ color: colors.sub, fontSize: 13 }}>Erişim süresi</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>{[7, 14, 30, 60].map((n) => <Pressable key={n} onPress={() => setDays(n)} style={chip(days === n)}><Text style={{ color: days === n ? colors.onBrand : colors.ink }}>{n} gün</Text></Pressable>)}</View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Switch value={canC} onValueChange={setCanC} /><Text style={{ color: colors.ink, flex: 1 }}>Yorum ve öneri bırakabilsin</Text></View>
      <Button title={busy ? 'Davet ediliyor…' : 'Davet et'} disabled={!name.trim() || busy} onPress={invite} />
      <H>Davetliler</H>
      {!(inv.data ?? []).length && <Empty text="Henüz davet yok." />}
      {(inv.data ?? []).map((i) => (
        <View key={i.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 4 }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>@{i.profiles?.username ?? '?'} · {ST[i.status]}</Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{i.scope === 'all' ? 'Tüm bölümler' : `${i.chapter_ids.length} bölüm`} · {new Date(i.expires_at) < new Date() ? 'süresi doldu' : `${dateTR(i.expires_at)} tarihine kadar`}{i.can_comment ? '' : ' · yalnızca okuma'}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(i.status === 'invited' || i.status === 'accepted') && <Button kind="ghost" title="Erişimi iptal et" onPress={() => guard(async () => { await a3.betaRevoke(i.id); await inv.reload(); })} />}
            <Button kind="ghost" title="Listeden kaldır" onPress={() => guard(async () => { await a3.betaRemove(i.id); await inv.reload(); })} />
          </View>
        </View>))}
      <H>Gelen notlar ve öneriler</H>
      {!(notes.data ?? []).length && <Empty text="Henüz not yok." />}
      {(notes.data ?? []).map((n) => (
        <View key={n.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 5, borderLeftWidth: 4, borderLeftColor: n.status === 'open' ? colors.accent : n.status === 'accepted' ? colors.brand : colors.line }}>
          <Text style={{ color: colors.sub, fontSize: 12 }}>@{n.profiles?.username ?? '?'} · {title(n.chapter_id)} · {n.kind === 'suggestion' ? 'Öneri' : 'Yorum'} · {n.status === 'open' ? 'açık' : n.status === 'accepted' ? 'kabul edildi' : 'reddedildi'}</Text>
          {!!n.quote && <Text style={{ color: colors.sub, fontStyle: 'italic' }} numberOfLines={3}>“{n.quote}”</Text>}
          <Text style={{ color: colors.ink }}>{n.body}</Text>
          {!!n.suggested_text && <Text style={{ color: colors.brand }}>Önerilen: {n.suggested_text}</Text>}
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {n.status === 'open' && !!n.suggested_text && !!n.quote && <Button title="Kabul et ve uygula" onPress={() => apply(n)} />}
            {n.status === 'open' && <Button kind="ghost" title={n.kind === 'suggestion' ? 'Kabul et (elle uygularım)' : 'Okundu'} onPress={() => guard(async () => { await a3.betaResolve(n.id, 'accepted'); await notes.reload(); })} />}
            {n.status === 'open' && <Button kind="ghost" title="Reddet" onPress={() => guard(async () => { await a3.betaResolve(n.id, 'rejected'); await notes.reload(); })} />}
            {n.status !== 'open' && <Button kind="ghost" title="Yeniden aç" onPress={() => guard(async () => { await a3.betaResolve(n.id, 'open'); await notes.reload(); })} />}
          </View>
        </View>))}
    </ScrollView>
  );
}
