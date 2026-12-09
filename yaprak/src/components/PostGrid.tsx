import React from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { EmptyArt } from './Illustrations';
import type { CommunityPost } from '../lib/community';
import { colors } from '../lib/theme';
import { useSignedUrls } from '../lib/signed';

/** Profil gönderi galerisi: 3 sütun; görseli olmayan gönderi metin karosu olarak görünür. */
export function PostGrid({ items, loading, error, mine, tab }: { items?: CommunityPost[]; loading: boolean; error: string | null; mine: boolean; tab: 'posts' | 'tagged' }) {
  const firsts = (items ?? []).map((p) => p.media[0]).filter((u): u is string => !!u);
  const signed = useSignedUrls(firsts); const signedOf = new Map(firsts.map((u, i) => [u, signed[i] ?? '']));
  const router = useRouter(); const { width } = useWindowDimensions(); const sz = (Math.min(width, 780) - 32 - 8) / 3;
  if (error) return <Text style={{ color: colors.sub, textAlign: 'center', padding: 24 }}>{error}</Text>;
  if (!items) return <Text style={{ color: colors.sub, textAlign: 'center', padding: 24 }}>{loading ? 'Yükleniyor…' : ''}</Text>;
  if (!items.length) return <EmptyArt kind="books" title={tab === 'posts' ? (mine ? 'Henüz paylaşım yapmadın' : 'Henüz paylaşım yok') : 'Etiketlendiği paylaşım yok'} text={tab === 'posts' ? 'Gizli hesapların gönderileri yalnızca takipçilerine görünür.' : 'Bu kişiden bahsedilen ya da etiketlenen paylaşımlar burada listelenir.'} />;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingHorizontal: 16 }}>
      {items.map((p) => (
        <Pressable key={p.id} onPress={() => router.push(`/post/${p.id}`)} accessibilityRole="link" accessibilityLabel={`Paylaşım: ${p.body.slice(0, 60)}`} style={{ width: sz, height: sz, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.lavenderTint }}>
          {p.media[0] ? <Image source={{ uri: signedOf.get(p.media[0]) || undefined }} style={{ width: sz, height: sz }} contentFit="cover" cachePolicy="memory-disk" recyclingKey={p.id} />
            : <View style={{ flex: 1, padding: 8, justifyContent: 'center' }}><Text numberOfLines={5} style={{ color: colors.ink, fontSize: 12 }}>{p.body}</Text></View>}
          {p.media.length > 1 && <Text style={{ position: 'absolute', right: 6, top: 4, color: '#fff', fontSize: 12 }}>▣</Text>}
        </Pressable>))}
    </View>
  );
}
