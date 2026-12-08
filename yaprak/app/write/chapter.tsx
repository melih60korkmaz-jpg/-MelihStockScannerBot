import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorState, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';
import { countWords } from '../../src/lib/format';

export default function ChapterEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const ch = useAsync(() => api.getChapter(id), [id]);
  const [title, setTitle] = useState(''); const [content, setContent] = useState('');
  const [saved, setSaved] = useState<Date | null>(null); const [dirty, setDirty] = useState(false);
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle');
  const [published, setPublished] = useState(false);
  const [versions, setVersions] = useState<{ id: string; title: string; content: string; created_at: string }[] | null>(null);
  const [history, setHistory] = useState<string[]>([]); const [future, setFuture] = useState<string[]>([]);
  const latest = useRef({ title, content }); latest.current = { title, content };
  const loaded = useRef(false);

  useEffect(() => { if (ch.data && !loaded.current) { loaded.current = true; setTitle(ch.data.title); setContent(ch.data.content); setPublished(ch.data.status === 'published'); } }, [ch.data]);

  const persist = useCallback(async () => {
    setState('saving');
    try { await api.saveChapter(id, { title: latest.current.title, content: latest.current.content }); setSaved(new Date()); setDirty(false); setState('idle'); return true; }
    catch (e) { setState('error'); return false; }
  }, [id]);
  // otomatik taslak kaydı: yazmayı bıraktıktan 2 sn sonra
  useEffect(() => { if (!dirty) return; const t = setTimeout(persist, 2000); return () => clearTimeout(t); }, [dirty, title, content, persist]);

  const edit = (t: string) => { setHistory((h) => [...h.slice(-49), content]); setFuture([]); setContent(t); setDirty(true); };
  const undo = () => { if (!history.length) return; setFuture((f) => [content, ...f]); setContent(history.at(-1)!); setHistory((h) => h.slice(0, -1)); setDirty(true); };
  const redo = () => { if (!future.length) return; setHistory((h) => [...h, content]); setContent(future[0]); setFuture((f) => f.slice(1)); setDirty(true); };
  // seçim yoksa metne biçim işaretleri ekler (okuyucu düz metin gösterir; ** ve _ yazarın notu olarak kalır)
  const insert = (s: string) => edit(content + s);

  async function setStatus(status: 'draft' | 'published') {
    if (!(await persist())) return Alert.alert('Kaydedilemedi', 'Bağlantınızı kontrol edip tekrar deneyin.');
    try { await api.saveChapter(id, { status }); setPublished(status === 'published'); Alert.alert(status === 'published' ? 'Yayımlandı' : 'Taslağa alındı'); }
    catch (e) { Alert.alert('Hata', friendly(e)); }
  }
  async function showVersions() { try { setVersions(await api.listVersions(id)); } catch (e) { Alert.alert('Hata', friendly(e)); } }

  if (ch.error) return <ErrorState message={ch.error} onRetry={ch.reload} />;
  if (ch.loading && !ch.data) return <Loading />;
  const tb = (l: string, on: () => void) => <Pressable key={l} onPress={on} style={{ paddingVertical: 6, paddingHorizontal: 10, backgroundColor: colors.card, borderRadius: 8, borderWidth: 1, borderColor: colors.line }}><Text>{l}</Text></Pressable>;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <TextInput value={title} onChangeText={(t) => { setTitle(t); setDirty(true); }} placeholder="Bölüm başlığı" maxLength={160} style={{ fontSize: 20, fontWeight: '700', padding: 16, paddingBottom: 8, color: colors.ink }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
        {tb('↶', undo)}{tb('↷', redo)}{tb('Başlık', () => insert('\n\n# '))}{tb('Alıntı', () => insert('\n\n> '))}{tb('Ara çizgi', () => insert('\n\n* * *\n\n'))}{tb('Sürümler', showVersions)}
      </ScrollView>
      <TextInput value={content} onChangeText={edit} multiline placeholder="Hikâyeni yaz…" textAlignVertical="top" scrollEnabled
        style={{ flex: 1, paddingHorizontal: 16, fontSize: 17, lineHeight: 27, color: colors.ink }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 10, borderTopWidth: 1, borderColor: colors.line }}>
        <Text style={{ color: state === 'error' ? colors.danger : colors.sub, fontSize: 12, flex: 1 }}>
          {countWords(content)} kelime · {content.length} karakter{'\n'}
          {state === 'saving' ? 'Kaydediliyor…' : state === 'error' ? 'Kaydedilemedi, tekrar denenecek' : dirty ? 'Kaydedilmedi' : saved ? `Kaydedildi ${saved.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}` : ''}
        </Text>
        <Button kind="ghost" title="Önizle" onPress={async () => { if (await persist()) router.push(`/read/${id}`); }} />
        <View style={{ width: 8 }} />
        <Button title={published ? 'Taslağa al' : 'Yayımla'} kind={published ? 'ghost' : 'primary'} onPress={() => setStatus(published ? 'draft' : 'published')} />
      </View>
      {versions && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 80, backgroundColor: colors.bg, padding: 16 }}>
          <Text style={{ fontWeight: '700', fontSize: 16, marginBottom: 8 }}>Sürüm geçmişi</Text>
          <ScrollView>{versions.length === 0 && <Text style={{ color: colors.sub }}>Henüz eski sürüm yok.</Text>}
            {versions.map((v) => (
              <Pressable key={v.id} onPress={() => Alert.alert('Bu sürüme dön?', 'Geçerli metin yeni bir sürüm olarak saklanır.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Geri yükle', onPress: () => { setTitle(v.title); edit(v.content); setVersions(null); } }])}
                style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line }}>
                <Text>{new Date(v.created_at).toLocaleString('tr-TR')} · {countWords(v.content)} kelime</Text>
                <Text style={{ color: colors.sub }} numberOfLines={2}>{v.content}</Text>
              </Pressable>))}
          </ScrollView>
          <Button kind="ghost" title="Kapat" onPress={() => setVersions(null)} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
