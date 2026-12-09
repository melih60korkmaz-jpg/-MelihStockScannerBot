import React, { useEffect } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/lib/auth';
import { ErrorState } from '../src/components/ui';
import { EmptyArt } from '../src/components/Illustrations';
import { FadeIn, ListSkeleton, PressableScale } from '../src/components/Motion';
import { Icon, IconName } from '../src/components/Icon';
import * as api from '../src/lib/api';
import { useAsync } from '../src/lib/useAsync';
import { colors } from '../src/lib/theme';
import { dateTR } from '../src/lib/format';

const TEXT: Record<string, string> = { group_invite: 'seni bir gruba davet etti', book_comment_like: 'yorumunu beğendi', book_comment_reply: 'yorumunu yanıtladı', follow: 'seni takip etmeye başladı', book_like: 'kitabını beğendi', comment: 'kitabına yorum yaptı', // bölüm yorumu için aşağıda ayrıca ele alınır
   new_chapter: 'yeni bir bölüm yayımladı', beta_invite: 'seni beta okuyucu olarak davet etti', beta_note: 'taslağına beta notu bıraktı', support_reply: 'destek mesajına yanıt verdi', sanction: 'hesabına bir sohbet yaptırımı uyguladı', dm: 'sana mesaj gönderdi', group_reply: 'sohbette mesajını yanıtladı', group_announce: 'bir grupta duyuru yaptı', friend_request: 'sana arkadaşlık isteği gönderdi', friend_accept: 'arkadaşlık isteğini kabul etti', story_views: 'hikâyen görüntülendi', follow_request: 'seni takip etmek istiyor', post_like: 'gönderini beğendi', comment_reply: 'yorumuna yanıt verdi', mention: 'senden bahsetti', follow_accept: 'takip isteğini kabul etti', story_react: 'hikâyene tepki verdi', support_new: 'yöneticiye yeni bir destek mesajı gönderdi', appeal_result: 'kitabın için yaptığın itiraz sonuçlandı', new_book: 'yeni bir kitap yayımladı', chapter_comment: 'bölümüne yorum yaptı', badge: 'yeni bir rozet kazandın', goal: 'haftalık okuma hedefine ulaştın', goal_day: 'bugünkü okuma hedefine ulaştın', contest: 'katıldığın yarışmanın sonuçları açıklandı', collab: 'ortak yazarlık hakkında bir gelişme var', post_comment: 'gönderine yorum yaptı', garden: 'bahçeni ziyaret etti', club: 'kulübünde yeni bir gelişme var' };

const ICON: Record<string, IconName> = { group_invite: 'users', book_comment_like: 'heart', book_comment_reply: 'message', follow: 'user', book_like: 'heart', comment: 'message', new_chapter: 'book', new_book: 'book', beta_invite: 'glasses', beta_note: 'message', support_reply: 'message', sanction: 'flag', dm: 'message', group_reply: 'message', group_announce: 'message', friend_request: 'user', friend_accept: 'user', story_views: 'eye', follow_request: 'userplus', post_like: 'heart', comment_reply: 'message', mention: 'user', follow_accept: 'user', story_react: 'heart', support_new: 'message', appeal_result: 'flag', badge: 'sparkle', goal: 'check', goal_day: 'check', contest: 'sparkle', collab: 'user', post_comment: 'message', garden: 'leaf', club: 'leaf' };

export default function Notifications() {
  const router = useRouter(); const { userId } = useAuth();
  const go = (x: api.Notif) => {
    if (x.type === 'goal' || x.type === 'goal_day') return router.push('/goals');
    if (x.type === 'contest' && x.ref_id) return router.push(`/contests/${x.ref_id}`);
    if (x.type === 'post_comment' && x.ref_id) return router.push(`/post/${x.ref_id}`);
    if (x.type === 'garden') return router.push(`/garden/${userId}`);
    if (x.type === 'club' && x.ref_id) return router.push(`/clubs/${x.ref_id}`);
    if (x.type === 'collab') return router.push('/(tabs)/write');
    if (x.type === 'beta_invite') return router.push('/beta');
    if (x.type === 'support_reply') return router.push('/support');
    if (x.type === 'sanction' || (x.type === 'appeal_result' && !x.book_id)) return router.push('/sanctions');
    if (x.type === 'dm' && x.ref_id) return router.push(`/messages/${x.ref_id}`);
    if ((x.type === 'group_reply' || x.type === 'group_announce') && x.ref_id) return router.push(`/messages/group/${x.ref_id}`);
    if (x.type === 'mention' && x.badge_key === 'story' && x.actor?.id) return router.push({ pathname: '/story/view', params: { author: x.actor.id } });
    if ((x.type === 'post_like' || x.type === 'comment_reply' || x.type === 'mention') && x.ref_id) return router.push(`/post/${x.ref_id}`);
    if ((x.type === 'book_comment_like' || x.type === 'book_comment_reply' || x.type === 'comment') && x.chapter_id) return router.push(`/read/${x.chapter_id}`);
    if (x.type === 'group_invite') return router.push('/messages/groups');
    if (x.type === 'follow_request') return router.push('/follow-requests');
    if (x.type === 'story_views' || x.type === 'story_react') return router.push({ pathname: '/story/view', params: { author: userId! } });
    if (x.type === 'friend_request' || x.type === 'friend_accept') return router.push('/messages/friends');
    if (x.type === 'support_new') return router.push('/admin');
    if (x.type === 'appeal_result' && x.book_id) return router.push({ pathname: '/write/book', params: { id: x.book_id } });
    if (x.type === 'beta_note' && x.book_id) return router.push({ pathname: '/write/beta', params: { id: x.book_id } });
    if (x.book_id) return router.push(`/book/${x.book_id}`);
  };
  const n = useAsync(api.listNotifications, []);
  useEffect(() => { if (n.data?.some((x) => !x.read)) api.markAllRead().catch(() => {}); }, [n.data]);
  if (n.error) return <ErrorState message={n.error} onRetry={n.reload} />;
  if (n.loading && !n.data) return <ListSkeleton />;
  return (
    <FlatList data={n.data ?? []} keyExtractor={(x) => x.id} initialNumToRender={10} windowSize={7}
      ListEmptyComponent={<EmptyArt kind="bell" title="Henüz bildirimin yok" text="Biri seni takip ettiğinde, kitabını beğendiğinde ya da yorum yaptığında burada göreceksin." />}
      renderItem={({ item: x, index }) => (
        <FadeIn delay={Math.min(index, 8) * 45}>
          <PressableScale onPress={() => go(x)} accessibilityRole="button" scaleTo={0.985}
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
