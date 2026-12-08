import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { colors, radius } from '../lib/theme';
import { compact } from '../lib/format';
import type { Book } from '../lib/types';

export function Button({ title, onPress, kind = 'primary', disabled, style }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean; style?: ViewStyle }) {
  const bg = kind === 'primary' ? colors.brand : kind === 'danger' ? colors.danger : 'transparent';
  const fg = kind === 'ghost' ? colors.brand : '#fff';
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={[s.btn, { backgroundColor: bg, opacity: disabled ? 0.5 : 1, borderWidth: kind === 'ghost' ? 1 : 0, borderColor: colors.brand }, style]}>
      <Text style={{ color: fg, fontWeight: '600', fontSize: 15 }}>{title}</Text>
    </Pressable>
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
export function Loading() { return <View style={s.center}><ActivityIndicator color={colors.brand} /></View>; }
export function Empty({ text }: { text: string }) { return <View style={[s.center, { paddingVertical: 16 }]}><Text style={{ color: colors.sub, textAlign: 'center' }}>{text}</Text></View>; }
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={s.center}>
      <Text style={{ color: colors.danger, textAlign: 'center', marginBottom: 12 }}>{message}</Text>
      {onRetry && <Button title="Tekrar dene" kind="ghost" onPress={onRetry} />}
    </View>
  );
}
export function H({ children }: { children: string }) { return <Text style={s.h}>{children}</Text>; }

export function Cover({ url, title, w, h }: { url: string | null; title: string; w: number; h: number }) {
  return url ? (
    <Image source={{ uri: url }} style={{ width: w, height: h, borderRadius: 8, backgroundColor: colors.line }} contentFit="cover" cachePolicy="memory-disk" transition={150} />
  ) : (
    <View style={{ width: w, height: h, borderRadius: 8, backgroundColor: colors.brandDark, padding: 8, justifyContent: 'center' }}>
      <Text style={{ color: '#F3E9D2', fontWeight: '700', fontSize: Math.max(11, w / 9), textAlign: 'center' }} numberOfLines={4}>{title}</Text>
    </View>
  );
}

export function BookCard({ book, width = 132 }: { book: Book; width?: number }) {
  const router = useRouter();
  const h = Math.round(width * 1.45);
  return (
    <Pressable onPress={() => router.push(`/book/${book.id}`)} style={{ width }} accessibilityRole="button" accessibilityLabel={book.title}>
      <Cover url={book.cover_url} title={book.title} w={width} h={h} />
      <Text style={s.cardTitle} numberOfLines={2}>{book.title}</Text>
      <Text style={s.cardSub} numberOfLines={1}>{book.profiles?.display_name ?? book.profiles?.username ?? ''}</Text>
      <Text style={s.cardSub} numberOfLines={1}>
        {book.book_categories?.name ? `${book.book_categories.name} · ` : ''}{book.status === 'completed' ? 'Tamamlandı' : 'Devam ediyor'}
      </Text>
      <Text style={s.cardSub} numberOfLines={1}>👁 {compact(book.read_count)}  ♥ {compact(book.like_count)}  ☰ {book.chapter_count} bölüm</Text>
    </Pressable>
  );
}

function build() { return StyleSheet.create({
  btn: { paddingVertical: 12, paddingHorizontal: 18, borderRadius: radius, alignItems: 'center', justifyContent: 'center' },
  label: { color: colors.sub, fontSize: 12, marginBottom: 4 },
  input: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, fontSize: 16, color: colors.ink },
  center: { padding: 24, alignItems: 'center', justifyContent: 'center' },
  h: { fontSize: 18, fontWeight: '700', color: colors.ink, marginHorizontal: 16, marginTop: 20, marginBottom: 10 },
  cardTitle: { marginTop: 6, fontWeight: '600', color: colors.ink, fontSize: 13 },
  cardSub: { color: colors.sub, fontSize: 11, marginTop: 1 },
}); }
let cacheKey = ''; let cache: ReturnType<typeof build>;
/** Tema değişince yeniden oluşturulan stiller. */
const s = new Proxy({} as ReturnType<typeof build>, { get: (_t, k: string) => { if (cacheKey !== colors.bg) { cache = build(); cacheKey = colors.bg; } return (cache as Record<string, unknown>)[k]; } });

