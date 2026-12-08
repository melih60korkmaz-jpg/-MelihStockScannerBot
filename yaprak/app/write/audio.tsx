import React, { useState } from 'react';
import { Alert, Linking, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState, useAudioPlayer } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import { Button, ErrorState, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { useBusy } from '../../src/lib/useBusy';
import { colors } from '../../src/lib/theme';

export default function ChapterAudioEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const ch = useAsync(() => api.getChapter(id), [id]);
  const existing = useAsync(() => v2.chapterAudio(id), [id]);
  const rec = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recState = useAudioRecorderState(rec);
  const [uri, setUri] = useState<string | null>(null); const [secs, setSecs] = useState(0);
  const preview = useAudioPlayer(uri ? { uri } : undefined);
  const [busy, run] = useBusy();
  const guard = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { Alert.alert('İşlem başarısız', friendly(e)); } };
  if (ch.loading && !ch.data) return <Loading />;
  if (ch.error || !ch.data) return <ErrorState message={ch.error ?? 'Bölüm bulunamadı'} onRetry={ch.reload} />;

  async function start() {
    // Mikrofon izni yalnızca kullanıcı bu düğmeye bastığında istenir.
    const p = await requestRecordingPermissionsAsync();
    if (!p.granted) { Alert.alert('Mikrofon izni gerekli', 'Kayıt için mikrofon iznine ihtiyaç var. Ayarlardan izin verebilirsin.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Ayarları aç', onPress: () => Linking.openSettings() }]); return; }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await rec.prepareToRecordAsync(); rec.record();
  }
  async function stop() {
    const d = recState.durationMillis / 1000; await rec.stop(); await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    setUri(rec.uri); setSecs(d);
  }
  async function pick() {
    const r = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true }); if (r.canceled) return;
    setUri(r.assets[0].uri); setSecs(0);
  }
  async function save() {
    if (!uri) return;
    const up = await v2.uploadAudio(userId!, uri);
    const dur = secs || (preview.duration > 0 ? preview.duration : 0);
    if (!dur) throw new Error('Süre okunamadı. Önizlemeyi bir kez oynatıp tekrar dene.');
    await v2.saveChapterAudio(userId!, id, ch.data!.book_id, up.url, dur, up.size);
    setUri(null); await existing.reload(); Alert.alert('Kaydedildi', 'Sesli bölüm okurlara açıldı.');
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 16 }}>{ch.data.position}. {ch.data.title}</Text>
      <Text style={{ color: colors.sub, lineHeight: 20 }}>Bölümü kendi sesinle kaydet ya da hazır bir ses dosyası yükle (en fazla 30 MB). Bu sesli anlatım yalnızca kendi sesini veya kullanım hakkına sahip olduğun kaydı kapsar.</Text>
      {!!existing.data && <View style={{ backgroundColor: colors.card, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, gap: 8 }}>
        <Text style={{ color: colors.ink }}>Bu bölümde yayında bir ses var ({Math.round(existing.data.duration_seconds / 60 * 10) / 10} dk).</Text>
        <Button kind="danger" title="Sesi kaldır" onPress={() => Alert.alert('Ses kaldırılsın mı?', '', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Kaldır', style: 'destructive', onPress: () => guard(async () => { await v2.removeChapterAudio(id); await existing.reload(); }) }])} /></View>}
      {recState.isRecording
        ? <><Text style={{ color: colors.danger, fontWeight: '700' }}>● Kayıt: {Math.floor(recState.durationMillis / 1000)} sn</Text><Button title="Kaydı bitir" onPress={() => guard(stop)} /></>
        : <Button title="🎙 Kayda başla" disabled={busy} onPress={() => guard(start)} />}
      <Button kind="ghost" title="Ses dosyası seç" disabled={recState.isRecording || busy} onPress={() => guard(pick)} />
      {!!uri && <View style={{ gap: 8 }}>
        <Text style={{ color: colors.ink }}>Önizleme hazır{secs ? ` · ${Math.round(secs)} sn` : ''}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}><Button kind="ghost" title="▶ Dinle" onPress={() => { preview.seekTo(0); preview.play(); }} /><Button kind="ghost" title="⏸" onPress={() => preview.pause()} /></View>
        <Button title={busy ? 'Yükleniyor…' : 'Kaydet ve yayımla'} disabled={busy} onPress={() => run(() => guard(save))} />
        <Button kind="ghost" title="Vazgeç" onPress={() => setUri(null)} /></View>}
    </ScrollView>
  );
}
