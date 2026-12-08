import React, { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Button, Cover, ErrorState, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function Player({ chapterId, url, title, bookTitle, cover }: { chapterId: string; url: string; title: string; bookTitle: string; cover: string | null }) {
  const { userId } = useAuth();
  const player = useAudioPlayer({ uri: url });
  const st = useAudioPlayerStatus(player);
  const [speed, setSpeed] = useState(1);
  const resumed = useRef(false); const lastSaved = useRef(0);
  useEffect(() => { setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true }).catch(() => {}); }, []);
  useEffect(() => {
    if (resumed.current || !st.isLoaded) return; resumed.current = true;
    v2.getAudioProgress(chapterId).then((p) => { if (p && !p.completed && p.position_seconds > 3) player.seekTo(p.position_seconds); }).catch(() => {});
    try { player.setActiveForLockScreen(true, { title, artist: bookTitle, albumTitle: bookTitle }); } catch { /* Expo Go'da kısıtlı olabilir */ }
  }, [st.isLoaded]); // eslint-disable-line
  useEffect(() => {
    if (!userId || !st.isLoaded) return;
    const now = Math.floor(st.currentTime);
    if (st.didJustFinish) { v2.saveAudioProgress(userId, chapterId, now, true).catch(() => {}); return; }
    if (Math.abs(now - lastSaved.current) >= 10) { lastSaved.current = now; v2.saveAudioProgress(userId, chapterId, now, false).catch(() => {}); }
  }, [Math.floor(st.currentTime / 5), st.didJustFinish]); // eslint-disable-line
  useEffect(() => () => { if (userId && player.currentTime > 0) v2.saveAudioProgress(userId, chapterId, Math.floor(player.currentTime), false).catch(() => {}); }, []); // eslint-disable-line
  const dur = st.duration || 1;
  return (
    <View style={{ flex: 1, alignItems: 'center', padding: 24, gap: 14 }}>
      <Cover url={cover} title={bookTitle} w={170} />
      <Text style={{ color: colors.ink, fontSize: 18, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
      <Text style={{ color: colors.sub }}>{bookTitle}</Text>
      <View style={{ width: '100%', height: 8, backgroundColor: colors.line, borderRadius: 4 }}>
        <View style={{ width: `${Math.min(100, (st.currentTime / dur) * 100)}%`, height: 8, backgroundColor: colors.brand, borderRadius: 4 }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%' }}><Text style={{ color: colors.sub }}>{fmt(st.currentTime)}</Text><Text style={{ color: colors.sub }}>{fmt(st.duration)}</Text></View>
      {!st.isLoaded && <Text style={{ color: colors.sub }}>Ses yükleniyor…</Text>}
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Button kind="ghost" title="⟲ 15" onPress={() => player.seekTo(Math.max(0, st.currentTime - 15))} />
        <Button title={st.playing ? '⏸ Duraklat' : '▶ Oynat'} disabled={!st.isLoaded} onPress={() => (st.playing ? player.pause() : player.play())} />
        <Button kind="ghost" title="15 ⟳" onPress={() => player.seekTo(Math.min(st.duration, st.currentTime + 15))} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {SPEEDS.map((s) => (
          <Pressable key={s} onPress={() => { setSpeed(s); player.setPlaybackRate(s); }} accessibilityRole="button" accessibilityLabel={`${s} kat hız`}
            style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 14, backgroundColor: s === speed ? colors.brand : colors.card, borderWidth: 1, borderColor: colors.line }}>
            <Text style={{ color: s === speed ? '#fff' : colors.ink }}>{s}x</Text></Pressable>))}
      </View>
    </View>
  );
}

export default function AudioScreen() {
  const { chapterId } = useLocalSearchParams<{ chapterId: string }>();
  const router = useRouter();
  const a = useAsync(async () => {
    const [audio, ch] = await Promise.all([v2.chapterAudio(chapterId), api.getChapter(chapterId)]);
    const book = await api.getBook(ch.book_id);
    return { audio, ch, book };
  }, [chapterId]);
  if (a.loading && !a.data) return <Loading />;
  if (a.error || !a.data) return <ErrorState message={a.error ?? 'Bulunamadı'} onRetry={a.reload} />;
  if (!a.data.audio) return <View style={{ padding: 24, gap: 12 }}><Text style={{ color: colors.ink }}>Bu bölüm için yazarın sesli kaydı yok.</Text><Button kind="ghost" title="Bölümü oku" onPress={() => router.replace(`/read/${chapterId}`)} /></View>;
  return <Player chapterId={chapterId} url={a.data.audio.url} title={`${a.data.ch.position}. ${a.data.ch.title}`} bookTitle={a.data.book.title} cover={a.data.book.cover_url} />;
}
