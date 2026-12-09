import { getAppReduceMotion, setAppReduceMotion } from '../../src/lib/motion';
import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, Share, Switch, Text, View, Pressable } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { BookRow } from '../../src/components/BookRow';
import { Avatar, Button, ErrorState, Field, H, Loading } from '../../src/components/ui';
import { DISPLAY } from '../../src/lib/fonts';
import { FadeIn, PressableScale } from '../../src/components/Motion';
import { Icon } from '../../src/components/Icon';
import * as api from '../../src/lib/api';
import * as a3 from '../../src/lib/api3';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { HighlightsRow } from '../../src/components/StoryTray';
import { useAuth } from '../../src/lib/auth';
import { t } from '../../src/lib/i18n';
import { supabase } from '../../src/lib/supabase';
import { disablePush, enablePush, savedPushToken, sendTestPush } from '../../src/lib/push';
import { colors } from '../../src/lib/theme';
import { useThemeMode } from '../../src/lib/themeContext';

export function BadgeGrid({ userId }: { userId: string }) {
  const all = useAsync(api.allBadges, []);
  const mine = useAsync(async () => { if (userId) await api.awardBadges(); return api.earnedBadges(userId); }, [userId]);
  if (!all.data || !mine.data) return null;
  return (
    <>
      <H>Rozetler</H>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 }}>
        {all.data.map((b, bi) => {
          const got = mine.data!.includes(b.key);
          return (
            <FadeIn key={b.key} delay={Math.min(bi, 9) * 40} style={{ width: '31%' }}><Pressable onPress={() => Alert.alert(b.name, `${b.description}${got ? '\n\nKazanıldı' : '\n\nHenüz kazanılmadı.'}`)}
              style={{ padding: 10, borderRadius: 12, backgroundColor: got ? colors.tint : colors.card, borderWidth: 1, borderColor: got ? colors.brand : colors.line, opacity: got ? 1 : 0.55, alignItems: 'center' }}>
              <Icon name={got ? (b.kind === 'writer' ? 'feather' : 'book') : 'lock'} size={24} color={got ? colors.brand : colors.sub} />
              <Text style={{ fontSize: 11, color: colors.ink, textAlign: 'center', marginTop: 2 }} numberOfLines={2}>{b.name}</Text>
            </Pressable></FadeIn>);
        })}
      </View>
    </>
  );
}

