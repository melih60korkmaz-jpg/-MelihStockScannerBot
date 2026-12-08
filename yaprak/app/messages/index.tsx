import React, { useCallback } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { Empty, ErrorState, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

export default function Inbox() {
  const router = useRouter();
  const box = useAsync(api.inbox, []);
  useFocusEffect(useCallback(() => { box.reload(); }, [])); // eslint-disable-line
  if (box.error) return <ErrorState message={box.error} onRetry={box.reload} />;
  if (!box.data) return <Loading />;
  return (
    <FlatList data={box.data} keyExtractor={(r) => r.other_id} ListEmptyComponent={<Empty text="Henüz mesajın yok. Bir kullanıcının profilinden “Mesaj gönder” ile sohbet başlatabilirsin." />}
      renderItem={({ item: r }) => (
        <Pressable onPress={() => router.push(`/messages/${r.other_id}`)} style={{ flexDirection: 'row', gap: 12, padding: 14, borderBottomWidth: 1, borderColor: colors.line, alignItems: 'center' }}>
          {r.avatar_url ? <Image source={{ uri: r.avatar_url }} style={{ width: 44, height: 44, borderRadius: 22 }} />
            : <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 18 }}>{r.username[0].toUpperCase()}</Text></View>}
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.ink, fontWeight: r.unread ? '800' : '600' }}>{r.display_name ?? r.username}</Text>
            <Text style={{ color: colors.sub }} numberOfLines={1}>{r.last_body}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: colors.sub, fontSize: 11 }}>{dateTR(r.last_at)}</Text>
            {r.unread > 0 && <Text style={{ color: '#fff', backgroundColor: colors.brand, borderRadius: 10, overflow: 'hidden', paddingHorizontal: 7, fontSize: 12, marginTop: 4 }}>{r.unread}</Text>}
          </View>
        </Pressable>)} />
  );
}
