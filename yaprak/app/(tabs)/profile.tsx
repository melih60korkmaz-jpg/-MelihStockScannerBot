import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View, Pressable } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { Button, ErrorState, Field, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { supabase } from '../../src/lib/supabase';
import { colors } from '../../src/lib/theme';

export default function Profile() {
  const { userId } = useAuth();
  const router = useRouter();
  const me = useAsync(() => api.getProfile(userId!), [userId]);
  const counts = useAsync(() => api.followCounts(userId!), [userId]);
  const [name, setName] = useState(''); const [bio, setBio] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (me.data) { setName(me.data.display_name ?? ''); setBio(me.data.bio ?? ''); } }, [me.data]);

  async function save() {
    setBusy(true);
    try { await api.updateProfile(userId!, { display_name: name.trim() || null, bio }); await me.reload(); Alert.alert('Profil güncellendi'); } catch (e) { Alert.alert('Hata', friendly(e)); }
    setBusy(false);
  }
  async function pickAvatar() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
    if (r.canceled) return;
    setBusy(true);
    try { const url = await api.uploadImage('avatars', userId!, r.assets[0].uri); await api.updateProfile(userId!, { avatar_url: url }); await me.reload(); } catch (e) { Alert.alert('Yüklenemedi', friendly(e)); }
    setBusy(false);
  }
  if (me.error) return <ErrorState message={me.error} onRetry={me.reload} />;
  if (!me.data) return <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: 'center', marginBottom: 16 }}>
        <Pressable onPress={pickAvatar}>
          {me.data.avatar_url ? <Image source={{ uri: me.data.avatar_url }} style={{ width: 96, height: 96, borderRadius: 48 }} />
            : <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 36 }}>{me.data.username[0].toUpperCase()}</Text></View>}
        </Pressable>
        <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>Fotoğrafı değiştirmek için dokun</Text>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.ink, marginTop: 8 }}>@{me.data.username}</Text>
        <Text style={{ color: colors.sub }}>{counts.data?.followers ?? 0} takipçi · {counts.data?.following ?? 0} takip</Text>
      </View>
      <Field label="Görünen ad" value={name} onChangeText={setName} maxLength={50} />
      <Field label="Hakkımda" value={bio} onChangeText={setBio} multiline maxLength={500} style={{ minHeight: 90, textAlignVertical: 'top' }} />
      <Button title={busy ? 'Bekleyin…' : 'Profili kaydet'} onPress={save} disabled={busy} />
      <View style={{ height: 12 }} />
      <Button kind="ghost" title="Herkese açık profilim" onPress={() => router.push(`/user/${userId}`)} />
      <View style={{ height: 12 }} />
      <Button kind="ghost" title="Çıkış yap" onPress={() => supabase.auth.signOut()} />
    </ScrollView>
  );
}