export default function Profile() {
  const { userId } = useAuth();
  const router = useRouter();
  const { mode, setMode } = useThemeMode();
  const me = useAsync(() => api.getProfile(userId!), [userId]);
  const pubBooks = useAsync(() => api.listBooks({ authorId: userId!, sort: 'new' }), [userId]);
  const age = useAsync(api.myAgeStatus, []);
  const [bd, setBd] = useState('');
  const myComments = useAsync(() => api.userComments(userId!), [userId]);
  const role = useAsync(() => api.myRole(userId!), [userId]);
  const [rm, setRm] = useState(getAppReduceMotion());
  const [pushOn, setPushOn] = useState(false);
  useEffect(() => { savedPushToken().then((t) => setPushOn(!!t)); }, []);
  const togglePush = async (v: boolean) => {
    try { if (v) { await enablePush(); setPushOn(true); } else { await disablePush(); setPushOn(false); } }
    catch (e) { setPushOn(!v); Alert.alert('Bildirimler', (e as Error).message); }
  };
  const testPush = async () => {
    try { const n = await sendTestPush(); Alert.alert('Bildirimler', n > 0 ? `Deneme bildirimi ${n} cihaza gönderildi.` : 'Kayıtlı cihaz yok.'); }
    catch (e) { Alert.alert('Bildirimler', (e as Error).message); }
  };
  const [name, setName] = useState(''); const [bio, setBio] = useState(''); const [goal, setGoal] = useState('0'); const [priv, setPriv] = useState(false); const [busy, setBusy] = useState(false);
  useEffect(() => { if (me.data) { setName(me.data.display_name ?? ''); setBio(me.data.bio ?? ''); setGoal(String(me.data.weekly_goal_minutes ?? 0)); setPriv(me.data.is_private); } }, [me.data]);

  async function save() {
    const g = parseInt(goal || '0', 10);
    if (isNaN(g) || g < 0 || g > 1680) return Alert.alert('Geçersiz hedef', 'Haftalık hedef 0 (kapalı) ile 1680 dakika arasında olmalı.');
    setBusy(true);
    try { await api.updateProfile(userId!, { display_name: name.trim() || null, bio, is_private: priv, weekly_goal_minutes: g }); await me.reload(); Alert.alert('Kaydedildi'); } catch (e) { Alert.alert('Hata', friendly(e)); }
    setBusy(false);
  }
  const [deleting, setDeleting] = useState(false);
  function confirmDelete() {
    Alert.alert('Hesabın silinsin mi?', 'Kitapların, bölümlerin, yorumların, mesajların, raflarının ve tüm verilerin kalıcı olarak silinir. Bu işlem geri alınamaz.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Hesabımı sil', style: 'destructive', onPress: async () => {
        setDeleting(true);
        try { await api.deleteAccount(userId!); await supabase.auth.signOut(); } catch (e) { Alert.alert('Hesap silinemedi', friendly(e)); }
        setDeleting(false);
      } },
    ]);
  }
  async function pickAvatar() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
    if (r.canceled) return;
    setBusy(true);
    try { const url = await api.uploadImage('avatars', userId!, r.assets[0].uri); await api.updateProfile(userId!, { avatar_url: url }); await me.reload(); } catch (e) { Alert.alert('Yüklenemedi', friendly(e)); }
    setBusy(false);
  }
  async function pickCover() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [16, 7], quality: 0.7 });
    if (r.canceled) return;
    setBusy(true);
    try { const url = await api.uploadImage('covers', userId!, r.assets[0].uri); await api.updateProfile(userId!, { cover_url: url }); await me.reload(); } catch (e) { Alert.alert('Yüklenemedi', friendly(e)); }
    setBusy(false);
  }
  const fq = useAsync(() => a3.featuredQuotes(userId!), [userId]); const [fqs, setFqs] = useState<string[]>(['', '', '']);
  useEffect(() => { if (fq.data) setFqs([0, 1, 2].map((i) => fq.data![i] ?? '')); }, [fq.data]);
  const saveFq = async () => { try { await a3.saveFeaturedQuotes(userId!, fqs); await fq.reload(); Alert.alert('Seçtiğin alıntılar kaydedildi'); } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); } };
  const setAccent = async (a: string | null) => { try { await api.updateProfile(userId!, { accent: a }); await me.reload(); } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); } };
  if (me.error) return <ErrorState message={me.error} onRetry={me.reload} />;
  if (!me.data) return <Loading />;
  const row = (l: string, to: string) => <PressableScale key={l} onPress={() => router.push(to as never)} accessibilityRole="button" accessibilityLabel={l} scaleTo={0.985} style={{ paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.line }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ color: colors.ink }}>{l}</Text><Text style={{ color: colors.sub, fontSize: 18 }}>›</Text></View></PressableScale>;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: 'center', margin: 16 }}>
        <Pressable onPress={pickAvatar} accessibilityRole="button" accessibilityLabel="Profil fotoğrafını değiştir">
          <Avatar url={me.data.avatar_url} name={me.data.username} size={100} />
        </Pressable>
        <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>Fotoğrafı değiştirmek için dokun</Text>
        <Text accessibilityRole="header" style={{ fontSize: 22, fontFamily: DISPLAY, color: colors.ink, marginTop: 10 }}>@{me.data.username}</Text>
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
          <Pressable onPress={() => router.push({ pathname: '/follows', params: { id: userId!, kind: 'followers' } })}><Text style={{ color: colors.sub }}><Text style={{ fontWeight: '800', color: colors.ink }}>{me.data.followers}</Text> takipçi</Text></Pressable>
          <Pressable onPress={() => router.push({ pathname: '/follows', params: { id: userId!, kind: 'following' } })}><Text style={{ color: colors.sub }}><Text style={{ fontWeight: '800', color: colors.ink }}>{me.data.following}</Text> takip</Text></Pressable>
        </View>
      </View>
      <View style={{ marginHorizontal: 16 }}>
        {row('Bildirim ayarları ve Rahatsız Etme', '/notification-settings')}{row('Seri ve okuma hedeflerim', '/goals')}{row('Yıllık okuma özetim', '/summary')}{row('Bahçem', `/garden/${userId}`)}{row('Alıntılarım', '/quotes')}{row('Okuma istatistiklerim', '/stats')}{row('Yarışmalar', '/contests')}{row('Yazarlık akademisi', '/academy')}{row('Kapak stüdyosu', '/cover-studio')}{row('Notlarım ve vurgularım', '/notes')}{row('Okuma kulüpleri', '/clubs')}{row('Yazar paneli', '/dashboard')}{(role.data === 'admin' || role.data === 'moderator') && row('Yönetim paneli', '/admin')}{(role.data === 'admin' || role.data === 'moderator') && row('Yarışma yönetimi', '/admin/contest')}{row('Herkese açık profilim', `/user/${userId}`)}
      </View>
      <HighlightsRow author={userId!} mine />
      <BadgeGrid userId={userId!} />
      <BookRow title="Yayımladığım kitaplar" state={pubBooks} />
      {!!myComments.data?.length && (<><H>Son yorumlarım</H><View style={{ paddingHorizontal: 16 }}>{myComments.data.slice(0, 5).map((c) => (
        <Pressable key={c.id} onPress={() => router.push(`/book/${c.book_id}`)} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}>
          <Text style={{ color: colors.sub, fontSize: 12 }}>“{c.books?.title ?? 'Kitap'}” kitabında</Text><Text style={{ color: colors.ink }} numberOfLines={2}>{c.body}</Text></Pressable>))}</View></>)}
      <H>Profil ve ayarlar</H>
      <View style={{ paddingHorizontal: 16 }}>
        <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 6 }}>Profil kapak görseli ve vurgu rengi (yazar sayfanda görünür)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10, alignItems: 'center' }}>
          <Button kind="ghost" title={(me.data as { cover_url?: string | null }).cover_url ? 'Kapağı değiştir' : 'Kapak görseli yükle'} onPress={pickCover} disabled={busy} />
          {Object.entries(a3.ACCENTS).map(([k, a]) => <Pressable key={k} onPress={() => setAccent(k)} accessibilityRole="button" accessibilityLabel={`Vurgu rengi ${a.name}`} accessibilityState={{ selected: (me.data as { accent?: string | null }).accent === k }}
            style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: a.color, borderWidth: (me.data as { accent?: string | null }).accent === k ? 3 : 0, borderColor: colors.ink }} />)}
        </View>
        <Field label="Görünen ad" value={name} onChangeText={setName} maxLength={50} />
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 8 }}>Portfolyo: seçtiğin alıntılar</Text>
        <Text style={{ color: colors.sub, fontSize: 12 }}>Kendi cümlelerinden en fazla 3 tanesi profilinde herkese görünür.</Text>
        {[0, 1, 2].map((i) => <Field key={i} label={`Alıntı ${i + 1}`} value={fqs[i]} onChangeText={(t) => setFqs((x) => x.map((v, j) => (j === i ? t : v)))} multiline maxLength={300} />)}
        <Button kind="ghost" title="Alıntıları kaydet" onPress={saveFq} />
        <Field label="Hakkımda" value={bio} onChangeText={setBio} multiline maxLength={500} style={{ minHeight: 80, textAlignVertical: 'top' }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <View style={{ flex: 1, paddingRight: 12 }}><Text style={{ color: colors.ink }}>Gizli hesap</Text><Text style={{ color: colors.sub, fontSize: 12 }}>Takip etmek için senin onayın gerekir. Gönderilerin, hikâyelerin, hakkımda yazın ve takip listelerin yalnızca takipçilerine görünür. Yayımladığın kitaplar herkese açık kalır.</Text></View>
          <Switch value={priv} onValueChange={setPriv} />
        </View>
        {priv && <Button kind="ghost" title="Takip istekleri" onPress={() => router.push('/follow-requests')} />}
        <Field label="Haftalık okuma hedefi (dakika, 0 = kapalı)" value={goal} onChangeText={setGoal} keyboardType="number-pad" />
        <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 6 }}>Görünüm</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
          {([['system', 'Sistem'], ['light', 'Açık'], ['dark', 'Koyu']] as const).map(([k, l]) => (
            <Pressable key={k} onPress={() => setMode(k)} style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16, backgroundColor: mode === k ? colors.brand : colors.card, borderWidth: 1, borderColor: mode === k ? colors.brand : colors.line }}><Text style={{ color: mode === k ? colors.onBrand : colors.ink }}>{l}</Text></Pressable>))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <View style={{ flex: 1, paddingRight: 12 }}><Text style={{ color: colors.ink }}>Animasyonları azalt</Text><Text style={{ color: colors.sub, fontSize: 12 }}>Geçiş ve efektleri en aza indirir. Telefonun “Hareketi azalt” ayarı açıksa zaten uygulanır.</Text></View>
          <Switch value={rm} onValueChange={(v) => { setRm(v); setAppReduceMotion(v); }} accessibilityLabel="Animasyonları azalt" />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <View style={{ flex: 1, paddingRight: 12 }}><Text style={{ color: colors.ink }}>Anlık bildirimler</Text><Text style={{ color: colors.sub, fontSize: 12 }}>Yeni takipçi, yorum ve beta daveti telefonuna bildirim olarak gelir.</Text></View>
          <Switch value={pushOn} onValueChange={togglePush} accessibilityLabel="Anlık bildirimler" />
        </View>
        {pushOn && <Button kind="ghost" title="Deneme bildirimi gönder" onPress={testPush} />}
        <View style={{ height: 8 }} />
        <Button title={busy ? 'Bekleyin…' : 'Kaydet'} onPress={save} disabled={busy} />
        <View style={{ height: 12 }} /><Button kind="ghost" title="Çıkış yap" onPress={() => supabase.auth.signOut()} />
        {age.data && !age.data.has_birth_date && (
          <View style={{ marginHorizontal: 16, marginTop: 16, padding: 12, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, gap: 8 }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>Yaş doğrulama</Text>
            <Text style={{ color: colors.sub, fontSize: 12 }}>Hesabında doğum tarihi yok; bu yüzden 18+ içerikler gizli. Doğum tarihini bir kez girebilirsin; sonradan değiştirilemez.</Text>
            <Field label="Doğum tarihi (YYYY-AA-GG)" value={bd} onChangeText={setBd} placeholder="2000-01-31" />
            <Button title="Kaydet" disabled={!/^\d{4}-\d{2}-\d{2}$/.test(bd)} onPress={async () => { try { await api.setBirthDate(bd); await age.reload(); Alert.alert('Kaydedildi'); } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); } }} />
          </View>)}
        <View style={{ marginTop: 20 }}>{row('Gizlilik Politikası', '/legal/privacy')}{row('Kullanım Koşulları', '/legal/terms')}</View>
        <View style={{ height: 16 }} />
        <Button kind="soft" title={t('profile.export')} onPress={async () => { try { const data = await api.exportMyData(); await Share.share({ message: data, title: t('profile.export.title') }); } catch (e) { Alert.alert(t('profile.export.fail'), friendly(e)); } }} />
        <View style={{ height: 8 }} />
        <Button kind="ghost" title={deleting ? 'Siliniyor…' : 'Hesabımı sil'} disabled={deleting} onPress={confirmDelete} />
        {role.data && role.data !== 'user' && <Text style={{ color: colors.sub, fontSize: 12, marginTop: 12 }}>Hesap yetkisi: {role.data}</Text>}
      </View>
    </ScrollView>
  );
}
