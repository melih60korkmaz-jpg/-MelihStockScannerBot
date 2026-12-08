import React, { useCallback } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Avatar, ErrorState } from '../../src/components/ui';
import { EmptyArt } from '../../src/components/Illustrations';
import { FadeIn, ListSkeleton, PressableScale } from '../../src/components/Motion';
import * as api from '../../src/lib/api';
import { useAsync } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';
import { dateTR } from '../../src/lib/format';

export default function Inbox() {
  const router = useRouter();
  const box = useAsync(api.inbox, []);
  useFocusEffect(useCallback(() => { box.reload(); }, [])); // eslint-disable-line
  if (box.error) return <ErrorState message={box.error} onRetry={box.reload} />;
  if (!box.data) return <ListSkeleton />;
  return (
    <FlatList data={box.data} keyExtractor={(r) => r.other_id} ListEmptyComponent={<EmptyArt kind="chat" title="Henüz mesajın yok" text="Bir kullanıcının profilinden “Mesaj gönder” ile sohbet başlatabilirsin." />}
      renderItem={({ item: r }) => (
        <FadeIn><PressableScale onPress={() => router.push(`/messages/${r.other_id}`)} accessibilityRole="button" accessibilityLabel={`${r.display_name ?? r.username} ile sohbet${r.unread ? `, ${r.unread} okunmamış` : ''}`} scaleTo={0.985} style={{ flexDirection: 'row', gap: 12, padding: 14, borderBottomWidth: 1, borderColor: colors.line, alignItems: 'center' }}>
          <Avatar url={r.avatar_url} name={r.username} size={46} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.ink, fontWeight: r.unread ? '800' : '600' }}>{r.display_name ?? r.username}</Text>
            <Text style={{ color: colors.sub }} numberOfLines={1}>{r.last_body}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: colors.sub, fontSize: 11 }}>{dateTR(r.last_at)}</Text>
            {r.unread > 0 && <Text style={{ color: colors.onBrand, backgroundColor: colors.brand, borderRadius: 10, overflow: 'hidden', paddingHorizontal: 7, fontSize: 12, marginTop: 4 }}>{r.unread}</Text>}
          </View>
        </PressableScale></FadeIn>)} />
  );
}
