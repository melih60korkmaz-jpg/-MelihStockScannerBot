import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { colors, dur, type } from '../lib/theme';
import { compact } from '../lib/format';
import type { Book } from '../lib/types';
import { FadeIn, PressableScale, Skeleton } from './Motion';
import { Illustration } from './Illustrations';
import { Icon, IconName } from './Icon';
import { SERIF, SERIF_BOLD, DISPLAY } from '../lib/fonts';

export const COVER_RATIO = 1.5;
const BLUR = 'L6Pj0^i_.AyE_3t7t7R**0o#DgR4';
const PALETTE = ['#382820', '#79533D', '#5A3E2B', '#8A5A3C', '#6B4A36', '#4A3326', '#7D5A44', '#5F4636'];
const hash = (t: string) => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h; };

export function Button({ title, onPress, kind = 'primary', disabled, style, icon }: { icon?: IconName; title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'soft'; disabled?: boolean; style?: ViewStyle }) {
  const bg = kind === 'primary' ? colors.brand : kind === 'danger' ? colors.danger : kind === 'soft' ? colors.lavenderTint : 'transparent';
  const fg = kind === 'ghost' ? colors.brand : kind === 'soft' ? colors.ink : colors.onBrand;
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} scaleTo={0.97}
      style={[s.btn, { backgroundColor: bg, opacity: disabled ? 0.5 : 1, borderWidth: kind === 'ghost' ? 1.5 : 0, borderColor: colors.brand }, style]}>
      {!!icon && <Icon name={icon} size={18} color={fg} />}{!!title && <Text style={[type.button, { color: fg }]}>{title}</Text>}
    </PressableScale>
  );
}
export function Field(props: TextInputProps & { label: string }) {
  const { label, style, ...rest } = props;
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.sub} {...rest} style={[s.input, style]} />
    </View>
  );
}
export function Loading() { return <View style={s.center} accessibilityLabel="Yükleniyor"><Illustration kind="leaf" size={72} /><View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>{[0, 1, 2].map((i) => <Skeleton key={i} w={8} h={8} r={4} />)}</View></View>; }
export function Empty({ text }: { text: string }) { return <View style={[s.center, { paddingVertical: 16 }]}><Illustration kind="leaf" size={84} /><Text style={{ color: colors.sub, textAlign: 'center', marginTop: 6, lineHeight: 20 }}>{text}</Text></View>; }
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={s.center}>
      <Text style={{ color: colors.danger, textAlign: 'center', marginBottom: 12 }}>{message}</Text>
      {onRetry && <Button title="Tekrar dene" kind="ghost" onPress={onRetry} />}
    </View>
  );
}
export function H({ children }: { children: string }) { return <Text accessibilityRole="header" style={s.h}>{children}</Text>; }

/** Tutarlı 2:3 kapak: yumuşak köşe + gölge; kapak yoksa başlıktan türeyen yaprak desenli kapak. */
export function Cover({ url, title, w, h, shadow = true }: { url: string | null; title: string; w: number; h?: number; shadow?: boolean }) {
  const [failed, setFailed] = React.useState(false);
  const hh = h ?? Math.round(w * COVER_RATIO); const r = Math.max(6, Math.round(w / 14));
  const sh = shadow ? { shadowColor: '#382820', shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 5 } : null;
  return (
    <View style={[{ width: w, height: hh, borderRadius: r }, sh]} accessibilityIgnoresInvertColors>
      {url && !failed ? (
        <Image source={{ uri: url }} style={{ width: w, height: hh, borderRadius: r, backgroundColor: colors.line }} contentFit="cover" cachePolicy="memory-disk" transition={300} placeholder={{ blurhash: BLUR }} recyclingKey={url} onError={() => setFailed(true)} accessibilityLabel={`${title} kapağı`} />
      ) : (
        <View style={{ width: w, height: hh, borderRadius: r, backgroundColor: PALETTE[hash(title) % PALETTE.length], padding: Math.max(6, w / 12), justifyContent: 'space-between', overflow: 'hidden' }}>
          <View style={{ position: 'absolute', right: -w * 0.18, bottom: -w * 0.1, opacity: 0.18 }}><Icon name="leaf" size={w * 0.9} color="#fff" stroke={1.2} /></View>
          <View style={{ height: 2, width: w * 0.22, backgroundColor: '#C99A6B', opacity: 0.9 }} />
          <Text style={{ color: '#F5EBDD', fontFamily: DISPLAY, fontSize: Math.max(11, w / 9), lineHeight: Math.max(14, w / 7), textAlign: 'left' }} numberOfLines={5}>{title}</Text>
          <Text style={{ color: '#F5EBDDB3', fontSize: Math.max(8, w / 16), letterSpacing: 2 }}>SAYFİYE</Text>
        </View>
      )}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: Math.max(3, w / 28), borderTopLeftRadius: r, borderBottomLeftRadius: r, backgroundColor: '#00000022' }} />
    </View>
  );
}

