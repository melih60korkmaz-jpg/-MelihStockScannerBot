import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../../src/components/ui';
import { Icon } from '../../src/components/Icon';
import { BottomSheet, toast } from '../../src/components/kit';
import * as st from '../../src/lib/stories';
import { sendMessage } from '../../src/lib/chat';
import { supabase } from '../../src/lib/supabase';
import { useAuth } from '../../src/lib/auth';
import { friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';

type Item = st.HlStory & { seen?: boolean; my_reaction?: string | null; views?: number | null; reactions?: number | null; expires_at?: string };
const DUR = 6000;

/** Tam ekran hikâye görüntüleyici: dokun → sonraki/önceki, basılı tut → duraklat, ilerleme çubukları, tepki, yanıt. */
export default function StoryView() {
  const { author, hl, title, queue } = useLocalSearchParams<{ author?: string; hl?: string; title?: string; queue?: string }>();
  const router = useRouter(); const { userId } = useAuth(); const insets = useSafeAreaInsets(); const { width } = useWindowDimensions();
  const [items, setItems] = useState<Item[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const [i, setI] = useState(0); const [paused, setPaused] = useState(false);
  const [who, setWho] = useState<{ username: string; display_name: string | null; avatar_url: string | null; id: string } | null>(null);
  const [img, setImg] = useState<string | null>(null); const [reply, setReply] = useState(''); const [sheet, setSheet] = useState(false);
  const [viewers, setViewers] = useState<st.Viewer[]>([]);
  const swipe = useRef(0); const prog = useRef(new Animated.Value(0)).current; const left = useRef(DUR);

  useEffect(() => { (async () => {
    try {
      let list: Item[];
      if (hl) list = await st.highlightStories(hl); else list = await st.authorStories(author!);
      if (!list.length) { setErr('Gösterilecek hikâye yok.'); return; }
      setItems(list);
      const a = (hl ? (await supabase.from('story_highlights').select('owner_id').eq('id', hl).maybeSingle()).data?.owner_id : author) as string | undefined;
      if (a) { const p = await supabase.from('profiles').select('id,username,display_name,avatar_url').eq('id', a).maybeSingle(); if (p.data) setWho(p.data as never); }
      const firstUnseen = list.findIndex((s) => s.seen === false); if (firstUnseen > 0) setI(firstUnseen);
    } catch (e) { setErr(friendly(e)); }
  })(); }, [author, hl]);

  const cur = items?.[i]; const mine = !!who && who.id === userId;
  const next = useCallback(() => { if (!items) return; if (i + 1 < items.length) { setI(i + 1); return; }
    const q = (queue ?? '').split(',').filter(Boolean); const at = q.indexOf(author ?? ''); const nx = at >= 0 ? q[at + 1] : undefined;
    if (nx) router.replace({ pathname: '/story/view', params: { author: nx, queue } }); else router.back(); }, [i, items, router, queue, author]);
  const prev = () => { if (i > 0) setI(i - 1); else { left.current = DUR; prog.setValue(0); } };

  useEffect(() => { // yeni hikâyeye geçince: görsel + görüntülendi + sayaç
    if (!cur) return; setImg(null); left.current = DUR; prog.setValue(0); setReply('');
    if (cur.kind === 'image' && cur.media_path) st.storyImageUrl(cur.media_path).then(setImg);
    if (!hl) st.markViewed(cur.id).catch(() => {});
  }, [cur?.id]); // eslint-disable-line
  useEffect(() => { // ilerleme animasyonu; duraklatınca kaldığı yerden sürer
    if (!cur || paused || sheet || (cur.kind === 'image' && !img)) return;
    const a = Animated.timing(prog, { toValue: 1, duration: left.current, easing: Easing.linear, useNativeDriver: false });
    a.start(({ finished }) => { if (finished) next(); });
    return () => { a.stop(); prog.stopAnimation((v) => { left.current = Math.max(400, DUR * (1 - v)); }); };
  }, [cur?.id, paused, sheet, img]); // eslint-disable-line

  if (err) return <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', padding: 24 }}><Text style={{ color: '#fff', textAlign: 'center' }}>{err}</Text><Pressable onPress={() => router.back()} style={{ marginTop: 16, padding: 12 }}><Text style={{ color: '#fff', fontWeight: '700' }}>Geri</Text></Pressable></View>;
  if (!cur) return <View style={{ flex: 1, backgroundColor: '#000' }} />;
  const bg = st.STORY_BG[(cur.bg ?? 'night') as st.StoryBg][0];

  const send = async () => { const t = reply.trim(); if (!t || !who) return; try { await sendMessage(userId!, who.id, `↩️ Hikâyene yanıt: ${t}`); setReply(''); toast('Yanıt mesaj olarak gönderildi'); } catch (e) { Alert.alert('Gönderilemedi', friendly(e)); } };
  const react = async (e: string) => { try { const same = cur.my_reaction === e; await st.reactStory(cur.id, same ? null : e); setItems((l) => l!.map((x, k) => k === i ? { ...x, my_reaction: same ? null : e } : x)); } catch (er) { Alert.alert('Tepki verilemedi', friendly(er)); } };
  const del = () => Alert.alert('Hikâye silinsin mi?', 'Bu işlem geri alınamaz.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: async () => { try { await st.deleteStory(cur.id); const rest = items!.filter((_, k) => k !== i); if (!rest.length) router.back(); else { setItems(rest); setI(Math.min(i, rest.length - 1)); } } catch (e) { Alert.alert('Silinemedi', friendly(e)); } } }]);
  const openViewers = async () => { setSheet(true); try { setViewers(await st.storyViewers(cur.id)); } catch { setViewers([]); } };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: bg }}
      onTouchStart={(e) => { swipe.current = e.nativeEvent.pageY; }} onTouchEnd={(e) => { if (e.nativeEvent.pageY - swipe.current > 120) router.back(); }}>
      {cur.kind === 'image' && img && <Image source={{ uri: img }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />}
      {cur.kind === 'image' && !!img && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#0003' }} />}
      {cur.kind !== 'image' && <View style={{ flex: 1, position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'center', padding: 32 }}>
        <Text style={{ color: cur.bg === 'sand' ? '#2B2B2B' : '#fff', fontSize: cur.body.length > 120 ? 22 : 30, lineHeight: cur.body.length > 120 ? 32 : 42, textAlign: 'center', fontWeight: '700' }}>{cur.body || (cur.kind === 'book' ? 'Bir kitap paylaşıldı' : cur.kind === 'quote' ? 'Bir alıntı paylaşıldı' : 'Bir paylaşım')}</Text>
      </View>}
      {cur.kind === 'image' && !!cur.body && <Text style={{ position: 'absolute', left: 20, right: 20, bottom: 150, color: '#fff', fontSize: 20, fontWeight: '700', textAlign: 'center', textShadowColor: '#000A', textShadowRadius: 6 }}>{cur.body}</Text>}
      {/* Dokunma bölgeleri */}
      <View style={{ position: 'absolute', top: 90, bottom: 130, left: 0, right: 0, flexDirection: 'row' }}>
        <Pressable accessibilityLabel="Önceki hikâye" style={{ flex: 1 }} onPress={prev} onLongPress={() => setPaused(true)} onPressOut={() => setPaused(false)} delayLongPress={200} />
        <Pressable accessibilityLabel="Sonraki hikâye" style={{ flex: 2 }} onPress={next} onLongPress={() => setPaused(true)} onPressOut={() => setPaused(false)} delayLongPress={200} />
      </View>
      {/* Üst çubuk */}
      <View style={{ position: 'absolute', top: insets.top + 6, left: 12, right: 12 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {items!.map((s, k) => <View key={s.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: '#FFF5', overflow: 'hidden' }}>
            <Animated.View style={{ height: 3, backgroundColor: '#fff', width: k < i ? '100%' : k === i ? prog.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) : '0%' }} /></View>)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 8 }}>
          {who && <Avatar url={who.avatar_url} name={who.username} size={34} />}
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: '#fff', fontWeight: '700' }}>{hl ? (title ?? 'Öne çıkan') : (who?.display_name ?? who?.username ?? '')}</Text>
            <Text numberOfLines={1} style={{ color: '#FFFC', fontSize: 12 }}>{cur.place ? `📍 ${cur.place}` : hl ? new Date(cur.created_at).toLocaleDateString('tr-TR') : cur.expires_at ? `${st.timeLeft(cur.expires_at)} kaldı` : ''}</Text>
          </View>
          {mine && !hl && <Pressable onPress={del} hitSlop={10} accessibilityLabel="Hikâyeyi sil"><Icon name="trash" size={22} color="#fff" /></Pressable>}
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Kapat"><Icon name="close" size={26} color="#fff" /></Pressable>
        </View>
      </View>
      {/* Alt alan */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: insets.bottom + 10, paddingHorizontal: 14 }}>
        {mine && !hl ? (
          <Pressable onPress={openViewers} accessibilityRole="button" style={{ alignSelf: 'center', flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#0006', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22 }}>
            <Icon name="eye" size={18} color="#fff" /><Text style={{ color: '#fff', fontWeight: '700' }}>{cur.views ?? 0} görüntülenme{cur.reactions ? ` · ${cur.reactions} tepki` : ''}</Text></Pressable>
        ) : !mine && who && !hl ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
              {st.REACTIONS.map((e) => <Pressable key={e} onPress={() => react(e)} accessibilityRole="button" accessibilityLabel={`${e} tepkisi`} accessibilityState={{ selected: cur.my_reaction === e }} style={{ padding: 6, borderRadius: 20, backgroundColor: cur.my_reaction === e ? '#FFF5' : 'transparent' }}><Text style={{ fontSize: 24 }}>{e}</Text></Pressable>)}
            </View>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput value={reply} onChangeText={setReply} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)} maxLength={500} placeholder="Yanıt yaz…" placeholderTextColor="#FFFA" accessibilityLabel="Hikâyeye yanıt yaz"
                style={{ flex: 1, minHeight: 42, borderRadius: 21, borderWidth: 1, borderColor: '#FFF8', color: '#fff', paddingHorizontal: 16 }} />
              <Pressable onPress={send} disabled={!reply.trim()} accessibilityLabel="Yanıtı gönder" style={{ opacity: reply.trim() ? 1 : 0.4, padding: 8 }}><Icon name="send" size={22} color="#fff" /></Pressable>
            </View>
          </View>) : null}
      </View>
      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Görüntüleyenler">
        <ScrollView style={{ maxHeight: 360 }}>
          {!viewers.length && <Text style={{ color: colors.sub, paddingVertical: 12 }}>Henüz kimse görüntülemedi.</Text>}
          {viewers.map((v) => <Pressable key={v.user_id} onPress={() => { setSheet(false); router.push(`/user/${v.user_id}`); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
            <Avatar url={v.avatar_url} name={v.username} size={36} /><Text style={{ flex: 1, color: colors.ink, fontWeight: '600' }}>{v.display_name ?? v.username}</Text>{!!v.emoji && <Text style={{ fontSize: 20 }}>{v.emoji}</Text>}</Pressable>)}
        </ScrollView>
      </BottomSheet>
    </KeyboardAvoidingView>
  );
}
