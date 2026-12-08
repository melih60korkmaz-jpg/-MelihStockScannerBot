import React, { useCallback } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, Cover, Empty, ErrorState, Loading } from '../../src/components/ui';
import * as a3 from '../../src/lib/api3';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

export default function BetaInbox() {
  const router = useRouter(); const inv = useAsync(a3.betaMyInvites, []);
  useFocusEffect(useCallback(() => { inv.reload(); }, [])); // eslint-disable-line
  if (inv.error) return <ErrorState message={inv.error} onRetry={inv.reload} />;
  if (inv.loading && !inv.data) return <Loading />;
  const answer = async (id: string, ok: boolean) => { try { await a3.betaAnswer(id, ok); await inv.reload(); } catch (e) { Alert.alert('Hata', friendly(e)); } };
  return (
    <FlatList data={inv.data ?? []} keyExtractor={(i) => i.id} contentContainerStyle={{ padding: 16, gap: 10 }}
      ListHeaderComponent={<Text style={{ color: colors.sub, lineHeight: 19, marginBottom: 6 }}>Yazarların taslaklarını okuman için gönderdiği davetler burada görünür. Okuduğun metin henüz yayımlanmamıştır; lütfen başkasıyla paylaşma.</Text>}
      ListEmptyComponent={<Empty text="Bekleyen ya da aktif beta daveti yok." />}
      renderItem={({ item: i }) => (
        <View style={{ flexDirection: 'row', gap: 12, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12 }}>
          <Cover url={i.cover_url} title={i.book_title} w={52} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>{i.book_title}</Text>
            <Text style={{ color: colors.sub, fontSize: 12 }}>@{i.author} · {dateTR(i.expires_at)} tarihine kadar{i.can_comment ? '' : ' · yalnızca okuma'}</Text>
            {i.status === 'invited' ? <View style={{ flexDirection: 'row', gap: 8 }}><Button style={{ flex: 1 }} title="Kabul et" onPress={() => answer(i.id, true)} /><Button style={{ flex: 1 }} kind="ghost" title="Reddet" onPress={() => answer(i.id, false)} /></View>
              : <Button title="Bölümleri aç" onPress={() => router.push({ pathname: '/beta/book/[id]', params: { id: i.book_id } })} />}
          </View>
        </View>)} />
  );
}
