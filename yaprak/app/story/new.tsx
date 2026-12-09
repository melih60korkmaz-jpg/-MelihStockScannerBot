import React, { useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '../../src/components/ui';
import { toast, BottomSheet } from '../../src/components/kit';
import { listBooks } from '../../src/lib/api';
import { StoryCanvas, overlayBox, safeBox } from '../../src/components/StoryCanvas';
import { PersonPicker, type Pick } from '../../src/components/PersonPicker';
import * as st from '../../src/lib/stories';
import { useAuth } from '../../src/lib/auth';
import { friendly } from '../../src/lib/useAsync';
import { colors, rounds } from '../../src/lib/theme';

function DragText({ o, W, H, active, onSelect, onMove }: { o: st.Overlay; W: number; H: number; active: boolean; onSelect: () => void; onMove: (x: number, y: number) => void }) {
  const start = useRef({ x: o.x, y: o.y }); const cur = useRef(o); cur.current = o;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { start.current = { x: cur.current.x, y: cur.current.y }; onSelect(); },
    onPanResponderMove: (_, g) => { const b = safeBox(W, H); onMove(Math.min(1, Math.max(0, start.current.x + g.dx / b.sw)), Math.min(1, Math.max(0, start.current.y + g.dy / b.sh))); },
  }), [W, H]); // eslint-disable-line
  const bx = overlayBox(o, W, H);
  return (
    <View {...pan.panHandlers} accessibilityLabel={`Yazı katmanı: ${o.t}. Sürükleyerek taşı`} style={{ position: 'absolute', left: bx.left, top: bx.top, width: bx.width, borderWidth: active ? 1.5 : 0, borderColor: '#fff', borderStyle: 'dashed', borderRadius: 6 }}>
      <Text style={{ textAlign: 'center', color: o.c, fontSize: bx.fontSize, fontWeight: '800', textShadowColor: o.c === '#111111' ? '#FFF6' : '#0008', textShadowRadius: 5 }}>{o.t}</Text>
    </View>
  );
}

