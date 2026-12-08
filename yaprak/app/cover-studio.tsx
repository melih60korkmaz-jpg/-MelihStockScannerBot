import React, { useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Field } from '../src/components/ui';
import { CardBg, PRESETS, ViewRef, exportAndShare, exportFile, presetOf } from '../src/components/Cards';
import * as api from '../src/lib/api';
import * as v2 from '../src/lib/api2';
import { useAsync, friendly } from '../src/lib/useAsync';
import { useAuth } from '../src/lib/auth';
import { useBusy } from '../src/lib/useBusy';
import { colors } from '../src/lib/theme';
import { SERIF, SERIF_BOLD, SERIF_ITALIC } from '../src/lib/fonts';

type Tpl = 'klasik' | 'minimal' | 'cerceve' | 'serit';
const TEMPLATES: { key: Tpl; name: string }[] = [{ key: 'klasik', name: 'Klasik' }, { key: 'minimal', name: 'Minimal' }, { key: 'cerceve', name: 'Çerçeve' }, { key: 'serit', name: 'Şerit' }];
type Font = 'serif' | 'italic' | 'sans';
const fam = (f: Font, bold = true) => (f === 'sans' ? undefined : f === 'italic' ? SERIF_ITALIC : bold ? SERIF_BOLD : SERIF);
const chip = (on: boolean) => ({ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16, backgroundColor: on ? colors.brand : colors.card, borderWidth: 1, borderColor: on ? colors.brand : colors.line } as const);

