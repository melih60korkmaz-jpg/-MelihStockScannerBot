import { Icon, IconName } from '../../src/components/Icon';
import { SaveStatus } from '../../src/components/kit';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorState, Field, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import * as v2 from '../../src/lib/api2';
import * as a3 from '../../src/lib/api3';
import { SERIF, SERIF_BOLD } from '../../src/lib/fonts';
import { colors } from '../../src/lib/theme';
import { countWords } from '../../src/lib/format';

type Status = 'draft' | 'scheduled' | 'published';
const pad = (n: number) => String(n).padStart(2, '0');
const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

export default function ChapterEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { userId } = useAuth();
  const ch = useAsync(() => api.getChapter(id), [id]);
  const [title, setTitle] = useState(''); const [content, setContent] = useState('');
  const [saved, setSaved] = useState<Date | null>(null); const [dirty, setDirty] = useState(false);
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle');
  const [status, setStatus] = useState<Status>('draft'); const [when, setWhen] = useState<string | null>(null);
  const [versions, setVersions] = useState<v2.Version[] | null>(null);
  const bookInfo = useAsync(async () => (ch.data ? api.getBook(ch.data.book_id) : null), [ch.data?.book_id]);
  const [inter, setInter] = useState(false); const [ending, setEnding] = useState(false);
  const [history, setHistory] = useState<string[]>([]); const [future, setFuture] = useState<string[]>([]);
  const [focus, setFocus] = useState(false);
  const [sched, setSched] = useState(false); const [schedText, setSchedText] = useState('');
  const [summary, setSummary] = useState(''); const [showSum, setShowSum] = useState(false);
  // Yazım süresi: yalnızca son 30 sn içinde yazı değiştiyse sayılır (açık bırakılan ekran süre kazandırmaz)
  const wsec = useRef(0); const lastEdit = useRef(0); const [wshow, setWshow] = useState(0);
  const sel = useRef({ start: 0, end: 0 });
  const latest = useRef({ title, content, summary: '' }); latest.current = { title, content, summary };
  const loaded = useRef(false);
  const lastWords = useRef(0); const [today, setToday] = useState<number | null>(null); const [goal, setGoal] = useState(0);
  const base = useRef<string | undefined>(undefined);
  const DRAFT = `yaprak.draft.${id}`;
  useEffect(() => { a3.writingOverview().then((o) => { setToday(o.today); setGoal(o.daily_goal); }).catch(() => {}); }, []);

  useEffect(() => { if (ch.data && !loaded.current) { loaded.current = true; lastWords.current = countWords(ch.data.content ?? ''); base.current = ch.data.updated_at; setSummary(ch.data.summary ?? ''); wsec.current = ch.data.writing_seconds ?? 0; setWshow(wsec.current); setTitle(ch.data.title); setContent(ch.data.content); restoreLocal(ch.data); setStatus(ch.data.status as Status); setWhen((ch.data as unknown as { scheduled_at: string | null }).scheduled_at); } }, [ch.data]);

  // Yerel yedek: her değişiklikte cihaza yazılır; sunucuya kayıt başarılı olunca silinir.
  const restoreLocal = (server: { title: string; content: string; updated_at: string }) => {
    AsyncStorage.getItem(DRAFT).then((raw) => {
      if (!raw) return; const d = JSON.parse(raw) as { title: string; content: string; at: number };
      if (d.content === server.content && d.title === server.title) { AsyncStorage.removeItem(DRAFT); return; }
      if (d.at <= Date.parse(server.updated_at)) { AsyncStorage.removeItem(DRAFT); return; }
      Alert.alert('Kaydedilmemiş yazı bulundu', 'Bu bölümün cihazında sunucuya ulaşmamış daha yeni bir hâli var. Geri yüklensin mi?', [
        { text: 'Sil', style: 'destructive', onPress: () => AsyncStorage.removeItem(DRAFT) },
        { text: 'Geri yükle', onPress: () => { setTitle(d.title); setContent(d.content); setDirty(true); } }]);
    }).catch(() => {});
  };
  useEffect(() => { if (!dirty) return; const t = setTimeout(() => AsyncStorage.setItem(DRAFT, JSON.stringify({ ...latest.current, at: Date.now() })).catch(() => {}), 400); return () => clearTimeout(t); }, [dirty, title, content]); // eslint-disable-line
  const persist = useCallback(async () => {
    setState('saving');
    const sent = { ...latest.current };
    try {
      base.current = await api.saveChapter(id, { ...sent, writing_seconds: wsec.current }, base.current); wSaved.current = wsec.current;
      setSaved(new Date()); setState('idle');
      { const nw = countWords(sent.content); const delta = nw - lastWords.current; lastWords.current = nw; if (delta > 0) { setToday((t) => (t ?? 0) + delta); a3.logWriting(delta).catch(() => {}); } }
      if (latest.current.content === sent.content && latest.current.title === sent.title && latest.current.summary === sent.summary) { setDirty(false); AsyncStorage.removeItem(DRAFT).catch(() => {}); }
      return true;
    } catch (e) {
      if (e instanceof api.ConflictError) {
        setState('error'); setDirty(false); // otomatik tekrarı durdur; kullanıcı karar verir
        Alert.alert('Çakışma', 'Bu bölüm başka bir cihazdan veya ortak yazar tarafından değiştirilmiş. Senin yazdığın metin cihazında yedekte duruyor.', [
          { text: 'Benimkini kaydet', onPress: async () => { try { const fresh = await api.getChapter(id); base.current = await api.saveChapter(id, latest.current, fresh.updated_at); setSaved(new Date()); setState('idle'); AsyncStorage.removeItem(DRAFT).catch(() => {}); } catch { setState('error'); setDirty(true); } } },
          { text: 'Sunucudakini yükle', style: 'destructive', onPress: async () => { try { const fresh = await api.getChapter(id); base.current = fresh.updated_at; setTitle(fresh.title); setContent(fresh.content); setState('idle'); AsyncStorage.removeItem(DRAFT).catch(() => {}); } catch { /* yedek kalır */ } } }]);
        return false;
      }
      setState('error'); return false;
    }
  }, [id]);
  useEffect(() => { if (!dirty) return; const t = setTimeout(persist, 2000); return () => clearTimeout(t); }, [dirty, title, content, persist]);

  useEffect(() => { if (state !== 'error' || !dirty) return; const t = setTimeout(persist, 8000); return () => clearTimeout(t); }, [state, dirty, persist]);

  const wSaved = useRef(0); const dirtyRef = useRef(false); dirtyRef.current = dirty;
  useEffect(() => { // her 5 sn'de süre sayılır; yazı kaydı beklemiyorsa 15 sn'de bir yalnızca süre sunucuya yazılır
    const t = setInterval(async () => {
      if (Date.now() - lastEdit.current < 30000) { wsec.current += 5; setWshow(wsec.current); }
      if (wsec.current - wSaved.current >= 15 && !dirtyRef.current && loaded.current) {
        try { base.current = await api.saveChapter(id, { writing_seconds: wsec.current }, base.current); wSaved.current = wsec.current; } catch { /* çakışma/bağlantı: sonraki kayıtta tekrar denenir */ }
      }
    }, 5000); return () => clearInterval(t);
  }, [id]);
  const edit = (t: string) => { lastEdit.current = Date.now(); setHistory((h) => [...h.slice(-49), content]); setFuture([]); setContent(t); setDirty(true); };
  const undo = () => { if (!history.length) return; setFuture((f) => [content, ...f]); setContent(history.at(-1)!); setHistory((h) => h.slice(0, -1)); setDirty(true); };
  const redo = () => { if (!future.length) return; setHistory((h) => [...h, content]); setContent(future[0]); setFuture((f) => f.slice(1)); setDirty(true); };

  // Seçili metni sarar (kalın/italik); seçim yoksa imleç konumuna işaretleri ekler
  const wrap = (a: string, b: string) => { const { start, end } = sel.current; edit(content.slice(0, start) + a + content.slice(start, end) + b + content.slice(end)); };
  // Bulunduğu paragrafın başına biçim öneki koyar (başlık/alıntı)
  const linePrefix = (p: string) => {
    const at = sel.current.start; const ps = content.lastIndexOf('\n\n', at - 1); const from = ps < 0 ? 0 : ps + 2;
    const rest = content.slice(from); const am = rest.match(/^~[os] /)?.[0] ?? '';
    const body = rest.slice(am.length); const cur = body.replace(/^(# |> )/, ''); const same = body.startsWith(p);
    edit(content.slice(0, from) + am + (same ? '' : p) + cur);
  };
  // Bulunduğu paragrafı ortalar / sağa yaslar (aynı düğmeye tekrar basınca sola döner)
  const alignPara = (mark: '~o ' | '~s ') => {
    const at = sel.current.start; const ps = content.lastIndexOf('\n\n', at - 1); const from = ps < 0 ? 0 : ps + 2;
    const rest = content.slice(from); const had = rest.match(/^~[os] /)?.[0] ?? '';
    edit(content.slice(0, from) + (had === mark ? '' : mark) + rest.slice(had.length));
  };
  const insertAt = (s: string) => { const at = sel.current.end; edit(content.slice(0, at) + s + content.slice(at)); };
  async function addImage() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (r.canceled) return;
    try { const url = await api.uploadImage('chapter-images', userId!, r.assets[0].uri); insertAt(`\n\n![](${url})\n\n`); }
    catch (e) { Alert.alert('Görsel yüklenemedi', friendly(e)); }
  }

  async function setStat(next: Status, at?: Date) {
    if (!(await persist())) return Alert.alert('Kaydedilemedi', 'Bağlantınızı kontrol edip tekrar deneyin.');
    try {
      base.current = await api.saveChapter(id, { status: next, scheduled_at: next === 'scheduled' ? at!.toISOString() : null });
      setStatus(next); setWhen(next === 'scheduled' ? at!.toISOString() : null);
      Alert.alert(next === 'published' ? 'Yayımlandı' : next === 'scheduled' ? `Zamanlandı: ${fmt(at!)}` : 'Taslağa alındı');
    } catch (e) { Alert.alert('Hata', friendly(e)); }
  }
  function submitSchedule() {
    const m = schedText.trim().match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/);
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    if (!d || isNaN(+d)) return Alert.alert('Geçersiz tarih', 'Biçim: YYYY-AA-GG SS:DD (ör. 2026-12-20 09:00)');
    if (+d <= Date.now() + 60000) return Alert.alert('Geçersiz tarih', 'Zamanlama gelecekte olmalı.');
    setSched(false); setStat('scheduled', d);
  }
  async function showVersions() { try { setVersions(await v2.chapterVersions(id)); } catch (e) { Alert.alert('Hata', friendly(e)); } }

  if (ch.error) return <ErrorState message={ch.error} onRetry={ch.reload} />;
  if (ch.loading && !ch.data) return <Loading />;
  const tb = (l: string, on: () => void, bold = false, icon?: IconName, label?: string) => <Pressable key={l} onPress={on} accessibilityRole="button" accessibilityLabel={label ?? l} style={{ minHeight: 36, justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 12, backgroundColor: colors.lavenderTint, borderRadius: 10 }}>{icon ? <Icon name={icon} size={18} color={colors.ink} /> : <Text style={{ color: colors.ink, fontWeight: bold ? '800' : '500' }}>{l}</Text>}</Pressable>;
  const isOwner = !bookInfo.data || bookInfo.data.author_id === userId;
  const statusText = status === 'published' ? 'Yayımlandı' : status === 'scheduled' && when ? `Zamanlandı · ${fmt(new Date(when))}` : 'Taslak';
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <TextInput value={title} onChangeText={(t) => { setTitle(t); setDirty(true); }} placeholder="Bölüm başlığı" placeholderTextColor={colors.sub} maxLength={160} accessibilityLabel="Bölüm başlığı" style={{ fontSize: 22, fontFamily: SERIF_BOLD, padding: 16, paddingBottom: 4, color: colors.ink }} />
      {!focus && (showSum || !!summary) && <TextInput value={summary} onChangeText={(t) => { setSummary(t); setDirty(true); }} placeholder="Bölüm açıklaması (isteğe bağlı, bölüm listesinde görünür)" placeholderTextColor={colors.sub} maxLength={500} multiline accessibilityLabel="Bölüm açıklaması" style={{ marginHorizontal: 16, marginBottom: 6, padding: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.line, color: colors.ink, fontSize: 14 }} />}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 6 }}>
        <Text style={{ color: status === 'published' ? colors.sageText : colors.blushText, fontSize: 12 }}>{statusText}</Text>
        <Pressable onPress={() => setFocus(!focus)} accessibilityRole="button" accessibilityLabel={focus ? 'Odak modundan çık' : 'Odak moduna geç'} hitSlop={8}><Text style={{ color: colors.brand, fontSize: 12 }}>{focus ? 'Odak modundan çık' : 'Odak modu'}</Text></Pressable>
      </View>
      {!focus && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
        {tb('Geri al', undo, false, 'undo')}{tb('Yinele', redo, false, 'redo')}{tb('B', () => wrap('**', '**'), true)}{tb('İ', () => wrap('_', '_'))}{tb('Başlık', () => linePrefix('# '))}{tb('Alıntı', () => linePrefix('> '))}{tb('Ortala', () => alignPara('~o '))}{tb('Sağa', () => alignPara('~s '))}
        {tb('Açıklama', () => setShowSum((v) => !v))}{tb('Ayraç', () => insertAt('\n\n* * *\n\n'))}{tb('Görsel', addImage)}{tb('Sürümler', showVersions)}{tb('Kaydet', async () => { if (await persist()) Alert.alert('Kaydedildi'); else Alert.alert('Kaydedilemedi', 'Bağlantı yoksa yazın cihazında yedekte durur ve tekrar denenir.'); })}
      </ScrollView>}
      <TextInput value={content} onChangeText={edit} onSelectionChange={(e) => { sel.current = e.nativeEvent.selection; }} multiline placeholder="Hikâyeni yaz… (paragraflar arasında boş satır bırak)" placeholderTextColor={colors.sub} textAlignVertical="top" scrollEnabled
        accessibilityLabel="Bölüm metni" style={{ flex: 1, paddingHorizontal: focus ? 24 : 16, fontSize: 18, lineHeight: 29, fontFamily: SERIF, color: colors.ink }} />
      <View style={{ padding: 10, borderTopWidth: 1, borderColor: colors.line, gap: 8 }}>
        <Text style={{ color: state === 'error' ? colors.danger : colors.sub, fontSize: 12 }}>
          {countWords(content)} kelime · {content.length} karakter · {today !== null ? `bugün ${today}${goal ? `/${goal}` : ''} · ` : ''}{wshow >= 60 ? `${Math.floor(wshow / 60)} dk yazım` : 'yazım süresi başlıyor'} {state === 'error' ? ' · tekrar denenecek' : saved && state === 'idle' && !dirty ? ` · ${saved.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}` : ''}
        </Text>
        <SaveStatus state={state} dirty={dirty} saved={saved} />
        {!focus && <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button kind="ghost" title="Önizle" style={{ flex: 1 }} onPress={async () => { if (await persist()) router.push(`/read/${id}`); }} />
          {!isOwner ? null : status === 'published' ? <Button kind="ghost" title="Taslağa al" style={{ flex: 1 }} onPress={() => setStat('draft')} /> : <>
            <Button kind="ghost" title="Zamanla" style={{ flex: 1 }} onPress={() => { setSchedText(fmt(new Date(Date.now() + 864e5))); setSched(true); }} />
            <Button title="Yayımla" style={{ flex: 1 }} onPress={() => setStat('published')} /></>}
        </View>}
      </View>
      <Modal visible={sched} transparent animationType="fade" onRequestClose={() => setSched(false)}>
        <View style={{ flex: 1, backgroundColor: '#0007', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: colors.bg, padding: 16, borderRadius: 16 }}>
            <Text style={{ fontWeight: '800', fontSize: 16, color: colors.ink, marginBottom: 8 }}>Yayın zamanı</Text>
            <Field label="Tarih ve saat (YYYY-AA-GG SS:DD)" value={schedText} onChangeText={setSchedText} keyboardType="numbers-and-punctuation" />
            <View style={{ flexDirection: 'row', gap: 8 }}><Button kind="ghost" title="Vazgeç" style={{ flex: 1 }} onPress={() => setSched(false)} /><Button title="Zamanla" style={{ flex: 1 }} onPress={submitSchedule} /></View>
          </View>
        </View>
      </Modal>
      {versions && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 80, backgroundColor: colors.bg, padding: 16 }}>
          <Text style={{ fontWeight: '700', fontSize: 16, marginBottom: 8, color: colors.ink }}>Sürüm geçmişi</Text>
          <ScrollView>{versions.length === 0 && <Text style={{ color: colors.sub }}>Henüz eski sürüm yok.</Text>}
            {versions.map((v) => (
              <Pressable key={v.id} onPress={() => Alert.alert('Bu sürüme dön?', 'Geçerli metin yeni bir sürüm olarak saklanır.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Geri yükle', onPress: () => { setTitle(v.title); edit(v.content); setVersions(null); } }])}
                style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line }}>
                <Text style={{ color: colors.ink }}>{new Date(v.created_at).toLocaleString('tr-TR')} · {countWords(v.content)} kelime{v.profiles?.username ? ` · @${v.profiles.username}` : ''}</Text>
                <Text style={{ color: colors.sub }} numberOfLines={2}>{v.content}</Text>
              </Pressable>))}
          </ScrollView>
          <Button kind="ghost" title="Kapat" onPress={() => setVersions(null)} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