export function Avatar({ url, name, size = 44 }: { url?: string | null; name: string; size?: number }) {
  return url ? (
    <Image source={{ uri: url }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.line }} contentFit="cover" cachePolicy="memory-disk" transition={250} placeholder={{ blurhash: BLUR }} accessibilityLabel={`${name} profil fotoğrafı`} />
  ) : (
    <View accessibilityLabel={`${name} profil harfi`} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: PALETTE[hash(name) % PALETTE.length], alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontFamily: SERIF_BOLD, fontSize: size * 0.42 }}>{(name[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

export function BookCard({ book, width = 132, index = 0 }: { book: Book; width?: number; index?: number }) {
  const router = useRouter();
  const done = book.status === 'completed';
  return (
    <FadeIn delay={Math.min(index, 6) * 45} duration={dur.card}>
      <PressableScale onPress={() => router.push(`/book/${book.id}`)} scaleTo={0.97} style={{ width }} accessibilityRole="button" accessibilityLabel={`${book.title}, ${book.profiles?.display_name ?? book.profiles?.username ?? ''}, ${done ? 'tamamlandı' : 'devam ediyor'}`}>
        <View>
          <Cover url={book.cover_url} title={book.title} w={width} />
          <View style={{ position: 'absolute', right: 6, top: 6, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 9, backgroundColor: done ? colors.sage : '#211914CC', flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            {done && <Icon name="check" size={10} color="#211914" stroke={3} />}
            <Text style={{ color: done ? '#211914' : '#FFFCF7', fontSize: 9, fontWeight: '700' }}>{done ? 'Tamamlandı' : 'Devam ediyor'}</Text>
          </View>
        </View>
        {/* Sabit yükseklikli başlık alanı: tüm kartlar aynı boyda kalır */}
        <Text style={[s.cardTitle, { height: 38 }]} numberOfLines={2}>{book.title}</Text>
        <Text style={s.cardAuthor} numberOfLines={1}>{book.profiles?.display_name ?? book.profiles?.username ?? ''}</Text>
        <View style={{ alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.lavenderTint, maxWidth: width }}>
          <Text style={{ color: colors.ink, fontSize: 10, fontWeight: '600' }} numberOfLines={1}>{book.book_categories?.name ?? 'Kategorisiz'}</Text>
        </View>
        <View style={{ marginTop: 5 }}><Stats size={11} items={[{ icon: 'eye', n: compact(book.read_count), label: 'okunma' }, { icon: 'heart', n: compact(book.like_count), label: 'beğeni' }]} /></View>
      </PressableScale>
    </FadeIn>
  );
}

function build() { return StyleSheet.create({
  btn: { flexDirection: 'row', gap: 8, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 14, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  label: { color: colors.sub, fontSize: 12, marginBottom: 4 },
  input: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, fontSize: 16, color: colors.ink },
  center: { padding: 24, alignItems: 'center', justifyContent: 'center' },
  h: { fontSize: 21, lineHeight: 27, fontFamily: DISPLAY, color: colors.ink, marginHorizontal: 16, marginTop: 20, marginBottom: 10 },
  cardTitle: { marginTop: 9, fontFamily: DISPLAY, color: colors.ink, fontSize: 14, lineHeight: 19 },
  cardAuthor: { color: colors.sub, fontSize: 12, marginTop: 1 },
  cardSub: { color: colors.sub, fontSize: 11, marginTop: 1 },
}); }
let cacheKey = ''; let cache: ReturnType<typeof build>;
/** Tema değişince yeniden oluşturulan stiller. */
const s = new Proxy({} as ReturnType<typeof build>, { get: (_t, k: string) => { if (cacheKey !== colors.bg) { cache = build(); cacheKey = colors.bg; } return (cache as Record<string, unknown>)[k]; } });


/** Satır içi istatistik: çizgi ikon + sayı (emoji yerine tutarlı görünüm). */
export function Stats({ items, size = 13 }: { items: { icon: IconName; n: string | number; label: string }[]; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      {items.map((it) => (
        <View key={it.label} accessible accessibilityLabel={`${it.n} ${it.label}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name={it.icon} size={size + 2} color={colors.sub} stroke={1.8} />
          <Text style={{ color: colors.sub, fontSize: size }}>{it.n}</Text>
        </View>))}
    </View>);
}
