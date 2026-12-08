import React, { useEffect } from 'react';
import { FlatList, Pressable, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Empty, ErrorState, Loading } from '../src/components/ui';
import * as api from '../src/lib/api';
import { useAsync } from '../src/lib/useAsync';
import { colors } from '../src/lib/theme';
import { dateTR } from '../src/lib/format';

const TEXT: Record<string, string> = { follow: 'seni takip etmeye başladı', book_like: 'kitabını beğendi', comment: 'kitabına yorum yaptı', // bölüm yorumu için aşağıda ayrıca ele alınır
   new_chapter: 'yeni bir bölüm yayımladı', new_book: 'yeni bir kitap yayımladı', chapter_comment: 'bölümüne yorum yaptı', badge: 'yeni bir rozet kazandın 🎉', goal: 'haftalık okuma hedefine ulaştın 🎉', club: 'kulübünde yeni bir gelişme var' };

export default function Notifications() {
  const router = useRouter();
  const n = useAsync(api.listNotifications, []);
  useEffect(() => { if (n.data?.some((x) => !x.read)) api.markAllRead().catch(() => {}); }, [n.data]);
  if (n.error) return <ErrorState message={n.error} onRetry={n.reload} />;
  if (n.loading && !n.data) return <Loading />;
  return (
    <FlatList data={n.data ?? []} keyExtractor={(x) => x.id} ListEmptyComponent={<Empty text="Henüz bildirimin yok." />}
      renderItem={({ item: x }) => (
        <Pressable onPress={() => x.book_id && router.push(`/book/${x.book_id}`)} style={{ padding: 14, borderBottomWidth: 1, borderColor: colors.line, backgroundColor: x.read ? 'transparent' : colors.tint }}>
          <Text style={{ color: colors.ink }}>{x.actor ? `@${x.actor.username} ` : ''}{x.type === 'comment' && x.chapter_id ? 'bölümüne yorum yaptı' : TEXT[x.type] ?? x.type}{x.books?.title ? ` · “${x.books.title}”` : ''}</Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{dateTR(x.created_at)}</Text>
        </Pressable>
      )} />
  );
}
