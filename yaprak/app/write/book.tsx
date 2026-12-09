import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Button, Cover, Field, Loading } from '../../src/components/ui';
import { AppealPanel } from '../../src/components/AppealPanel';
import * as api from '../../src/lib/api';
import * as a3 from '../../src/lib/api3';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

export default function BookForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { userId } = useAuth();
  const router = useRouter();
  const cats = useAsync(api.listCategories, []);
  const [f, setF] = useState({ title: '', description: '', category_id: null as number | null, subcategory_id: null as number | null, status: 'ongoing' as 'ongoing' | 'completed', visibility: 'draft' as 'draft' | 'published', mature: false, age_rating: 'all' as 'all' | '13' | '16' | '18', content_tags: [] as string[], content_warning: '', cover_url: null as string | null, long_description: '', language: 'tr', series_id: null as string | null, series_order: null as number | null });
  const series = useAsync(() => a3.mySeries(userId!), [userId]);
  const [tags, setTags] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(!id);
  const [removed, setRemoved] = useState(false);

  useEffect(() => {
    if (!id) return;
    Promise.all([api.getBook(id), api.getTags(id)]).then(([b, t]) => {
      setF({ title: b.title, description: b.description, category_id: b.category_id, subcategory_id: b.subcategory_id, status: b.status, visibility: b.visibility === 'removed' ? 'draft' : b.visibility, mature: b.mature, age_rating: b.age_rating ?? (b.mature ? '18' : 'all'), content_tags: b.content_tags ?? [], content_warning: b.content_warning ?? '', cover_url: b.cover_url, long_description: b.long_description ?? '', language: b.language ?? 'tr', series_id: b.series_id ?? null, series_order: b.series_order ?? null });
      setRemoved(b.visibility === 'removed'); setTags(t.join(', ')); setReady(true);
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
    Alert.alert('Kitap silinsin mi?', 'Kitap ve bölümleri 30 gün boyunca Çöp kutusunda saklanır, geri getirebilirsin. Yorumlar, beğeniler ve istatistikler geri gelmez; kitap taslak olarak döner.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: async () => { try { await api.deleteBook(id!); router.replace('/(tabs)/write'); } catch (e) { Alert.alert('Hata', friendly(e)); } } },
    ]);
  }
  if (!ready) return <Loading />;
  const top = (cats.data ?? []).filter((c) => !c.parent_id);
  const subs = (cats.data ?? []).filter((c) => c.parent_id === f.category_id);
  const chip = (label: string, on: boolean, p: () => void) => (
    <Pressable key={label} onPress={p} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, marginRight: 8, marginBottom: 8, backgroundColor: on ? colors.brand : colors.card, borderWidth: 1, borderColor: on ? colors.brand : colors.line }}>
      <Text style={{ color: on ? colors.onBrand : colors.ink }}>{label}</Text></Pressable>
  );
  if (id && ready && removed) return <AppealPanel bookId={id} title={f.title} onRestored={() => router.back()} />;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 16 }}>
          <Cover url={f.cover_url} title={f.title || 'Kapak'} w={120} h={174} />
          <View style={{ height: 8 }} /><Button kind="ghost" title="Kapak yükle" onPress={pickCover} disabled={busy} />
        </View>
        <Field label="Kitap adı" value={f.title} onChangeText={(t) => setF({ ...f, title: t })} maxLength={120} />
        <Field label="Açıklama" value={f.description} onChangeText={(t) => setF({ ...f, description: t })} multiline maxLength={5000} style={{ minHeight: 100, textAlignVertical: 'top' }} />
        <Field label="Uzun tanıtım yazısı (isteğe bağlı, kitap sayfasında “Kitap hakkında” olarak görünür)" value={f.long_description} onChangeText={(t) => setF({ ...f, long_description: t })} multiline maxLength={10000} style={{ minHeight: 120, textAlignVertical: 'top' }} />
        <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 6 }}>Kitap dili</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{[['tr', 'Türkçe'], ['en', 'English'], ['de', 'Deutsch'], ['fr', 'Français'], ['ar', 'العربية'], ['az', 'Azərbaycanca']].map(([c, n]) => chip(n, f.language === c, () => setF({ ...f, language: c })))}</View>
        <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 6 }}>Kitap serisi</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
          {chip('Seri yok', !f.series_id, () => setF({ ...f, series_id: null, series_order: null }))}
          {(series.data ?? []).map((s) => chip(s.title, f.series_id === s.id, () => setF({ ...f, series_id: s.id, series_order: f.series_order ?? 1 })))}
          <Pressable onPress={() => router.push('/write/series')} accessibilityRole="button" style={{ marginBottom: 8 }}><Text style={{ color: colors.brand }}>+ Seri oluştur / yönet</Text></Pressable>
        </View>
        {!!f.series_id && <Field label="Serideki sırası (1, 2, 3…)" value={f.series_order ? String(f.series_order) : ''} keyboardType="number-pad" maxLength={2} onChangeText={(t) => setF({ ...f, series_order: t ? Math.max(1, Math.min(99, Number(t.replace(/\D/g, '')) || 1)) : null })} />}
        <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 6 }}>Kategori</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{top.map((c) => chip(c.name, f.category_id === c.id, () => setF({ ...f, category_id: c.id, subcategory_id: null })))}</View>
        {subs.length > 0 && <><Text style={{ color: colors.sub, fontSize: 12, marginBottom: 6 }}>Alt tür</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{subs.map((c) => chip(c.name, f.subcategory_id === c.id, () => setF({ ...f, subcategory_id: f.subcategory_id === c.id ? null : c.id })))}</View></>}
        <Field label="Etiketler (virgülle ayırın, en fazla 10)" value={tags} onChangeText={setTags} autoCapitalize="none" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {chip('Devam ediyor', f.status === 'ongoing', () => setF({ ...f, status: 'ongoing' }))}{chip('Tamamlandı', f.status === 'completed', () => setF({ ...f, status: 'completed' }))}
        </View>
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 8 }}>Yaş derecesi</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{api.AGE_RATINGS.map((a) => chip(a.label, f.age_rating === a.v, () => setF({ ...f, age_rating: a.v, mature: a.v === '18' })))}</View>
        <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 8 }}>{f.age_rating === 'all' ? 'Her yaştan okur görebilir.' : `${f.age_rating}+ kitaplar yalnızca doğum tarihini beyan etmiş ve bu yaşa ulaşmış okurlara gösterilir; oturumsuz ve yaşı yetmeyen kullanıcılar kitabı göremez. Kural sunucuda uygulanır.`}</Text>
        <Text style={{ color: colors.ink, fontWeight: '700' }}>İçerik uyarıları</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{Object.entries(api.CONTENT_TAGS).map(([k, l]) => chip(l, f.content_tags.includes(k), () => setF({ ...f, content_tags: f.content_tags.includes(k) ? f.content_tags.filter((x) => x !== k) : f.content_tags.length < 8 ? [...f.content_tags, k] : f.content_tags })))}</View>
        <Field label="Hassas içerik uyarısı (isteğe bağlı, örn. şiddet, ölüm, ağır dil)" value={f.content_warning} onChangeText={(t) => setF({ ...f, content_warning: t })} maxLength={200} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <View style={{ flex: 1, paddingRight: 8 }}><Text style={{ color: colors.ink }}>Kitabı herkese yayımla</Text><Text style={{ color: colors.sub, fontSize: 12 }}>{f.visibility === 'published' ? 'Kapatırsan kitap geçici olarak yayından kalkar; verilerin silinmez.' : 'Şu an özel taslak: yalnızca sen görürsün.'}</Text></View><Switch value={f.visibility === 'published'} onValueChange={(v) => setF({ ...f, visibility: v ? 'published' : 'draft' })} />
        </View>
        <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 10, lineHeight: 17 }}>Sayfiye, yayımladığın eserin hukuki sahipliğini veya telif tescilini garanti etmez. Yalnızca kendi özgün eserlerini veya kullanım iznin olan içerikleri yayımla; başkalarının bildirimleri yönetici tarafından incelenir.</Text>
        <Button title={busy ? 'Kaydediliyor…' : 'Kaydet'} onPress={save} disabled={busy} />
        {id && <><View style={{ height: 12 }} /><Button kind="danger" title="Kitabı sil" onPress={remove} /></>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