function Cover2({ w, tpl, title, subtitle, author, bg, font, align, image, dim, innerRef }: { w: number; tpl: Tpl; title: string; subtitle: string; author: string; bg: string; font: Font; align: 'left' | 'center' | 'right'; image: string | null; dim: number; innerRef?: React.RefObject<ViewRef | null> }) {
  const h = Math.round(w * 1.5); const p = presetOf(bg); const fg = p.fg; const tsize = Math.max(18, Math.min(w * 0.13, (w * 0.8) / Math.max(4, Math.min(14, title.length)) * 1.6));
  const pad = w * 0.09;
  const titleEl = <View><Text style={{ color: fg, fontSize: tsize, lineHeight: tsize * 1.15, fontFamily: fam(font), fontWeight: font === 'sans' ? '800' : undefined, textAlign: align }} numberOfLines={5} adjustsFontSizeToFit>{title || 'Kitap Başlığı'}</Text>{!!subtitle.trim() && <Text style={{ color: fg, opacity: 0.85, fontSize: Math.max(11, w * 0.055), marginTop: 6, textAlign: align, fontFamily: font === 'sans' ? undefined : SERIF_ITALIC }} numberOfLines={3}>{subtitle}</Text>}</View>;
  const authorEl = <Text style={{ color: fg, opacity: 0.9, fontSize: w * 0.05, letterSpacing: 1.5, textAlign: align, textTransform: 'uppercase', fontFamily: font === 'sans' ? undefined : SERIF }}>{author || 'Yazar adı'}</Text>;
  const just = tpl === 'minimal' ? 'flex-end' : tpl === 'serit' ? 'center' : 'space-between';
  return (
    <View ref={innerRef} collapsable={false} style={{ width: w, height: h, borderRadius: Math.round(w / 14), overflow: 'hidden', justifyContent: just, padding: pad }}>
      <CardBg preset={p} w={w} h={h} pattern={!image} />
      {!!image && <><Image source={{ uri: image }} style={{ position: 'absolute', width: w, height: h }} contentFit="cover" /><View style={{ position: 'absolute', width: w, height: h, backgroundColor: p.c1, opacity: dim }} /></>}
      {tpl === 'cerceve' && <View style={{ position: 'absolute', left: w * 0.05, top: w * 0.05, right: w * 0.05, bottom: w * 0.05, borderWidth: 2, borderColor: fg, opacity: 0.6, borderRadius: 4 }} />}
      {tpl === 'klasik' && <><View style={{ marginTop: h * 0.12 }}>{titleEl}</View><View style={{ marginBottom: h * 0.04 }}><View style={{ height: 2, width: w * 0.2, backgroundColor: fg, opacity: 0.6, marginBottom: 10, alignSelf: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start' }} />{authorEl}</View></>}
      {tpl === 'minimal' && <><View style={{ height: 3, width: w * 0.16, backgroundColor: p.accent, marginBottom: 14 }} />{titleEl}<View style={{ height: 14 }} />{authorEl}</>}
      {tpl === 'cerceve' && <><View style={{ marginTop: h * 0.1, paddingHorizontal: w * 0.04 }}>{titleEl}</View><View style={{ marginBottom: h * 0.06, paddingHorizontal: w * 0.04 }}>{authorEl}</View></>}
      {tpl === 'serit' && <><View style={{ position: 'absolute', top: h * 0.34, left: 0, right: 0, height: h * 0.3, backgroundColor: '#000', opacity: 0.28 }} /><View style={{ paddingHorizontal: w * 0.03 }}>{titleEl}<View style={{ height: 10 }} />{authorEl}</View></>}
    </View>
  );
}

/** Kapak Tasarım Stüdyosu: şablon, renk, yazı tipi, kendi görselini kırpma; yüksek çözünürlüklü PNG olarak dışa aktarma veya kitaba uygulama. */
export default function CoverStudio() {
  const { bookId } = useLocalSearchParams<{ bookId?: string }>(); const { userId } = useAuth(); const router = useRouter(); const { width } = useWindowDimensions();
  const me = useAsync(() => api.getProfile(userId!), [userId]);
  const book = useAsync(async () => (bookId ? api.getBook(bookId) : null), [bookId]);
  const [tpl, setTpl] = useState<Tpl>('klasik'); const [title, setTitle] = useState(''); const [subtitle, setSubtitle] = useState(''); const [author, setAuthor] = useState('');
  const [bg, setBg] = useState('orman'); const [font, setFont] = useState<Font>('serif'); const [align, setAlign] = useState<'left' | 'center' | 'right'>('center');
  const [image, setImage] = useState<string | null>(null); const [dim, setDim] = useState(0.45); const [rights, setRights] = useState(false);
  const [busy, run] = useBusy(); const ref = useRef<ViewRef>(null); const seeded = useRef(false);
  if (!seeded.current && me.data && (!bookId || book.data !== undefined) && !book.loading) { seeded.current = true; setTitle(book.data?.title ?? ''); setAuthor(me.data.display_name ?? me.data.username); }
  const cw = Math.min(width - 64, 260);
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [2, 3], quality: 0.9 });   // kırpma
    if (!r.canceled) setImage(r.assets[0].uri);
  };
  const needRights = !!image && !rights;
  const apply = () => run(async () => {
    try {
      const uri = await exportFile(ref, 1200); const url = await v2.uploadCoverImage(userId!, uri);
      if (bookId) { await v2.setBookCover(bookId, url); Alert.alert('Kapak uygulandı', 'Yeni kapak kitabına eklendi.'); router.back(); } else Alert.alert('Kapak kaydedildi', 'Bir kitabın düzenleme ekranından bu stüdyoyu açarak kapağı doğrudan uygulayabilirsin.');
    } catch (e) { Alert.alert('Uygulanamadı', friendly(e)); }
  });
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 16, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } }}>
          <Cover2 innerRef={ref} w={cw} tpl={tpl} title={title} subtitle={subtitle} author={author} bg={bg} font={font} align={align} image={image} dim={dim} />
        </View>
        <Field label="Başlık" value={title} onChangeText={setTitle} maxLength={80} />
        <Field label="Alt başlık (isteğe bağlı)" value={subtitle} onChangeText={setSubtitle} maxLength={80} />
        <Field label="Yazar adı" value={author} onChangeText={setAuthor} maxLength={40} />
        <Text style={{ color: colors.ink, fontWeight: '700', marginBottom: 8 }}>Şablon</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{TEMPLATES.map((t) => <Pressable key={t.key} onPress={() => setTpl(t.key)} style={chip(tpl === t.key)}><Text style={{ color: tpl === t.key ? colors.onBrand : colors.ink }}>{t.name}</Text></Pressable>)}</View>
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 16, marginBottom: 8 }}>Renk paleti</Text>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>{PRESETS.map((p) => <Pressable key={p.key} onPress={() => setBg(p.key)} accessibilityRole="button" accessibilityLabel={p.name} style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: p.c1, borderWidth: bg === p.key ? 3 : 1, borderColor: bg === p.key ? colors.accent : colors.line }} />)}</View>
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 16, marginBottom: 8 }}>Yazı tipi</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>{([['serif', 'Serif'], ['italic', 'İtalik'], ['sans', 'Sade']] as const).map(([k, l]) => <Pressable key={k} onPress={() => setFont(k)} style={chip(font === k)}><Text style={{ color: font === k ? colors.onBrand : colors.ink }}>{l}</Text></Pressable>)}</View>
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 16, marginBottom: 8 }}>Hizalama</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>{([['left', 'Sola'], ['center', 'Ortala'], ['right', 'Sağa']] as const).map(([k, l]) => <Pressable key={k} onPress={() => setAlign(k)} style={chip(align === k)}><Text style={{ color: align === k ? colors.onBrand : colors.ink }}>{l}</Text></Pressable>)}</View>
        <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 16, marginBottom: 8 }}>Arka plan görseli</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button kind="ghost" title={image ? 'Görseli değiştir / kırp' : 'Galeriden görsel seç'} onPress={pick} />
          {!!image && <Button kind="ghost" title="Görseli kaldır" onPress={() => { setImage(null); setRights(false); }} />}
        </View>
        {!!image && <>
          <Text style={{ color: colors.sub, fontSize: 12, marginTop: 10 }}>Yazı okunurluğu için zemin rengi katmanı</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>{[0.2, 0.45, 0.65].map((d) => <Pressable key={d} onPress={() => setDim(d)} style={chip(dim === d)}><Text style={{ color: dim === d ? colors.onBrand : colors.ink }}>{d === 0.2 ? 'Hafif' : d === 0.45 ? 'Orta' : 'Güçlü'}</Text></Pressable>)}</View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
            <Text style={{ flex: 1, color: colors.ink, paddingRight: 12, fontSize: 13, lineHeight: 18 }}>Bu görselin kullanım hakkı bana ait veya kullanma iznim var; başkasının telifli görselini kullanmıyorum.</Text>
            <Switch value={rights} onValueChange={setRights} />
          </View>
        </>}
        {!image && <Text style={{ color: colors.sub, fontSize: 12, marginTop: 8 }}>Hazır görsel sunmuyoruz; telif sorunu olmaması için yalnızca kendi görselini ekleyebilirsin. Şablonlar tamamen vektör çizimdir.</Text>}
        <View style={{ gap: 10, marginTop: 20 }}>
          {!!bookId && <Button title={busy ? 'Uygulanıyor…' : 'Kitabın kapağı olarak uygula'} onPress={apply} disabled={busy || needRights || !title.trim()} />}
          <Button kind="ghost" title="Yüksek kaliteli PNG olarak dışa aktar" onPress={() => run(async () => { try { await exportAndShare(ref, { width: 1600 }); } catch (e) { Alert.alert('Dışa aktarılamadı', friendly(e)); } })} disabled={busy || needRights || !title.trim()} />
          {needRights && <Text style={{ color: colors.danger, fontSize: 12 }}>Görseli kullanabilmek için yukarıdaki hak beyanını onaylamalısın.</Text>}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
