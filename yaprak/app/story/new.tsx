import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Button } from '../../src/components/ui';
import { toast } from '../../src/components/kit';
import * as st from '../../src/lib/stories';
import { useAuth } from '../../src/lib/auth';
import { friendly } from '../../src/lib/useAsync';
import { colors, rounds } from '../../src/lib/theme';

/** Hikâye oluştur: yazı (renkli zemin) veya fotoğraf. Kitle seçilir; konum yalnızca serbest metindir (GPS yok). */
export default function NewStory() {
  const router = useRouter(); const { userId } = useAuth();
  const [mode, setMode] = useState<'text' | 'image'>('text');
  const [body, setBody] = useState(''); const [bg, setBg] = useState<st.StoryBg>('plum'); const [uri, setUri] = useState<string | null>(null);
  const [place, setPlace] = useState(''); const [aud, setAud] = useState<st.Audience>('followers'); const [busy, setBusy] = useState(false);
  const can = mode === 'text' ? body.trim().length > 0 : !!uri;
  const publish = async () => {
    if (busy || !can) return; setBusy(true);
    try {
      const media = mode === 'image' ? await st.uploadStoryImage(userId!, uri!) : undefined;
      await st.createStory({ kind: mode, body: body.trim(), bg: mode === 'text' ? bg : undefined, media, place: place.trim() || undefined, audience: aud });
      toast('Hikâyen paylaşıldı — 24 saat görünür'); router.back();
    } catch (e) { Alert.alert('Paylaşılamadı', friendly(e)); } finally { setBusy(false); }
  };
  const pick = async () => { try { const u = await st.pickStoryImage(); if (u) setUri(u); } catch (e) { Alert.alert('Fotoğraf seçilemedi', friendly(e)); } };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {([['text', 'Yazı'], ['image', 'Fotoğraf']] as const).map(([k, l]) => <Pressable key={k} onPress={() => setMode(k)} accessibilityRole="tab" accessibilityState={{ selected: mode === k }} style={{ minHeight: 36, paddingHorizontal: 16, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: mode === k ? colors.brand : colors.lavenderTint }}><Text style={{ color: mode === k ? colors.onBrand : colors.ink, fontWeight: '600' }}>{l}</Text></Pressable>)}
        </View>
        <View style={{ height: 300, borderRadius: 18, overflow: 'hidden', backgroundColor: st.STORY_BG[mode === 'text' ? bg : 'night'][0], justifyContent: 'center', padding: 20 }}>
          {mode === 'image' && (uri ? <Image source={{ uri }} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} contentFit="cover" /> : <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel="Fotoğraf seç" style={{ alignItems: 'center' }}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>Fotoğraf seç</Text></Pressable>)}
          <TextInput value={body} onChangeText={setBody} maxLength={300} multiline placeholder={mode === 'text' ? 'Aklından geçeni yaz…' : 'İsteğe bağlı başlık'} placeholderTextColor="#FFFB" accessibilityLabel="Hikâye metni"
            style={{ color: mode === 'text' && bg === 'sand' ? '#2B2B2B' : '#fff', fontSize: 22, fontWeight: '700', textAlign: 'center', textShadowColor: mode === 'image' ? '#000A' : 'transparent', textShadowRadius: 6 }} />
        </View>
        {mode === 'text' && <View style={{ flexDirection: 'row', gap: 10 }}>{st.BG_KEYS.map((k) => <Pressable key={k} onPress={() => setBg(k)} accessibilityRole="button" accessibilityLabel={`Zemin ${k}`} accessibilityState={{ selected: bg === k }} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: st.STORY_BG[k][0], borderWidth: bg === k ? 3 : 1, borderColor: bg === k ? colors.brand : colors.line }} />)}</View>}
        {mode === 'image' && !!uri && <Button kind="ghost" title="Başka fotoğraf seç" onPress={pick} />}
        <Text style={{ color: colors.sub, fontSize: 12 }}>{body.length}/300</Text>
        <TextInput value={place} onChangeText={setPlace} maxLength={60} placeholder="Yer adı (isteğe bağlı) — örn. Kadıköy sahili" placeholderTextColor={colors.sub} accessibilityLabel="Yer adı"
          style={{ minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, color: colors.ink }} />
        <Text style={{ color: colors.sub, fontSize: 12, marginTop: -8 }}>Konum paylaşılmaz; yazdığın yer adı yalnızca metin olarak görünür.</Text>
        <Text style={{ fontWeight: '700', color: colors.ink }}>Kimler görebilir?</Text>
        {st.AUDIENCES.map((a) => <Pressable key={a.v} onPress={() => setAud(a.v)} accessibilityRole="radio" accessibilityState={{ selected: aud === a.v }} style={{ padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: aud === a.v ? colors.brand : colors.line }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{a.label}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>{a.hint}</Text></Pressable>)}
        <Button title={busy ? 'Paylaşılıyor…' : 'Hikâyeyi paylaş'} onPress={publish} disabled={!can || busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
