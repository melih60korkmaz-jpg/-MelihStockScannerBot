// Sayfiye ortak tasarım bileşenleri: ekranlar tekrarlı stil yazmak yerine bunları kullanır.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, Modal, Platform, Pressable, StyleProp, Text, TextInput, TextInputProps, View, ViewStyle, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, dur, rounds, space } from '../lib/theme';
import { DISPLAY } from '../lib/fonts';
import { useReduceMotion } from '../lib/motion';
import { compact } from '../lib/format';
import { PressableScale } from './Motion';
import { Avatar, Cover, Stats } from './ui';
import { Icon, IconName } from './Icon';
import type { Book } from '../lib/types';

/** En az 44×44 dokunma alanlı ikon düğmesi. */
export function IconButton({ icon, onPress, label, badge, size = 22, color, style }: { icon: IconName; onPress: () => void; label: string; badge?: number; size?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} yeni` : label} scaleTo={0.9} style={[{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, style]}>
      <View><Icon name={icon} size={size} color={color ?? colors.ink} />
        {!!badge && <View style={{ position: 'absolute', top: -5, right: -7, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.onBrand, fontSize: 10, fontWeight: '700' }}>{badge > 9 ? '9+' : badge}</Text></View>}
      </View>
    </PressableScale>
  );
}

export function Chip({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={6}
      style={{ minHeight: 34, paddingHorizontal: 14, borderRadius: rounds.pill, marginRight: space.sm, backgroundColor: on ? colors.brand : colors.lavenderTint, borderWidth: 1, borderColor: on ? colors.brand : 'transparent', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
      {!!icon && <Icon name={icon} size={14} color={on ? colors.onBrand : colors.sub} />}
      <Text style={{ color: on ? colors.onBrand : colors.ink, fontSize: 13, fontWeight: '500' }}>{label}</Text>
    </Pressable>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginHorizontal: space.lg, marginTop: space.xl, marginBottom: space.md }}>
      <Text accessibilityRole="header" style={{ fontSize: 20, fontFamily: DISPLAY, color: colors.ink, flexShrink: 1 }}>{title}</Text>
      {!!action && <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button"><Text style={{ color: colors.brand, fontSize: 13, fontWeight: '600' }}>{action} ›</Text></Pressable>}
    </View>
  );
}

export function SearchBar({ value, onChangeText, placeholder, onFocus, onBlur, onSubmit, busy }: { value: string; onChangeText: (t: string) => void; placeholder: string; onFocus?: () => void; onBlur?: () => void; onSubmit?: () => void; busy?: boolean } & Partial<TextInputProps>) {
  const reduce = useReduceMotion();
  const f = useRef(new Animated.Value(0)).current;
  const to = (x: number) => { if (!reduce) Animated.timing(f, { toValue: x, duration: dur.tap, useNativeDriver: false }).start(); };
  return (
    <Animated.View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: rounds.lg, backgroundColor: colors.card, borderWidth: 1.5, paddingHorizontal: space.md,
      borderColor: f.interpolate({ inputRange: [0, 1], outputRange: [colors.line, colors.brand] }) }}>
      <Icon name="search" size={20} color={busy ? colors.brand : colors.sub} />
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.sub} autoCorrect={false} returnKeyType="search" accessibilityLabel={placeholder}
        onFocus={() => { to(1); onFocus?.(); }} onBlur={() => { to(0); onBlur?.(); }} onSubmitEditing={onSubmit}
        style={{ flex: 1, paddingVertical: 12, paddingHorizontal: space.sm, fontSize: 16, color: colors.ink }} />
      {!!value && <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Aramayı temizle"><Icon name="close" size={18} color={colors.sub} /></Pressable>}
    </Animated.View>
  );
}

export function ProgressBar({ value, height = 6, style }: { value: number; height?: number; style?: StyleProp<ViewStyle> }) {
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }} style={[{ height, borderRadius: height / 2, backgroundColor: colors.line, overflow: 'hidden' }, style]}>
      <View style={{ width: `${v * 100}%`, height, borderRadius: height / 2, backgroundColor: colors.brand }} />
    </View>
  );
}

export function StatusPill({ completed }: { completed: boolean }) {
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: rounds.pill, backgroundColor: completed ? colors.brand : colors.tint }}>
      <Text style={{ fontSize: 10, fontWeight: '700', color: completed ? colors.onBrand : colors.brandDark }}>{completed ? 'Tamamlandı' : 'Devam ediyor'}</Text>
    </View>
  );
}

export function SegmentedToggle<T extends string>({ value, options, onChange }: { value: T; options: { v: T; icon: IconName; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', borderRadius: rounds.md, backgroundColor: colors.bg2, borderWidth: 1, borderColor: colors.line, padding: 2 }}>
      {options.map((o) => (
        <Pressable key={o.v} onPress={() => onChange(o.v)} accessibilityRole="button" accessibilityLabel={o.label} accessibilityState={{ selected: value === o.v }} style={{ width: 40, height: 36, borderRadius: rounds.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: value === o.v ? colors.card : 'transparent' }}>
          <Icon name={o.icon} size={18} color={value === o.v ? colors.brand : colors.sub} />
        </Pressable>))}
    </View>
  );
}

/** Etiketli (ikon + yazı) sekme geçişi: Kitaplar | Topluluk gibi ana bölümler için. */
export function TextSegment<T extends string>({ value, options, onChange }: { value: T; options: { v: T; icon: IconName; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderRadius: rounds.lg, backgroundColor: colors.bg2, borderWidth: 1, borderColor: colors.line, padding: 3 }}>
      {options.map((o) => {
        const on = value === o.v;
        return (
          <Pressable key={o.v} onPress={() => onChange(o.v)} accessibilityRole="tab" accessibilityLabel={o.label} accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 40, borderRadius: rounds.md, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.brand : 'transparent' }}>
            <Icon name={o.icon} size={18} color={on ? colors.onBrand : colors.sub} />
            <Text style={{ color: on ? colors.onBrand : colors.sub, fontWeight: '700' }}>{o.label}</Text>
          </Pressable>);
      })}
    </View>
  );
}

/** Alttan açılan panel (filtreler vb.). Hareket azaltıldıysa animasyonsuz. */
export function BottomSheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const reduce = useReduceMotion(); const { height } = useWindowDimensions(); const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setKb(e.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) { setMounted(true); setKb(Keyboard.metrics?.()?.height ?? 0); if (reduce) v.setValue(1); else Animated.timing(v, { toValue: 1, duration: dur.modal, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }
    else if (mounted) { if (reduce) { v.setValue(0); setMounted(false); } else Animated.timing(v, { toValue: 0, duration: dur.icon - 10, useNativeDriver: true }).start(() => setMounted(false)); }
  }, [visible]); // eslint-disable-line
  if (!mounted) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={{ flex: 1, backgroundColor: '#000A', opacity: v }}><Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Kapat" accessibilityRole="button" /></Animated.View>
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: kb, maxHeight: (height - kb) * 0.9, backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: (kb ? 0 : insets.bottom) + space.lg,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [height * 0.6, 0] }) }] }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.line, marginTop: 8 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingVertical: space.md }}>
          <Text accessibilityRole="header" style={{ fontSize: 18, fontFamily: DISPLAY, color: colors.ink }}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kapat"><Icon name="close" size={22} color={colors.sub} /></Pressable>
        </View>
        <View style={{ paddingHorizontal: space.lg }}>{children}</View>
      </Animated.View>
    </Modal>
  );
}

// ——— Toast ———
let push: ((m: string, kind: 'ok' | 'error') => void) | null = null;
export const toast = (m: string, kind: 'ok' | 'error' = 'ok') => push?.(m, kind);
export function ToastHost() {
  const [t, setT] = useState<{ m: string; kind: 'ok' | 'error'; n: number } | null>(null);
  const v = useRef(new Animated.Value(0)).current; const insets = useSafeAreaInsets(); const reduce = useReduceMotion();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    push = (m, kind) => {
      setT({ m, kind, n: Date.now() }); clearTimeout(timer);
      if (reduce) v.setValue(1); else Animated.timing(v, { toValue: 1, duration: dur.card, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      timer = setTimeout(() => Animated.timing(v, { toValue: 0, duration: dur.card, useNativeDriver: true }).start(() => setT(null)), 2600);
    };
    return () => { push = null; clearTimeout(timer); };
  }, [reduce, v]);
  if (!t) return null;
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', left: space.lg, right: space.lg, bottom: insets.bottom + 90, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
      <View style={{ backgroundColor: t.kind === 'error' ? colors.danger : colors.brand, paddingVertical: 12, paddingHorizontal: 16, borderRadius: rounds.md }}>
        <Text style={{ color: colors.onBrand, fontWeight: '600', textAlign: 'center' }}>{t.m}</Text>
      </View>
    </Animated.View>
  );
}

// ——— Kartlar ———
export function AuthorCard({ a, onPress }: { a: { id: string; username: string; display_name?: string | null; avatar_url: string | null; book_count?: number }; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${a.display_name ?? a.username} profili`} style={{ width: 96, alignItems: 'center' }}>
      <Avatar url={a.avatar_url} name={a.username} size={64} />
      <Text numberOfLines={1} style={{ color: colors.ink, fontWeight: '600', marginTop: 6, fontSize: 12 }}>{a.display_name ?? a.username}</Text>
      <Text numberOfLines={1} style={{ color: colors.sub, fontSize: 11 }}>{a.book_count ?? 0} kitap</Text>
    </PressableScale>
  );
}

