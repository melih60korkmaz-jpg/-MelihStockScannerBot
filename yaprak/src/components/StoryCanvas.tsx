import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { STORY_BG, type Overlay, type StoryBg, type StoryTag } from '../lib/stories';

/** 9:16 güvenli alan: kapsayıcı ne kadar uzun olursa olsun yazı katmanları aynı oranda yerleşir. */
export function safeBox(W: number, H: number) { const sw = Math.min(W, (H * 9) / 16); const sh = (sw * 16) / 9; return { sw, sh, ox: (W - sw) / 2, oy: (H - sh) / 2 }; }
export function overlayBox(o: Overlay, W: number, H: number) {
  const b = safeBox(W, H); const bw = b.sw * 0.9;
  return { left: b.ox + o.x * b.sw - bw / 2, top: b.oy + o.y * b.sh - o.s * b.sw, width: bw, fontSize: o.s * b.sw, safe: b };
}

type Props = { W: number; H: number; kind: string; body: string; bg?: StoryBg | null; imageUrl?: string | null; overlays?: Overlay[]; place?: string | null; tags?: StoryTag[]; onTag?: (t: StoryTag) => void; hideOverlays?: boolean; children?: React.ReactNode };

/** Hikâye görünümü; hem düzenleyicide (önizleme) hem görüntüleyicide aynı çizimi kullanır. */
export function StoryCanvas({ W, H, kind, body, bg, imageUrl, overlays = [], place, tags = [], onTag, hideOverlays, children }: Props) {
  const col = STORY_BG[(bg ?? 'night') as StoryBg][0]; const dark = bg !== 'sand'; const b = safeBox(W, H);
  return (
    <View style={{ width: W, height: H, backgroundColor: col, overflow: 'hidden' }}>
      {kind === 'image' && !!imageUrl && <Image source={{ uri: imageUrl }} style={{ position: 'absolute', top: 0, left: 0, width: W, height: H }} contentFit="cover" />}
      {kind === 'image' && !!imageUrl && <View style={{ position: 'absolute', top: 0, left: 0, width: W, height: H, backgroundColor: '#0002' }} />}
      {kind === 'book' && !!imageUrl && <View style={{ position: 'absolute', top: b.oy + b.sh * 0.14, left: b.ox + b.sw * 0.225, width: b.sw * 0.55, height: b.sw * 0.55 * 1.5, borderRadius: 10, overflow: 'hidden', backgroundColor: '#0003', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 10 }}>
        <Image source={{ uri: imageUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityLabel="Kitap kapağı" /></View>}
      {kind === 'book' && !!imageUrl && !!body && <Text numberOfLines={2} style={{ position: 'absolute', left: b.ox + 20, width: b.sw - 40, top: b.oy + b.sh * 0.14 + b.sw * 0.55 * 1.5 + 16, color: dark ? '#fff' : '#2B2B2B', fontSize: b.sw * 0.06, fontWeight: '800', textAlign: 'center' }}>{body}</Text>}
      {kind !== 'image' && !(kind === 'book' && !!imageUrl) && <View style={{ position: 'absolute', top: b.oy, left: b.ox, width: b.sw, height: b.sh, justifyContent: 'center', padding: b.sw * 0.08 }}>
        <Text style={{ color: dark ? '#fff' : '#2B2B2B', fontSize: body.length > 120 ? b.sw * 0.056 : b.sw * 0.075, lineHeight: (body.length > 120 ? b.sw * 0.056 : b.sw * 0.075) * 1.4, textAlign: 'center', fontWeight: '700' }}>
          {body || (kind === 'book' ? 'Bir kitap paylaşıldı' : kind === 'quote' ? 'Bir alıntı paylaşıldı' : kind === 'post' ? 'Bir paylaşım' : '')}</Text></View>}
      {kind === 'image' && !!body && <Text style={{ position: 'absolute', left: b.ox + 20, width: b.sw - 40, top: b.oy + b.sh * 0.78, color: '#fff', fontSize: b.sw * 0.055, fontWeight: '700', textAlign: 'center', textShadowColor: '#000A', textShadowRadius: 6 }}>{body}</Text>}
      {!hideOverlays && overlays.map((o, i) => { const bx = overlayBox(o, W, H); return (
        <Text key={i} style={{ position: 'absolute', left: bx.left, top: bx.top, width: bx.width, textAlign: 'center', color: o.c, fontSize: bx.fontSize, fontWeight: '800', textShadowColor: o.c === '#111111' ? '#FFF6' : '#0008', textShadowRadius: 5 }}>{o.t}</Text>); })}
      {(!!place || tags.length > 0) && <View style={{ position: 'absolute', left: b.ox + 14, width: b.sw - 28, top: b.oy + b.sh * 0.86, flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
        {!!place && <View style={{ backgroundColor: '#0007', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14 }}><Text style={{ color: '#fff', fontSize: 12 }}>📍 {place}</Text></View>}
        {tags.map((t) => <Pressable key={t.type + t.id} onPress={() => onTag?.(t)} disabled={!onTag} accessibilityRole="link" accessibilityLabel={`${t.type === 'user' ? 'Kullanıcı' : 'Kitap'} etiketi ${t.label}`} style={{ backgroundColor: '#FFFD', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14 }}><Text style={{ color: '#222', fontSize: 12, fontWeight: '700' }}>{t.type === 'user' ? '@' : '📖 '}{t.label}</Text></Pressable>)}
      </View>}
      {children}
    </View>
  );
}
