import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { Button, Cover, Empty, ErrorState, H, Loading, Stats } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { compact, dateTR } from '../../src/lib/format';
import { BookRow } from '../../src/components/BookRow';
import * as offline from '../../src/lib/offline';
import { FadeIn, FollowButton, LikeButton, PopCheck, ShelfButton } from '../../src/components/Motion';
import { DISPLAY } from '../../src/lib/fonts';
import { Icon } from '../../src/components/Icon';
import { createStory } from '../../src/lib/stories';
import { CheckRow, IText, toast } from '../../src/components/kit';
import { useBusy } from '../../src/lib/useBusy';
import * as a3 from '../../src/lib/api3';
import * as v2 from '../../src/lib/api2';

export default function BookDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const router = useRouter();
  const book = useAsync(() => api.getBook(id), [id]);
  const chapters = useAsync(() => api.listChapters(id), [id]);
  const tags = useAsync(() => api.getTags(id), [id]);
  const liked = useAsync(() => api.isLiked(userId!, id), [id, userId]);
  const progress = useAsync(() => api.getProgress(id), [id]);
  const comments = useAsync(() => api.listComments(id), [id]);
  const shelves = useAsync(api.myShelves, []);
  const inShelves = useAsync(() => api.shelvesContaining(id), [id]);
  const following = useAsync(async () => (book.data ? api.isFollowing(userId!, book.data.author_id) : false), [book.data?.author_id, userId]);
  const similar = useAsync(async () => (book.data?.category_id ? (await api.listBooks({ categoryId: book.data.category_id, sort: 'popular' })).filter((b) => b.id !== id) : []), [book.data?.category_id]);
  const bonus = useAsync(() => a3.bonusContents(id), [id]);
  const myStars = useAsync(() => api.myRating(userId!, id), [id, userId]);
  const dl = useAsync(() => offline.isDownloaded(id), [id]);
  const role = useAsync(() => api.myRole(userId!), [userId]);
  const picked = useAsync(() => api.isPicked(id), [id]);
  const collabs = useAsync(() => v2.bookCollaborators(id), [id]);
  const chars = useAsync(() => v2.characters(id), [id]);
  const world = useAsync(() => a3.worldEntries(id), [id]);
  const ser = useAsync(async () => (book.data?.series_id ? { s: await a3.getSeries(book.data.series_id), books: await a3.seriesBooks(book.data.series_id) } : null), [book.data?.series_id]);
  const rels = useAsync(() => v2.relations(id), [id]);
  const quotes = useAsync(() => v2.bookQuotes(id), [id]);
  const disc = useAsync(() => v2.bookDiscussions(id), [id]);
  const recs = useAsync(() => v2.bookRecommendations(id), [id]);
  const interactive = useAsync(() => v2.bookIsInteractive(id), [id]);
  const [dlBusy, setDlBusy] = useState(false);
  const [sending, lockSend] = useBusy();
  const replies = useAsync(() => api.listReplies(id, (comments.data ?? []).map((c) => c.id)), [id, comments.data]);
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const [text, setText] = useState(''); const [shelfOpen, setShelfOpen] = useState(false);
  const [spoil, setSpoil] = useState(false); const [openSp, setOpenSp] = useState<Record<string, boolean>>({}); const [allCc, setAllCc] = useState(false);
  const cc = useAsync(() => a3.chapterComments(id, allCc), [id, allCc]);

  if (book.loading && !book.data) return <Loading />;
  if (book.error || !book.data) return <ErrorState message={book.error ?? 'Kitap bulunamadı'} onRetry={book.reload} />;
  const b = book.data;
  const mine = b.author_id === userId;
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  const firstCh = chapters.data?.[0];
  const resumeCh = progress.data?.chapter_id ?? firstCh?.id;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <Stack.Screen options={{ title: b.title }} />
      <FadeIn style={{ alignItems: 'center', padding: 16 }}>
        <Cover url={b.cover_url} title={b.title} w={190} />
        <Text accessibilityRole="header" style={{ fontSize: 24, fontFamily: DISPLAY, color: colors.ink, marginTop: 14, textAlign: 'center', lineHeight: 30 }}>{b.title}</Text>
        <Pressable onPress={() => router.push(`/user/${b.author_id}`)}><Text style={{ color: colors.brand, marginTop: 4 }}>@{b.profiles?.username}</Text></Pressable>
        {!!ser.data?.s && <Pressable onPress={() => router.push(`/series/${ser.data!.s!.id}`)} accessibilityRole="link"><Text style={{ color: colors.brand, marginTop: 4, fontWeight: '700' }}>{ser.data.s.title} serisi · Kitap {b.series_order ?? '?'} / {ser.data.books.length}</Text></Pressable>}
        <View style={{ marginTop: 8 }}><Stats items={[{ icon: 'eye', n: compact(b.read_count), label: 'okunma' }, { icon: 'heart', n: compact(b.like_count), label: 'beğeni' }, { icon: 'message', n: compact(b.comment_count), label: 'yorum' }, { icon: 'list', n: `${b.chapter_count} bölüm`, label: 'bölüm sayısı' }]} /></View>
        <Text style={{ color: colors.sub, marginTop: 4 }}>
          {b.book_categories?.name ?? 'Kategorisiz'}{b.sub?.name ? ` › ${b.sub.name}` : ''} · {b.status === 'completed' ? 'Tamamlandı' : 'Devam ediyor'}{b.mature ? ' · 18+' : ''}{b.is_free ? ' · Ücretsiz' : ''}
        </Text>
      </FadeIn>
      {!mine && (
        <View style={{ alignItems: 'center', marginBottom: 12 }}>
          <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 4 }}>{(b.rating_count ?? 0) > 0 ? `${Number(b.rating_avg).toFixed(1)} ortalama · ${b.rating_count} puan` : 'Henüz puan yok'}</Text>
          <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={myStars.data ? `Senin puanın ${myStars.data} yıldız` : 'Puan ver'}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} yıldız ver`} hitSlop={6}
                onPress={() => guard(async () => { await api.rateBook(id, n); await Promise.all([myStars.reload(), book.reload()]); })}>
                <Icon name="star" size={28} color={(myStars.data ?? 0) >= n ? colors.brand : colors.line} fill={(myStars.data ?? 0) >= n} />
              </Pressable>))}
          </View>
          {!!myStars.data && <Pressable onPress={() => guard(async () => { await api.clearRating(userId!, id); await Promise.all([myStars.reload(), book.reload()]); })}><Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>Puanımı kaldır</Text></Pressable>}
        </View>)}
      {((b.age_rating && b.age_rating !== 'all') || b.mature || !!b.content_warning || !!b.content_tags?.length) && (
        <View accessibilityRole="alert" style={{ marginHorizontal: 16, marginBottom: 12, padding: 12, borderRadius: 12, backgroundColor: colors.tint, borderWidth: 1, borderColor: colors.accent }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{b.age_rating && b.age_rating !== 'all' ? `${b.age_rating}+ içerik` : b.mature ? '18+ içerik' : 'İçerik uyarısı'}</Text>
          {!!b.content_tags?.length && <Text style={{ color: colors.ink, marginTop: 2 }}>{b.content_tags.map((t) => api.CONTENT_TAGS[t] ?? t).join(' · ')}</Text>}
          {!!b.content_warning && <Text style={{ color: colors.ink, marginTop: 2 }}>{b.content_warning}</Text>}
        </View>)}
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, flexWrap: 'wrap' }}>
        <Button style={{ flexGrow: 1 }} disabled={!resumeCh} title={progress.data ? 'Okumaya devam et' : 'İlk bölümü oku'} onPress={() => router.push(`/read/${resumeCh}`)} />
        <LikeButton liked={!!liked.data} count={b.like_count} onPress={async () => { await api.setLike(userId!, id, !liked.data); await Promise.all([liked.reload(), book.reload()]); }} />
        <ShelfButton added={!!inShelves.data?.length} onPress={() => setShelfOpen(!shelfOpen)} />
        <Button kind="ghost" title="Paylaş" onPress={() => Share.share({ message: `“${b.title}” — Sayfiye’de oku: sayfiye://book/${b.id}` })} />
        <Button kind="ghost" title="Hikâyemde paylaş" onPress={() => Alert.alert('Hikâyende paylaşılsın mı?', 'Takipçilerin 24 saat boyunca görür.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Paylaş', onPress: async () => { try { await createStory({ kind: 'book', body: b.title, bg: 'plum', ref: b.id, audience: 'followers' }); toast('Hikâyende paylaşıldı'); } catch (e) { Alert.alert('Paylaşılamadı', friendly(e)); } } }])} />
        {!mine && <FollowButton following={!!following.data} label={['Yazarı takip et', 'Takiptesin']} onPress={async () => { try { await api.setFollow(userId!, b.author_id, !following.data); toast(following.data ? 'Takip bırakıldı' : 'Takip edildi ya da istek gönderildi'); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } await following.reload(); }} />}
        <Button kind="ghost" disabled={dlBusy} title={dlBusy ? 'İndiriliyor…' : dl.data ? 'İndirildi (kaldır)' : 'Çevrimdışı indir'} onPress={() => guard(async () => { setDlBusy(true); try { if (dl.data) await offline.removeDownload(id); else await offline.downloadBook(id); await dl.reload(); } finally { setDlBusy(false); } })} />
        {(role.data === 'admin' || role.data === 'moderator') && <Button kind="ghost" title={picked.data ? 'Editör seçkisinden çıkar' : 'Editör seçkisine ekle'} onPress={() => guard(async () => { await api.setPick(id, !picked.data); await picked.reload(); })} />}
        {mine && <Button kind="ghost" title="Düzenle" onPress={() => router.push({ pathname: '/write/book', params: { id } })} />}
      </View>
      {shelfOpen && (
        <View style={{ margin: 16, padding: 12, backgroundColor: colors.card, borderRadius: 12 }}>
          {(shelves.data ?? []).map((s) => {
            const on = inShelves.data?.includes(s.id);
            return <Pressable key={s.id} onPress={() => guard(async () => { await api.toggleShelf(s.id, id, !on); await inShelves.reload(); })} style={{ paddingVertical: 8 }}>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><PopCheck on={!!on} /><Text style={{ color: colors.ink }}>{s.name}</Text></View></Pressable>;
          })}
        </View>
      )}
      {!!collabs.data?.filter((c) => c.status === 'accepted').length && <Text style={{ marginHorizontal: 16, color: colors.sub, textAlign: 'center' }}>Ortak yazarlar: {collabs.data.filter((c) => c.status === 'accepted').map((c) => `@${c.profiles?.username}`).join(', ')}</Text>}
      {!!interactive.data && <IText icon="network" color={colors.brand} style={{ marginHorizontal: 16, marginTop: 6, justifyContent: 'center' }}>Seçimli hikâye: bölüm sonlarında yolunu sen seçersin.</IText>}
      <H>Açıklama</H>
      <Text style={{ marginHorizontal: 16, color: colors.ink, lineHeight: 21 }}>{b.description || 'Açıklama eklenmemiş.'}</Text>
      {!!(bonus.data ?? []).length && <><H>Bonus içerik</H><View style={{ marginHorizontal: 16, gap: 6 }}>{(bonus.data ?? []).map((x) => (
        <Pressable key={x.id} onPress={() => router.push({ pathname: '/bonus/[id]', params: { id: x.id } })} accessibilityRole="button" style={{ backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line, padding: 10 }}>
          <Text style={{ color: colors.brand, fontSize: 12 }}>{a3.ALT_KINDS.find((k) => k[0] === x.kind)?.[1] ?? 'Bonus'}</Text><Text style={{ color: colors.ink, fontWeight: '600' }}>{x.title}</Text></Pressable>))}</View></>}
      {!!b.long_description && <><H>Kitap hakkında</H><Text style={{ marginHorizontal: 16, color: colors.ink, lineHeight: 21 }}>{b.long_description}</Text></>}
      {!!b.language && b.language !== 'tr' && <Text style={{ marginHorizontal: 16, marginTop: 8, color: colors.sub }}>Dil: {({ en: 'English', de: 'Deutsch', fr: 'Français', ar: 'العربية', az: 'Azərbaycanca' } as Record<string, string>)[b.language] ?? b.language}</Text>}
      {!!tags.data?.length && <Text style={{ marginHorizontal: 16, marginTop: 8, color: colors.sub }}>{tags.data.map((t) => `#${t}`).join('  ')}</Text>}
      <H>Bölümler</H>
      {chapters.data?.length ? chapters.data.map((c) => (
        <Pressable key={c.id} onPress={() => router.push(`/read/${c.id}`)} style={{ marginHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.line }}>
          <Text style={{ color: colors.ink, fontWeight: '600' }}>{c.position}. {c.title}</Text>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{dateTR(c.published_at)} · {c.word_count} kelime · Ücretsiz</Text>
          {!!c.summary && <Text style={{ color: colors.sub, fontSize: 12, marginTop: 2 }} numberOfLines={2}>{c.summary}</Text>}
        </Pressable>
      )) : <Empty text="Henüz yayımlanmış bölüm yok." />}
      {!!chars.data?.length && <>
        <H>Karakterler</H>
        {chars.data.map((c) => (
          <View key={c.id} style={{ marginHorizontal: 16, marginBottom: 8, padding: 12, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>{c.name}{c.role ? ` · ${c.role}` : ''}{c.age ? ` · ${c.age}` : ''}</Text>
            {!!c.appearance && <Text style={{ color: colors.sub, marginTop: 2 }}>Görünüş: {c.appearance}</Text>}
            {!!c.personality && <Text style={{ color: colors.sub, marginTop: 2 }}>Kişilik: {c.personality}</Text>}
            {!!c.goals && <Text style={{ color: colors.sub, marginTop: 2 }}>Hedef: {c.goals}</Text>}
            {!!c.traits && <Text style={{ color: colors.sub, marginTop: 2 }}>{c.traits}</Text>}
            {!!c.backstory && <Text style={{ color: colors.ink, marginTop: 4, lineHeight: 20 }}>{c.backstory}</Text>}
            {(rels.data ?? []).filter((r) => r.a_id === c.id || r.b_id === c.id).map((r) => { const other = chars.data!.find((o) => o.id === (r.a_id === c.id ? r.b_id : r.a_id)); return other ? <Text key={r.id} style={{ color: colors.sub, fontSize: 12, marginTop: 2 }}>{other.name}: {r.label}</Text> : null; })}
          </View>))}</>}
      {!!world.data?.some((e) => e.is_public) && <>
        <H>Dünya</H>
        {world.data.filter((e) => e.is_public).map((e) => (
          <View key={e.id} style={{ marginHorizontal: 16, marginBottom: 8, padding: 12, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>{e.name} <Text style={{ color: colors.sub, fontWeight: '400' }}>· {a3.WORLD_KINDS.find((k) => k.k === e.kind)?.label}</Text></Text>
            {!!e.description && <Text style={{ color: colors.ink, marginTop: 4, lineHeight: 20 }}>{e.description}</Text>}
          </View>))}</>}
      {!!quotes.data?.length && <>
        <H>Alıntılar</H>
        {quotes.data.slice(0, 5).map((q) => <Text key={q.id} style={{ marginHorizontal: 16, marginBottom: 8, color: colors.ink, fontStyle: 'italic', lineHeight: 21 }}>“{q.body}” <Text style={{ color: colors.sub, fontStyle: 'normal', fontSize: 12 }}>— @{q.profiles?.username}</Text></Text>)}
        <Pressable onPress={() => router.push({ pathname: '/quotes', params: { bookId: id } })} style={{ marginHorizontal: 16 }}><Text style={{ color: colors.brand }}>Tüm alıntılar ›</Text></Pressable></>}
      {!!recs.data?.length && <><H>Okurların önerileri</H>
        {recs.data.map((d) => <Pressable key={d.id} onPress={() => router.push(`/post/${d.id}`)} style={{ marginHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}><Text style={{ color: colors.ink }} numberOfLines={3}>{d.body}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>@{d.profiles?.username}</Text></Pressable>)}</>}
      {!mine && !!progress.data && <Pressable onPress={() => router.push({ pathname: '/post/new', params: { bookId: id, kind: 'recommendation' } })} accessibilityRole="button" style={{ marginHorizontal: 16, marginTop: 6 }}><IText icon="star" color={colors.brand}>Bu kitabı öner</IText></Pressable>}
      <H>Tartışmalar</H>
      {(disc.data ?? []).map((d) => <Pressable key={d.id} onPress={() => router.push(`/post/${d.id}`)} style={{ marginHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}><Text style={{ color: colors.ink }} numberOfLines={2}>{d.body}</Text><Text style={{ color: colors.sub, fontSize: 12 }}>@{d.profiles?.username} · {d.comment_count} yorum</Text></Pressable>)}
      <Pressable onPress={() => router.push({ pathname: '/post/new', params: { bookId: id, kind: 'discussion' } })} style={{ marginHorizontal: 16, marginTop: 6 }}><Text style={{ color: colors.brand }}>+ Tartışma başlat</Text></Pressable>
      {!!(cc.data ?? []).length && <>
        <H>Bölüm yorumları</H>
        <Text style={{ marginHorizontal: 16, color: colors.sub, fontSize: 12, lineHeight: 17 }}>Henüz okumadığın bölümlerin yorumları ve spoiler işaretli yorumlar gizlenir. Bitirdiğinde ya da istersen tümünü açabilirsin.</Text>
        <Pressable onPress={() => setAllCc(!allCc)} accessibilityRole="switch" accessibilityState={{ checked: allCc }} style={{ marginHorizontal: 16, marginVertical: 6 }}><CheckRow on={allCc} color={colors.brand} label="Tüm yorumları göster (spoiler riskli)" onPress={() => setAllCc(!allCc)} /></Pressable>
        {(cc.data ?? []).slice(0, 40).map((c) => (
          <View key={c.id} style={{ marginHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}>
            <Text style={{ color: colors.sub, fontSize: 12 }}>{c.pos}. {c.chapter_title} · @{c.username} · {dateTR(c.created_at)}</Text>
            {c.locked ? <IText icon="lock" color={colors.sub} style={{ marginTop: 2 }}>{c.is_spoiler ? 'Spoiler içerebilir' : `${c.pos}. bölüme ulaşınca görünür`}</IText> : <Text style={{ color: colors.ink, marginTop: 2 }}>{c.is_spoiler ? 'Spoiler: ' : ''}{c.body}</Text>}
          </View>))}
      </>}
      <H>Yorumlar</H>
      <View style={{ marginHorizontal: 16, flexDirection: 'row', gap: 8 }}>
        <TextInput value={text} onChangeText={setText} placeholder={replyTo ? `@${replyTo.name} kişisine yanıt…` : 'Yorum yaz…'} placeholderTextColor={colors.sub} maxLength={2000} multiline
          style={{ flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line, maxHeight: 100 }} />
        <Button title={sending ? '…' : 'Gönder'} disabled={!text.trim() || sending} onPress={() => lockSend(() => guard(async () => { await api.addComment(id, userId!, text, undefined, replyTo?.id, spoil); setText(''); setSpoil(false); setReplyTo(null); await Promise.all([comments.reload(), replies.reload(), book.reload()]); }))} />
      </View>
      <Pressable onPress={() => setSpoil(!spoil)} accessibilityRole="checkbox" accessibilityState={{ checked: spoil }} style={{ marginHorizontal: 16, marginTop: 6 }}><CheckRow on={spoil} label="Spoiler içeriyor" onPress={() => setSpoil(!spoil)} /></Pressable>
      {replyTo && <Pressable onPress={() => setReplyTo(null)} style={{ marginHorizontal: 16, marginTop: 6 }}><Text style={{ color: colors.sub, fontSize: 12 }}>@{replyTo.name} kişisine yanıt veriliyor · vazgeç</Text></Pressable>}
      {(comments.data ?? []).map((c) => (
        <View key={c.id} style={{ marginHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line }}>
          <Text style={{ color: colors.sub, fontSize: 12 }}>{c.pinned ? 'Sabitlendi · ' : ''}@{c.profiles?.username} · {dateTR(c.created_at)}</Text>
          {c.is_spoiler && c.user_id !== userId && !openSp[c.id] ? <Pressable onPress={() => setOpenSp((x) => ({ ...x, [c.id]: true }))} accessibilityRole="button"><IText icon="warning" color={colors.sub} style={{ marginTop: 2 }}>Spoiler içerebilir. Göstermek için dokun.</IText></Pressable> : <Text style={{ color: colors.ink, marginTop: 2 }}>{c.is_spoiler ? 'Spoiler: ' : ''}{c.body}</Text>}
          <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
            {mine && <Pressable onPress={() => guard(async () => { await api.setPinned(c.id, !c.pinned); await comments.reload(); })}><Text style={{ color: colors.brand, fontSize: 12 }}>{c.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}</Text></Pressable>}
            {(c.user_id === userId || mine) && <Pressable onPress={() => Alert.alert('Yorum silinsin mi?', '', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: () => guard(async () => { await api.deleteComment(c.id); await Promise.all([comments.reload(), book.reload()]); }) }])}><Text style={{ color: colors.sub, fontSize: 12 }}>Sil</Text></Pressable>}
            <Pressable onPress={() => setReplyTo({ id: c.id, name: c.profiles?.username ?? '' })}><Text style={{ color: colors.brand, fontSize: 12 }}>Yanıtla</Text></Pressable>
            {c.user_id !== userId && <Pressable onPress={() => guard(async () => { await api.report(userId!, 'comment', c.id, 'Uygunsuz yorum'); Alert.alert('Teşekkürler', 'Bildiriminiz moderatörlere iletildi.'); })}><Text style={{ color: colors.sub, fontSize: 12 }}>Bildir</Text></Pressable>}
          </View>
          {(replies.data ?? []).filter((r) => r.parent_id === c.id).map((r) => (
            <View key={r.id} style={{ marginTop: 8, marginLeft: 14, paddingLeft: 10, borderLeftWidth: 2, borderColor: colors.line }}>
              <Text style={{ color: colors.sub, fontSize: 12 }}>@{r.profiles?.username} · {dateTR(r.created_at)}</Text>
              <Text style={{ color: colors.ink, marginTop: 2 }}>{r.body}</Text>
              {(r.user_id === userId || mine) && <Pressable onPress={() => guard(async () => { await api.deleteComment(r.id); await Promise.all([replies.reload(), book.reload()]); })}><Text style={{ color: colors.sub, fontSize: 12, marginTop: 2 }}>Sil</Text></Pressable>}
            </View>))}
        </View>
      ))}
      {!mine && <Pressable onPress={() => { const send = (reason: string) => guard(async () => { await api.report(userId!, 'book', id, reason); Alert.alert('Teşekkürler', 'Bildiriminiz alındı ve yönetici incelemesine gönderildi.'); });
        Alert.alert('Bildirim nedeni', 'Bu kitapla ilgili sorun nedir?', [{ text: 'Telif hakkı ihlali (form)', onPress: () => router.push(`/copyright/${id}`) }, { text: 'İzinsiz kopyalama (başkasının eseri)', onPress: () => send('İzinsiz kopyalama: başkasının eseri') },
          { text: 'Uygunsuz içerik', onPress: () => send('Uygunsuz içerik') }, { text: 'Vazgeç', style: 'cancel' }]); }} style={{ margin: 16 }}><IText icon="flag" color={colors.sub}>Bu kitabı bildir</IText></Pressable>}
      <BookRow title="Benzer Kitaplar" state={similar} />
    </ScrollView>
  );
}