/** Liste görünümünde kitap satırı (Keşfet). */
export function BookListItem({ book, onPress }: { book: Book; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={book.title} scaleTo={0.985} style={{ flexDirection: 'row', gap: space.md, padding: space.md, backgroundColor: colors.card, borderRadius: rounds.lg, borderWidth: 1, borderColor: colors.line }}>
      <Cover url={book.cover_url} title={book.title} w={64} />
      <View style={{ flex: 1, justifyContent: 'center', gap: 3 }}>
        <Text numberOfLines={2} style={{ fontFamily: DISPLAY, color: colors.ink, fontSize: 15, lineHeight: 20 }}>{book.title}</Text>
        <Text numberOfLines={1} style={{ color: colors.sub, fontSize: 12 }}>@{book.profiles?.username}{book.book_categories?.name ? ` · ${book.book_categories.name}` : ''}</Text>
        <Stats size={12} items={[{ icon: 'eye', n: compact(book.read_count), label: 'okunma' }, { icon: 'heart', n: compact(book.like_count), label: 'beğeni' }, { icon: 'list', n: `${book.chapter_count} bölüm`, label: 'bölüm' }]} />
        <StatusPill completed={book.status === 'completed'} />
      </View>
    </PressableScale>
  );
}

export function ChapterListItem({ n, title, meta, read, onPress }: { n: number; title: string; meta: string; read?: boolean; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${n}. bölüm, ${title}`} scaleTo={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, marginHorizontal: space.lg, borderBottomWidth: 1, borderColor: colors.line }}>
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: read ? colors.brand : colors.tint, alignItems: 'center', justifyContent: 'center' }}>
        {read ? <Icon name="check" size={16} color="#fff" /> : <Text style={{ color: colors.brandDark, fontWeight: '700', fontSize: 12 }}>{n}</Text>}
      </View>
      <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: colors.ink, fontWeight: '600' }}>{title}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>{meta}</Text></View>
    </PressableScale>
  );
}

export function NotificationItem({ icon, text, time, unread, onPress }: { icon: IconName; text: string; time: string; unread: boolean; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" scaleTo={0.985} style={{ padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line, backgroundColor: unread ? colors.tint : 'transparent' }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={19} color={colors.brand} /></View>
      <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: unread ? '600' : '400' }}>{text}</Text><Text style={{ color: colors.sub, fontSize: 12, marginTop: 2 }}>{time}</Text></View>
      {unread && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand }} />}
    </PressableScale>
  );
}

/** Satır içi ikon + metin (emoji yerine). */
export function IText({ icon, children, color, size = 14, style, fs }: { icon: IconName; children: React.ReactNode; color?: string; size?: number; style?: StyleProp<ViewStyle>; fs?: number }) {
  const c = color ?? colors.ink;
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 6 }, style]}><Icon name={icon} size={size} color={c} /><Text style={{ color: c, fontSize: fs }}>{children}</Text></View>;
}
/** Onay kutusu satırı (☑/☐ yerine). */
export function CheckRow({ on, label, color, onPress, style }: { on: boolean; label: string; color?: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const c = color ?? colors.ink;
  return <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} hitSlop={6} style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34 }, style]}><Icon name={on ? 'checkbox' : 'square'} size={20} color={c} /><Text style={{ color: c }}>{label}</Text></Pressable>;
}

/** Otomatik kaydetme göstergesi: yalnızca gerçek kayıt durumunu yansıtır (kaydediliyor / kaydedildi / kaydedilmedi / hata). */
export function SaveStatus({ state, dirty, saved }: { state: 'idle' | 'saving' | 'error'; dirty: boolean; saved: Date | null }) {
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (state !== 'saving' || reduce) { pulse.setValue(1); return; }
    const a = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 0.35, duration: dur.pulse / 2, useNativeDriver: true }), Animated.timing(pulse, { toValue: 1, duration: dur.pulse / 2, useNativeDriver: true })]));
    a.start(); return () => a.stop();
  }, [state, reduce]); // eslint-disable-line
  const k = state === 'saving' ? 'saving' : state === 'error' ? 'error' : dirty ? 'dirty' : saved ? 'saved' : 'none';
  if (k === 'none') return null;
  const cfg = { saving: { i: 'clock' as IconName, c: colors.sub, t: 'Kaydediliyor' }, error: { i: 'warning' as IconName, c: colors.danger, t: 'Kaydedilemedi' }, dirty: { i: 'edit' as IconName, c: colors.sub, t: 'Kaydedilmedi' }, saved: { i: 'ok' as IconName, c: colors.sageText, t: 'Kaydedildi' } }[k];
  return (
    <Animated.View accessibilityLiveRegion="polite" accessibilityLabel={cfg.t} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, opacity: pulse }}>
      <Icon name={cfg.i} size={14} color={cfg.c} /><Text style={{ color: cfg.c, fontSize: 12, fontWeight: '600' }}>{cfg.t}</Text>
    </Animated.View>
  );
}