/** Hikâye düzenleyici: yazı/fotoğraf (galeri veya kamera), sürüklenebilir yazı katmanları, etiket, yer adı, kitle; yayın öncesi önizleme. */
export default function NewStory() {
  const router = useRouter(); const { userId } = useAuth(); const { width } = useWindowDimensions();
  const [step, setStep] = useState<'edit' | 'preview'>('edit');
  const [mode, setMode] = useState<'text' | 'image' | 'book'>('text')
  const [bk, setBk] = useState<{ id: string; title: string; cover: string | null } | null>(null); const [myBk, setMyBk] = useState<{ id: string; title: string; cover_url: string | null }[] | null>(null); const [bkOpen, setBkOpen] = useState(false);;
  const [body, setBody] = useState(''); const [bg, setBg] = useState<st.StoryBg>('plum'); const [uri, setUri] = useState<string | null>(null);
  const [ov, setOv] = useState<st.Overlay[]>([]); const [sel, setSel] = useState<number | null>(null); const [draft, setDraft] = useState('');
  const [tags, setTags] = useState<st.StoryTag[]>([]); const [people, setPeople] = useState<Pick[]>([]); const [picker, setPicker] = useState<'tag' | 'people' | null>(null);
  const [place, setPlace] = useState(''); const [aud, setAud] = useState<st.Audience>('followers'); const [busy, setBusy] = useState(false); const [scroll, setScroll] = useState(true);
  const W = Math.min(width - 32, 320); const H = (W * 16) / 9;
  const can = (mode === 'text' ? body.trim().length > 0 || ov.length > 0 : mode === 'book' ? !!bk : !!uri) && (aud !== 'selected' || people.length > 0);
  const upd = (i: number, p: Partial<st.Overlay>) => setOv((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x)));

  const addText = () => { const t = draft.trim(); if (!t) return; if (ov.length >= 6) { Alert.alert('En fazla 6 yazı ekleyebilirsin'); return; } setOv((l) => [...l, { t, x: 0.5, y: 0.45, s: 0.07, c: '#FFFFFF' }]); setSel(ov.length); setDraft(''); };
  const openBooks = async () => { Keyboard.dismiss(); setBkOpen(true); if (myBk) return; try { setMyBk((await listBooks({ authorId: userId! })).map((b) => ({ id: b.id, title: b.title, cover_url: b.cover_url }))); } catch { setMyBk([]); } };
  const pick = async (cam: boolean) => { try { const u = cam ? await st.takeStoryPhoto() : await st.pickStoryImage(); if (u) { setUri(u); setMode('image'); } } catch (e) { Alert.alert('Fotoğraf alınamadı', friendly(e)); } };
  const publish = async () => {
    if (busy || !can) return; setBusy(true);
    try {
      const media = mode === 'image' ? await st.uploadStoryImage(userId!, uri!) : undefined;
      await st.createStory({ kind: mode, body: mode === 'book' ? bk!.title : body.trim(), ref: mode === 'book' ? bk!.id : undefined, bg: mode === 'text' || mode === 'book' ? bg : undefined, media, place: place.trim() || undefined, audience: aud, overlays: ov, tags, selected: aud === 'selected' ? people.filter((p) => p.type === 'user').map((p) => p.id) : undefined });
      toast('Hikâyen paylaşıldı — 24 saat görünür'); router.back();
    } catch (e) { Alert.alert('Paylaşılamadı', friendly(e)); } finally { setBusy(false); }
  };
  const canvas = (editing: boolean) => (
    <StoryCanvas W={W} H={H} kind={mode} body={mode === 'book' ? bk?.title ?? '' : mode === 'text' && editing ? '' : body} bg={mode === 'text' || mode === 'book' ? bg : null} imageUrl={mode === 'book' ? bk?.cover ?? null : uri} overlays={ov} place={place.trim()} tags={tags} hideOverlays={editing}>
      {editing && mode === 'text' && <TextInput value={body} onChangeText={setBody} maxLength={300} multiline placeholder="Aklından geçeni yaz…" placeholderTextColor="#FFFB" accessibilityLabel="Hikâye metni"
        style={{ position: 'absolute', left: 16, right: 16, top: H * 0.3, height: H * 0.3, color: bg === 'sand' ? '#2B2B2B' : '#fff', fontSize: 24, fontWeight: '700', textAlign: 'center' }} />}
      {editing && mode === 'image' && !uri && <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '700' }}>Fotoğraf seç ya da çek</Text></View>}
      {editing && ov.map((o, i) => <DragText key={i} o={o} W={W} H={H} active={sel === i} onSelect={() => { setSel(i); setScroll(false); }} onMove={(x, y) => upd(i, { x, y })} />)}
    </StoryCanvas>
  );

  if (step === 'preview') return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, gap: 14, alignItems: 'center' }}>
      <Text style={{ color: colors.sub }}>Önizleme — hikâyen böyle görünecek</Text>
      <View style={{ borderRadius: 18, overflow: 'hidden' }}>{canvas(false)}</View>
      <View style={{ alignSelf: 'stretch', gap: 8 }}>
        <Text style={{ fontWeight: '700', color: colors.ink }}>Kimler görebilir?</Text>
        {st.AUDIENCES.map((a) => <Pressable key={a.v} onPress={() => { setAud(a.v); if (a.v === 'selected') { Keyboard.dismiss(); setPicker('people'); } }} accessibilityRole="radio" accessibilityState={{ selected: aud === a.v }} style={{ padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: aud === a.v ? colors.brand : colors.line }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{a.label}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>{a.hint}</Text></Pressable>)}
        {aud === 'selected' && <View style={{ gap: 6 }}>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{people.length ? `${people.length} kişi seçili` : 'Henüz kimse seçilmedi'}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{people.map((p) => <Pressable key={p.id} onPress={() => setPeople((l) => l.filter((x) => x.id !== p.id))} accessibilityLabel={`${p.label} seçimini kaldır`} style={{ backgroundColor: colors.lavenderTint, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 }}><Text style={{ color: colors.ink }}>@{p.label} ✕</Text></Pressable>)}</View>
          <Button kind="ghost" title="Kişi ekle" onPress={() => { Keyboard.dismiss(); setPicker('people'); }} /></View>}
        {aud === 'close_friends' && <Pressable onPress={() => router.push('/story/close-friends')}><Text style={{ color: colors.brand, fontWeight: '700' }}>Yakın arkadaş listemi düzenle →</Text></Pressable>}
      </View>
      <View style={{ alignSelf: 'stretch', gap: 8 }}>
        <Button title={busy ? 'Paylaşılıyor…' : 'Hikâyeyi paylaş'} onPress={publish} disabled={!can || busy} />
        <Button kind="ghost" title="Düzenlemeye dön" onPress={() => setStep('edit')} />
      </View>
      <PersonPicker visible={picker === 'people'} onClose={() => setPicker(null)} title="Hikâyeyi görecek kişiler" onPick={(p) => { if (p.type === 'user' && people.length < 50 && !people.some((x) => x.id === p.id)) setPeople((l) => [...l, p]); }} />
    </ScrollView>
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView scrollEnabled={scroll} contentContainerStyle={{ padding: 16, gap: 12, alignItems: 'center' }} keyboardShouldPersistTaps="handled" onTouchEnd={() => setScroll(true)}>
        <View style={{ flexDirection: 'row', gap: 8, alignSelf: 'stretch' }}>
          {([['text', 'Yazı'], ['image', 'Fotoğraf'], ['book', 'Kitabım']] as const).map(([k, l]) => <Pressable key={k} onPress={() => { setMode(k); if (k === 'book') openBooks(); }} accessibilityRole="tab" accessibilityState={{ selected: mode === k }} style={{ minHeight: 36, paddingHorizontal: 16, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: mode === k ? colors.brand : colors.lavenderTint }}><Text style={{ color: mode === k ? colors.onBrand : colors.ink, fontWeight: '600' }}>{l}</Text></Pressable>)}
          {mode === 'book' && <Button kind="ghost" title={bk ? 'Kitabı değiştir' : 'Kitap seç'} onPress={openBooks} />}
          {mode === 'image' && <><Button kind="ghost" title="Galeri" onPress={() => pick(false)} /><Button kind="ghost" title="Kamera" onPress={() => pick(true)} /></>}
        </View>
        <View style={{ borderRadius: 18, overflow: 'hidden' }}>{canvas(true)}</View>
        {mode === 'text' && <View style={{ flexDirection: 'row', gap: 10 }}>{st.BG_KEYS.map((k) => <Pressable key={k} onPress={() => setBg(k)} accessibilityRole="button" accessibilityLabel={`Zemin ${k}`} accessibilityState={{ selected: bg === k }} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: st.STORY_BG[k][0], borderWidth: bg === k ? 3 : 1, borderColor: bg === k ? colors.brand : colors.line }} />)}</View>}
        {mode === 'image' && <TextInput value={body} onChangeText={setBody} maxLength={300} placeholder="Başlık (isteğe bağlı)" placeholderTextColor={colors.sub} accessibilityLabel="Başlık" style={{ alignSelf: 'stretch', minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, color: colors.ink }} />}
        <View style={{ alignSelf: 'stretch', gap: 8 }}>
          <Text style={{ fontWeight: '700', color: colors.ink }}>Yazı katmanı ({ov.length}/6)</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={draft} onChangeText={setDraft} maxLength={100} placeholder="Yazı ekle…" placeholderTextColor={colors.sub} accessibilityLabel="Yazı katmanı metni" onSubmitEditing={addText} style={{ flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, color: colors.ink }} />
            <Button title="Ekle" onPress={addText} disabled={!draft.trim()} />
          </View>
          {sel !== null && ov[sel] && <View style={{ gap: 8, padding: 10, borderRadius: 12, backgroundColor: colors.lavenderTint }}>
            <Text style={{ color: colors.sub, fontSize: 12 }}>Seçili: “{ov[sel].t}” — önizlemede parmağınla sürükleyerek taşı</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{st.OVERLAY_COLORS.map((c) => <Pressable key={c} onPress={() => upd(sel, { c })} accessibilityRole="button" accessibilityLabel={`Yazı rengi ${c}`} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c, borderWidth: ov[sel].c === c ? 3 : 1, borderColor: ov[sel].c === c ? colors.brand : colors.line }} />)}</View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button kind="ghost" title="A−" onPress={() => upd(sel, { s: Math.max(0.03, +(ov[sel].s - 0.01).toFixed(3)) })} />
              <Button kind="ghost" title="A+" onPress={() => upd(sel, { s: Math.min(0.15, +(ov[sel].s + 0.01).toFixed(3)) })} />
              <Button kind="ghost" title="Sil" onPress={() => { setOv((l) => l.filter((_, k) => k !== sel)); setSel(null); }} />
            </View>
          </View>}
          <Text style={{ fontWeight: '700', color: colors.ink, marginTop: 4 }}>Etiketler ({tags.length}/5)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {tags.map((t) => <Pressable key={t.type + t.id} onPress={() => setTags((l) => l.filter((x) => x.id !== t.id))} accessibilityLabel={`${t.label} etiketini kaldır`} style={{ backgroundColor: colors.lavenderTint, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 }}><Text style={{ color: colors.ink }}>{t.type === 'user' ? '@' : '📖 '}{t.label} ✕</Text></Pressable>)}
            {tags.length < 5 && <Button kind="ghost" title="Kullanıcı / kitap etiketle" onPress={() => { Keyboard.dismiss(); setPicker('tag'); }} />}
          </View>
          <TextInput value={place} onChangeText={setPlace} maxLength={60} placeholder="Yer adı (isteğe bağlı) — örn. Kadıköy sahili" placeholderTextColor={colors.sub} accessibilityLabel="Yer adı" style={{ minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, color: colors.ink }} />
          <Text style={{ color: colors.sub, fontSize: 12 }}>Konum paylaşılmaz; yazdığın yer adı yalnızca metin olarak görünür.</Text>
        </View>
        <View style={{ alignSelf: 'stretch' }}><Button title="Önizle ve paylaş" onPress={() => setStep('preview')} disabled={!(mode === 'text' ? body.trim().length > 0 || ov.length > 0 : mode === 'book' ? !!bk : !!uri)} /></View>
      </ScrollView>
      <BottomSheet visible={bkOpen} onClose={() => setBkOpen(false)} title="Hangi kitabını paylaşalım?">
        <ScrollView style={{ maxHeight: 360 }}>
          {myBk === null ? <Text style={{ color: colors.sub, paddingVertical: 12 }}>Yükleniyor…</Text>
            : !myBk.length ? <Text style={{ color: colors.sub, paddingVertical: 12 }}>Yayınlanmış kitabın yok. Yalnızca yayındaki kitaplar paylaşılabilir.</Text>
            : myBk.map((b) => <Pressable key={b.id} onPress={() => { setBk({ id: b.id, title: b.title, cover: b.cover_url }); setBkOpen(false); }} accessibilityRole="button" accessibilityLabel={`${b.title} kitabını seç`} style={{ minHeight: 48, justifyContent: 'center', paddingVertical: 8 }}><Text style={{ color: colors.ink, fontWeight: '600' }}>📖 {b.title}</Text></Pressable>)}
        </ScrollView>
      </BottomSheet>
      <PersonPicker visible={picker === 'tag'} books onClose={() => setPicker(null)} title="Etiketle" onPick={(p) => { if (tags.length < 5 && !tags.some((x) => x.id === p.id)) setTags((l) => [...l, { type: p.type, id: p.id, label: p.label }]); }} />
    </KeyboardAvoidingView>
  );
}
