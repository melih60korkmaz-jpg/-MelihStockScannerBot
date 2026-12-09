import React from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { Avatar, Button, ErrorState, Loading } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import * as soc from '../../src/lib/social';
import * as chat from '../../src/lib/chat';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

export default function Blocked() {
  const { userId } = useAuth();
  const q = useAsync(chat.myBlocked, []); const mu = useAsync(soc.myMuted, []);
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data) return <Loading />;
  return (
    <FlatList data={q.data} keyExtractor={(r) => r.user_id}
      ListFooterComponent={mu.data?.length ? <View><Text style={{ color: colors.ink, fontWeight: '700', padding: 14 }}>Sessize aldıkların</Text>{mu.data.map((r) => <View key={r.user_id} style={{ flexDirection: 'row', gap: 12, padding: 14, alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line }}><Avatar url={r.avatar_url} name={r.username} size={42} /><Text style={{ flex: 1, color: colors.ink, fontWeight: '600' }}>{r.display_name ?? r.username}</Text><Button kind="ghost" title="Sesi aç" onPress={async () => { try { await soc.unmuteUser(r.user_id); mu.reload(); } catch (e) { Alert.alert('Başarısız', friendly(e)); } }} /></View>)}</View> : undefined}
      ListEmptyComponent={<EmptyArt kind="chat" title="Kimseyi engellemedin" text="Engellediğin kişiler burada listelenir; istersen engeli buradan kaldırabilirsin." />}
      renderItem={({ item: r }) => (
        <View style={{ flexDirection: 'row', gap: 12, padding: 14, alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line }}>
          <Avatar url={r.avatar_url} name={r.username} size={42} />
          <Text style={{ flex: 1, color: colors.ink, fontWeight: '600' }}>{r.display_name ?? r.username}</Text>
          <Button kind="ghost" title="Engeli kaldır" onPress={() => Alert.alert('Engel kaldırılsın mı?', 'Bu kişi sana yeniden mesaj isteği gönderebilir.', [
            { text: 'Vazgeç', style: 'cancel' },
            { text: 'Kaldır', onPress: async () => { try { await chat.unblock(userId!, r.user_id); q.reload(); } catch (e) { Alert.alert('Başarısız', friendly(e)); } } }])} />
        </View>)} />
  );
}
