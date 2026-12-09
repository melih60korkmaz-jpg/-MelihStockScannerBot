import { RichText } from './RichText';
import React, { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Share, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Avatar } from './ui';
import { Icon } from './Icon';
import { LikeButton } from './Motion';
import * as api from '../lib/api';
import * as v2 from '../lib/api2';
import { KIND_LABEL, setPostSaved, type CommunityPost } from '../lib/community';
import { friendly } from '../lib/useAsync';
import { colors, rounds, shadow } from '../lib/theme';
import { dateTR } from '../lib/format';
import { useThemeMode } from '../lib/themeContext';
import { useSignedUrls } from '../lib/signed';

/** Yatay kaydırmalı görsel galerisi; dokununca tam ekran görüntüleyici açılır. */
export function ImageGallery({ urls: rawUrls, width }: { urls: string[]; width: number }) {
  const urls = useSignedUrls(rawUrls);
  const [page, setPage] = useState(0); const [open, setOpen] = useState<number | null>(null);
  const { width: sw, height: sh } = useWindowDimensions();
  if (!urls.length) return null;
  const h = Math.min(Math.round(width * 1.15), 540);
  return (
    <View>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ width, height: h, borderRadius: rounds.lg, overflow: 'hidden' }}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {urls.map((u, i) => (
          <Pressable key={u} onPress={() => setOpen(i)} accessibilityRole="imageButton" accessibilityLabel={`Görsel ${i + 1} / ${urls.length}, büyütmek için dokun`}>
            <Image source={{ uri: u }} style={{ width, height: h, backgroundColor: colors.line }} contentFit="cover" cachePolicy="memory-disk" transition={220} recyclingKey={u} />
          </Pressable>))}
      </ScrollView>
      {urls.length > 1 && <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 8 }}>
        {urls.map((u, i) => <View key={u} style={{ width: i === page ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: i === page ? colors.brand : colors.line }} />)}
      </View>}
      <Modal visible={open !== null} transparent animationType="fade" onRequestClose={() => setOpen(null)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: colors.overlay }}>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: (open ?? 0) * sw, y: 0 }}>
            {urls.map((u) => <Pressable key={u} onPress={() => setOpen(null)} style={{ width: sw, height: sh, justifyContent: 'center' }}><Image source={{ uri: u }} style={{ width: sw, height: sh * 0.8 }} contentFit="contain" /></Pressable>)}
          </ScrollView>
          <Pressable onPress={() => setOpen(null)} accessibilityRole="button" accessibilityLabel="Kapat" hitSlop={12} style={{ position: 'absolute', top: 54, right: 20, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={22} color="#fff" />
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

export function PostCard({ post, me, width, onChanged }: { post: CommunityPost; me: string; width: number; onChanged?: () => void }) {
  const router = useRouter(); const { dark } = useThemeMode();
  const [saved, setSaved] = useState(post.saved);
  const mine = post.author_id === me;
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  const toggleSave = async () => { const next = !saved; setSaved(next); try { await setPostSaved(post.id, me, next); } catch (e) { setSaved(!next); Alert.alert('Kaydedilemedi', friendly(e)); } };
  const askDelete = () => Alert.alert('Gönderi silinsin mi?', 'Bu işlem geri alınamaz.', [
    { text: 'Vazgeç', style: 'cancel' },
    { text: 'Sil', style: 'destructive', onPress: () => guard(async () => { await v2.deletePost(post.id); onChanged?.(); }) }]);
  const doReport = () => guard(async () => { await api.report(me, 'post', post.id, 'Uygunsuz gönderi'); Alert.alert('Teşekkürler', 'Bildiriminiz moderatörlere iletildi.'); });
  const menu = () => Alert.alert('Gönderi', undefined, [
    { text: 'Aç', onPress: () => router.push(`/post/${post.id}`) },
    mine ? { text: 'Sil', style: 'destructive', onPress: askDelete } : { text: 'Bildir', onPress: doReport },
    { text: 'Vazgeç', style: 'cancel' }]);
  const share = () => guard(async () => { await Share.share({ message: `@${post.username} Sayfiye’de paylaştı:\n\n“${post.body.slice(0, 300)}”` }); });
  return (
    <View style={[{ backgroundColor: colors.card, borderRadius: rounds.lg, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 10, marginBottom: 14, width }, shadow(dark)]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable onPress={() => router.push(`/user/${post.author_id}`)} accessibilityRole="button" accessibilityLabel={`${post.username} profili`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <Avatar url={post.avatar_url} name={post.username} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }} numberOfLines={1}>@{post.username}</Text>
            <Text style={{ color: colors.sub, fontSize: 12 }}>{KIND_LABEL[post.kind] ?? post.kind} · {dateTR(post.created_at)}{post.edited_at ? ' · düzenlendi' : ''}</Text>
          </View>
        </Pressable>
        <Pressable onPress={menu} hitSlop={12} accessibilityRole="button" accessibilityLabel="Gönderi seçenekleri" style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="more" size={22} color={colors.sub} /></Pressable>
      </View>
      {!!post.book_title && (
        <Pressable onPress={() => router.push(`/book/${post.book_id}`)} accessibilityRole="button" accessibilityLabel={`Kitap: ${post.book_title}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: colors.lavenderTint, borderRadius: 14, paddingVertical: 7, paddingHorizontal: 12, minHeight: 36 }}>
          <Icon name="book" size={16} color={colors.brand} /><Text style={{ color: colors.brand, fontWeight: '600', maxWidth: width - 100 }} numberOfLines={1}>{post.book_title}</Text>
        </Pressable>)}
      <Pressable onPress={() => router.push(`/post/${post.id}`)}><RichText text={post.body} style={{ color: colors.ink, lineHeight: 22, fontSize: 16 }} numberOfLines={8} /></Pressable>
      {(!!post.place || post.pinned || post.visibility === 'followers') && <Text style={{ color: colors.sub, fontSize: 12 }}>{post.pinned ? '📌 Sabitlenmiş  ' : ''}{post.place ? `📍 ${post.place}  ` : ''}{post.visibility === 'followers' ? '🔒 Takipçilere özel' : ''}</Text>}
      {!!post.tagged_username && <Pressable onPress={() => post.tagged_author_id && router.push(`/user/${post.tagged_author_id}`)}><Text style={{ color: colors.sub, fontSize: 13 }}>Etiketlenen yazar: <Text style={{ color: colors.brand, fontWeight: '600' }}>@{post.tagged_username}</Text></Text></Pressable>}
      <ImageGallery urls={post.media} width={width - 30} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <LikeButton liked={post.liked} count={post.like_count} onPress={() => v2.setPostLike(post.id, me, !post.liked)} />
        <Pressable onPress={() => router.push(`/post/${post.id}`)} accessibilityRole="button" accessibilityLabel={`${post.comment_count} yorum, yorumları aç`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 10 }}>
          <Icon name="message" size={20} color={colors.brand} /><Text style={{ color: colors.brand, fontWeight: '600' }}>{post.comment_count}</Text>
        </Pressable>
        <Pressable onPress={toggleSave} accessibilityRole="button" accessibilityState={{ selected: saved }} accessibilityLabel={saved ? 'Kaydedilenlerden çıkar' : 'Kaydet'} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bookmark" size={20} color={saved ? colors.blush : colors.brand} fill={saved} />
        </Pressable>
        <Pressable onPress={share} accessibilityRole="button" accessibilityLabel="Paylaş" style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="share" size={20} color={colors.brand} /></Pressable>
      </View>
    </View>
  );
}
