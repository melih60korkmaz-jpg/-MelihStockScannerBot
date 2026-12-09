import React from 'react';
import { Alert } from 'react-native';
import { Button } from './ui';
import * as chat from '../lib/chat';
import { useAsync, friendly } from '../lib/useAsync';

export function FriendButton({ id }: { id: string }) {
  const st = useAsync(() => chat.friendState(id), [id]);
  const run = async (fn: () => Promise<unknown>) => { try { await fn(); await st.reload(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  const s = st.data; if (!s) return null;
  if (s === 'friends') return <Button kind="soft" title="Arkadaşsınız ✓" onPress={() => Alert.alert('Arkadaşlıktan çıkarılsın mı?', undefined, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Çıkar', style: 'destructive', onPress: () => run(() => chat.removeFriend(id)) }])} />;
  if (s === 'outgoing') return <Button kind="ghost" title="İstek gönderildi · geri çek" onPress={() => run(() => chat.removeFriend(id))} />;
  if (s === 'incoming') return <Button title="İsteği kabul et" onPress={() => run(() => chat.respondFriend(id, true))} />;
  return <Button kind="soft" title="Arkadaş ekle" disabled={s === 'declined'} onPress={() => run(() => chat.sendFriendRequest(id))} />;
}
