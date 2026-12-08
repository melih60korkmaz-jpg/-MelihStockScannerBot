import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Button, Cover, Field, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

export default function BookForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { userId } = useAuth();
  const router = useRouter();
  const cats = useAsync(api.listCategories, []);
  const [f, setF] = useState({ title: '', description: '', category_id: null as number | null, subcategory_id: null as number | null, status: 'ongoing' as 'ongoing' | 'completed', visibility: 'draft' as 'draft' | 'published', mature: false, content_warning: '', cover_url: null as string | null });
  const [tags, setTags] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(!id);

  useEffect(() => {
    if (!id) return;
    Promise.all([api.getBook(id), api.getTags(id)]).then(([b, t]) => {
      setF({ title: b.title, description: b.description, category_id: b.category_id, subcategory_id: b.subcategory_id, status: b.status, visibility: b.visibility === 'removed' ? 'draft' : b.visibility, mature: b.mature, content_warning: b.content_warning ?? '', cover_url: b.cover_url });
      setTags(t.join(', ')); setReady(true);
    }).catch((e) => Alert.alert('Hata', friendly(e)));
  }, [id]);

  async function pickCover() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [2, 3], quality: 0.7 });
    if (r.canceled) return;
    setBusy(true);
    try { setF((p) => ({ ...p, cover_url: null })); const url = await api.uploadImage('covers', userId!, r.assets[0].uri); setF((p) => ({ ...p, cover_url: url })); }
    catch (e) { Alert.alert('Kapak yüklenemedi', friendly(e)); }
    setBusy(false);
  }
  async function save() {
    if (!f.title.trim()) return Alert.alert('Eksik bilgi', 'Kitap adı gerekli.');
    setBusy(true);
    try {
      const bookId = await api.saveBook(userId!, id ?? null, { ...f, title: f.title.trim() }, tags.split(','));
      router.replace({ pathname: '/write/chapters', params: { id: bookId } });
    } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); setBusy(false); }
  }
  async function remove() {
    Alert.alert('Kitap silinsin mi?', 'Tüm bölümler, yorumlar ve istatistikler kalıcı olarak silinir.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: async () => { try { await api.deleteBook(id!); router.replace('/(tabs)/write'); } catch (e) { Alert.alert('Hata', friendly(e)); } } },
    ]);
  }
  if (!ready) return <Loading />;
  const top = (cats.data ?? []).filter((c) => !c.parent_id);
  const subs = (cats.data ?? []).filter((c) => c.parent_id === f.category_id);
  const chip = (label: string, on: boolean, p: () => void) => (
    <Pressable key={label} onPress={p} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, marginRight: 8, marginBottom: 8, backgroundColor: on ? colors.brand : colors.card, borderWidth: 1, borderColor: on ? colors.brand : colors.line }}>
      <Text style={{ color: on ? '#fff' : colors.ink }}>{label}</Text></Pressable>
  );
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 16 }}>
          <Cover url={f.cover_url} title={f.title || 'Kapak'} w={120} h={174} />
          <View style={{ height: 8 }} /><Button kind="ghost" title="Kapak yükle" onPress={pickCover} disabled={busy} />
        </View>
        <Field label="Kitap adı" value={f.title} onChangeText={(t) => setF({ ...f, title: t })} maxLength={120} />
        <Field label="Açıklama" value={f.description} onChangeText={(t) => setF({ ...f, description: t })} multiline maxLength={4000} style={{ minHeight: 100, textAlignVertical: 'top' }} />
        <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 6 }}>Kategori</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{top.map((c) => chip(c.name, f.category_id === c.id, () => setF({ ...f, category_id: c.id, subcategory_id: null })))}</View>
        {subs.length > 0 && <><Text style={{ color: colors.sub, fontSize: 12, marginBottom: 6 }}>Alt tür</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{subs.map((c) => chip(c.name, f.subcategory_id === c.id, () => setF({ ...f, subcategory_id: f.subcategory_id === c.id ? null : c.id })))}</View></>}
        <Field label="Etiketler (virgülle ayırın, en fazla 10)" value={tags} onChangeText={setTags} autoCapitalize="none" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {chip('Devam ediyor', f.status === 'ongoing', () => setF({ ...f, status: 'ongoing' }))}{chip('Tamamlandı', f.status === 'completed', () => setF({ ...f, status: 'completed' }))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 8 }}>
          <Text style={{ color: colors.ink }}>18+ içerik</Text><Switch value={f.mature} onValueChange={(v) => setF({ ...f, mature: v })} />
        </View>
        {f.mature && <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 8 }}>18+ kitaplar yalnızca 18 yaşını beyan etmiş okurlara gösterilir; oturumsuz ve 18 yaş altı kullanıcılar bu kitabı göremez.</Text>}
        <Field label="Hassas içerik uyarısı (isteğe bağlı, örn. şiddet, ölüm, ağır dil)" value={f.content_warning} onChangeText={(t) => setF({ ...f, content_warning: t })} maxLength={200} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <Text style={{ color: colors.ink }}>Kitabı herkese yayımla</Text><Switch value={f.visibility === 'published'} onValueChange={(v) => setF({ ...f, visibility: v ? 'published' : 'draft' })} />
        </View>
        <Button title={busy ? 'Kaydediliyor…' : 'Kaydet'} onPress={save} disabled={busy} />
        {id && <><View style={{ height: 12 }} /><Button kind="danger" title="Kitabı sil" onPress={remove} /></>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
