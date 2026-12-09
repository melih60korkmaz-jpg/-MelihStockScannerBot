import React, { useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorState, Loading } from '../../src/components/ui';
import { PRESETS, TEMPLATES, QuoteCard, ViewRef, exportAndShare, exportFile } from '../../src/components/Cards';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import * as st from '../../src/lib/stories';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';

const MAX = 300;
const chip = (on: boolean) => ({ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16, backgroundColor: on ? colors.brand : colors.card, borderWidth: 1, borderColor: on ? colors.brand : colors.line } as const);

/** Alıntı Paylaşım Stüdyosu: seçilen metin (en fazla 300 karakter) kart olarak düzenlenir, görsel olarak dışa aktarılır, kaynağı korunur. */
export default function QuoteStudio() {
  const { bookId, chapterId, text: initial } = useLocalSearchParams<{ bookId: string; chapterId: string; text: string }>();
  const { userId } = useAuth(); const router = useRouter(); const { width } = useWindowDimensions();
  const book = useAsync(() => api.getBook(bookId), [bookId]);
  const [text, setText] = useState((initial ?? '').slice(0, MAX));
  const [style, setStyle] = useState<v2.QuoteStyle>({ bg: 'orman', tpl: 'klasik' });
  const [story, setStory] = useState(false); const [aud, setAud] = useState<st.Audience>('followers');
  const [isPublic, setPublic] = useState(true);
  const [busy, run] = useBusy();
  const ref = useRef<ViewRef>(null);
  if (book.error) return <ErrorState message={book.error} onRetry={book.reload} />;
  if (!book.data) return <Loading />;
  const b = book.data; const author = b.profiles?.username ?? '';
  const cw = Math.min(width - 32, story ? 300 : 380);
  const valid = text.trim().length >= 3 && text.length <= MAX;
  const link = `sayfiye://read/${chapterId}`;

  const save = async () => v2.createQuote(userId!, bookId, chapterId, text, style, isPublic);
  const doShare = () => run(async () => {
    try { await save(); await exportAndShare(ref, { message: `“${text.trim()}”\n— ${b.title}, @${author}\n${link}` }); router.back(); }
    catch (e) { Alert.alert('Paylaşılamadı', friendly(e)); }
  });
  const doStory = () => run(async () => {
    try {
      const uri = await exportFile(ref, 1080); const path = await st.uploadStoryImage(userId!, uri);
      await save(); await st.createStory({ kind: 'image', body: '', media: path, audience: aud });
      Alert.alert('Hikâyende', 'Alıntın 24 saat boyunca hikâyende görünecek.'); router.back();
    } catch (e) { Alert.alert('Hikâyede paylaşılamadı', friendly(e)); }
  });
  const doPost = () => run(async () => {
    try { const id = await save(); await v2.createPost(userId!, { kind: 'quote', quote_id: id, body: text.trim().slice(0, 200) }); Alert.alert('Paylaşıldı', 'Alıntın akışında takipçilerine görünecek.'); router.back(); }
    catch (e) { Alert.alert('Paylaşılamadı', friendly(e)); }
  });
  const doSave = () => run(async () => { try { await save(); Alert.alert('Kaydedildi', 'Alıntın profilindeki “Alıntılarım” bölümünde.'); router.back(); } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); } });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center' }}><QuoteCard ref={ref} text={text.trim()} style={style} book={b.title} author={author} w={cw} ratio={story ? 16 / 9 : 1.25} /></View>
        <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center', marginTop: 12 }}>
          {([[false, 'Kare kart'], [true, 'Hikâye boyu']] as const).map(([v, l]) => <Pressable key={l} onPress={() => setStory(v)} accessibilityRole="button" accessibilityState={{ selected: story === v }} style={chip(story === v)}><Text style={{ color: story === v ? colors.onBrand : colors.ink }}>{l}</Text></Pressable>)}
        </View>
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 16, marginBottom: 8 }}>Şablon</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {TEMPLATES.map((t) => <Pressable key={t.key} onPress={() => setStyle({ ...style, tpl: t.key })} accessibilityRole="button" accessibilityLabel={`${t.name} şablonu`} accessibilityState={{ selected: style.tpl === t.key }} style={{ alignItems: 'center' }}>
            <View style={{ borderWidth: style.tpl === t.key ? 3 : 1, borderColor: style.tpl === t.key ? colors.accent : colors.line, borderRadius: 14 }}><QuoteCard text={(text.trim() || 'Alıntı').slice(0, 40)} style={{ ...style, tpl: t.key }} book={b.title} author={author} w={84} ratio={1.25} /></View>
            <Text style={{ fontSize: 11, color: colors.sub, marginTop: 3 }}>{t.name}</Text></Pressable>)}
        </ScrollView>
        <Text style={{ color: colors.sub, fontSize: 12, marginTop: 14, marginBottom: 4 }}>Alıntı metni · {text.length}/{MAX}</Text>
        <TextInput value={text} onChangeText={(t) => setText(t.slice(0, MAX))} multiline accessibilityLabel="Alıntı metni" style={{ minHeight: 90, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line, padding: 10, color: colors.ink, textAlignVertical: 'top' }} />
        <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>Alıntı kitaptaki metinle aynı olmalı; yalnızca başından/sonundan kısaltabilirsin. Telif için en fazla {MAX} karakter paylaşılır.</Text>
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 16, marginBottom: 8 }}>Arka plan</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PRESETS.map((p) => <Pressable key={p.key} onPress={() => setStyle({ ...style, bg: p.key })} accessibilityRole="button" accessibilityLabel={p.name} style={{ alignItems: 'center' }}>
            <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: p.c1, borderWidth: style.bg === p.key ? 3 : 1, borderColor: style.bg === p.key ? colors.accent : colors.line, overflow: 'hidden' }}><View style={{ position: 'absolute', right: 0, bottom: 0, width: 30, height: 30, backgroundColor: p.c2 }} /></View>
            <Text style={{ fontSize: 10, color: colors.sub, marginTop: 2 }}>{p.name}</Text></Pressable>)}
        </View>
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 16, marginBottom: 8 }}>Yazı tipi</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{([[undefined, 'Şablon'], ['serif', 'Serif'], ['italic', 'İtalik'], ['sans', 'Sade']] as const).map(([k, l]) => <Pressable key={k} onPress={() => setStyle({ ...style, font: k })} style={chip(style.font === k)}><Text style={{ color: style.font === k ? colors.onBrand : colors.ink }}>{l}</Text></Pressable>)}</View>
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 16, marginBottom: 8 }}>Hizalama</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{([[undefined, 'Şablon'], ['left', 'Sola'], ['center', 'Ortala'], ['right', 'Sağa']] as const).map(([k, l]) => <Pressable key={k} onPress={() => setStyle({ ...style, align: k })} style={chip(style.align === k)}><Text style={{ color: style.align === k ? colors.onBrand : colors.ink }}>{l}</Text></Pressable>)}</View>
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 16, marginBottom: 8 }}>Renk</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[undefined, '#FFFCF7', '#30251F', '#EDE0D0'].map((c) => <Pressable key={c ?? 'auto'} onPress={() => setStyle({ ...style, color: c })} accessibilityRole="button" accessibilityLabel={c ? `Yazı rengi ${c}` : 'Otomatik renk'}
            style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c ?? colors.tint, borderWidth: style.color === c ? 3 : 1, borderColor: style.color === c ? colors.accent : colors.line, alignItems: 'center', justifyContent: 'center' }}>{!c && <Text style={{ fontSize: 10, color: colors.brand }}>Oto</Text>}</Pressable>)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 16 }}>
          <View style={{ flex: 1, paddingRight: 12 }}><Text style={{ color: colors.ink }}>Herkese açık</Text><Text style={{ color: colors.sub, fontSize: 12 }}>Kitabın sayfasında ve profilinde görünür.</Text></View>
          <Switch value={isPublic} onValueChange={setPublic} />
        </View>
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 16, marginBottom: 8 }}>Hikâyeyi kimler görsün?</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{st.AUDIENCES.map((a) => <Pressable key={a.v} onPress={() => setAud(a.v)} accessibilityRole="radio" accessibilityState={{ selected: aud === a.v }} style={chip(aud === a.v)}><Text style={{ color: aud === a.v ? colors.onBrand : colors.ink }}>{a.label}</Text></Pressable>)}</View>
        <View style={{ gap: 10, marginTop: 20 }}>
          <Button title="Hikâyemde paylaş" onPress={doStory} disabled={!valid || busy} />
          <Button title={busy ? 'Bekleyin…' : 'Görsel olarak paylaş'} onPress={doShare} disabled={!valid || busy} />
          <Button kind="ghost" title="Sayfiye akışında paylaş" onPress={doPost} disabled={!valid || busy || !isPublic} />
          <Button kind="ghost" title="Yalnızca kaydet" onPress={doSave} disabled={!valid || busy} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
