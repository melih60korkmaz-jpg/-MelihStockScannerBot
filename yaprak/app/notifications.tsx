import React, { useEffect } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ErrorState } from '../src/components/ui';
import { EmptyArt } from '../src/components/Illustrations';
import { FadeIn, ListSkeleton, PressableScale } from '../src/components/Motion';
import { Icon, IconName } from '../src/components/Icon';
import * as api from '../src/lib/api';
import { useAsync } from '../src/lib/useAsync';
import { colors } from '../src/lib/theme';
import { dateTR } from '../src/lib/format';

const TEXT: Record<string, string> = { follow: 'seni takip etmeye başladı', book_like: 'kitabını beğendi', comment: 'kitabına yorum yaptı', // bölüm yorumu için aşağıda ayrıca ele alınır
   new_chapter: 'yeni bir bölüm yayımladı', new_book: 'yeni bir kitap yayımladı', chapter_comment: 'bölümüne yorum yaptı', badge: 'yeni bir rozet kazandın 🎉', goal: 'haftalık okuma hedefine ulaştın 🎉', club: 'kulübünde yeni bir gelişme var' };

const ICON: Record<string, IconName> = { follow: 'user', book_like: 'heart', comment: 'message', new_chapter: 'book', new_book: 'book', badge: 'sparkle', goal: 'check', club: 'leaf' };

export default function Notifications() {
  const router = useRouter();
  const n = useAsync(api.listNotifications, []);
  useEffect(() => { if (n.data?.some((x) => !x.read)) api.markAllRead().catch(() => {}); }, [n.data]);
  if (n.error) return <ErrorState message={n.error} onRetry={n.reload} />;
  if (n.loading && !n.data) return <ListSkeleton />;
  return (
    <FlatList data={n.data ?? []} keyExtractor={(x) => x.id} initialNumToRender={10} windowSize={7}
      ListEmptyComponent={<EmptyArt kind="bell" title="Henüz bildirimin yok" text="Biri seni takip ettiğinde, kitabını beğendiğinde ya da yorum yaptığında burada göreceksin." />}
      renderItem={({ item: x, index }) => (
        <FadeIn delay={Math.min(index, 8) * 45}>
          <PressableScale onPress={() => x.book_id && router.push(`/book/${x.book_id}`)} accessibilityRole="button" scaleTo={0.985}
            style={{ padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line, backgroundColor: x.read ? 'transparent' : colors.tint }}>
            <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}><Icon name={ICON[x.type] ?? 'bell'} size={18} color={colors.brand} fill={x.type === 'book_like'} /></View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.ink }}>{x.actor ? `@${x.actor.username} ` : ''}{x.type === 'comment' && x.chapter_id ? 'bölümüne yorum yaptı' : TEXT[x.type] ?? x.type}{x.books?.title ? ` · “${x.books.title}”` : ''}</Text>
              <Text style={{ color: colors.sub, fontSize: 12, marginTop: 2 }}>{dateTR(x.created_at)}</Text>
            </View>
            {!x.read && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand }} />}
          </PressableScale>
        </FadeIn>
      )} />
  );
}
