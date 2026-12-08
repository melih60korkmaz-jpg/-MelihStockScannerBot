import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, ErrorState, Loading } from '../../../src/components/ui';
import * as a3 from '../../../src/lib/api3';
import { parseBlocks, plain } from '../../../src/lib/markup';
import { SERIF, SERIF_BOLD } from '../../../src/lib/fonts';
import { useAsync, friendly } from '../../../src/lib/useAsync';
import { colors } from '../../../src/lib/theme';

/** Beta okuma: paragrafa dokunarak yorum ya da öneri bırak. */
export default function BetaChapter() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ch = useAsync(() => a3.betaChapter(id), [id]);
  const mine = useAsync(() => a3.betaMyNotes(id), [id]);
  const [t, setT] = useState<{ para: number; quote: string } | null>(null);
  const [kind, setKind] = useState<'comment' | 'suggestion'>('comment'); const [body, setBody] = useState(''); const [sug, setSug] = useState(''); const [busy, setBusy] = useState(false);
  if (ch.error) return <ErrorState message={ch.error} onRetry={ch.reload} />;
  if (!ch.data) return <Loading />;
  const c = ch.data; const blocks = parseBlocks(c.content);
  async function send() {
    if (!t || !body.trim()) return; if (kind === 'suggestion' && !sug.trim()) return Alert.alert('Önerilen metni yaz');
    setBusy(true);
    try { await a3.betaAddNote(id, { kind, para: t.para, quote: t.quote, body: body.trim(), suggested: sug.trim() }); setT(null); setBody(''); setSug(''); setKind('comment'); await mine.reload(); }
    catch (e) { Alert.alert('Gönderilemedi', friendly(e)); } finally { setBusy(false); }
  }
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 80 }}>
        <Text style={{ color: colors.sub, fontSize: 12 }}>{c.book_title} · taslak (beta okuma)</Text>
        <Text style={{ fontFamily: SERIF_BOLD, fontSize: 24, color: colors.ink, marginVertical: 10 }}>{c.title}</Text>
        {c.can_comment && <Text style={{ color: colors.sub, fontSize: 12, marginBottom: 8 }}>Yorum ya da öneri için bir paragrafa dokun.</Text>}
        {blocks.map((b) => {
          if (b.type === 'hr') return <Text key={b.index} style={{ textAlign: 'center', color: colors.sub, marginVertical: 12 }}>* * *</Text>;
          if (b.type === 'img') return null;
          const txt = plain(b.text); const n = (mine.data ?? []).filter((x) => x.para_index === b.index).length;
          return <Pressable key={b.index} disabled={!c.can_comment} onPress={() => { setT({ para: b.index, quote: txt.slice(0, 300) }); }} accessibilityRole="button">
            <Text style={{ fontFamily: b.type === 'h' ? SERIF_BOLD : SERIF, fontSize: b.type === 'h' ? 20 : 17, lineHeight: 28, color: colors.ink, marginBottom: 14, fontStyle: b.type === 'q' ? 'italic' : 'normal' }}>{txt}{n ? `  (${n} not)` : ''}</Text></Pressable>;
        })}
        {!!(mine.data ?? []).length && <View style={{ gap: 8, marginTop: 16 }}>
          <Text style={{ fontWeight: '700', color: colors.ink }}>Notların</Text>
          {(mine.data ?? []).map((n) => <View key={n.id} style={{ backgroundColor: colors.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line }}>
            <Text style={{ color: colors.sub, fontSize: 12 }}>{n.kind === 'suggestion' ? 'Öneri' : 'Yorum'} · {n.status === 'open' ? 'yazar henüz bakmadı' : n.status === 'accepted' ? 'kabul edildi' : 'reddedildi'}</Text>
            <Text style={{ color: colors.ink }}>{n.body}</Text></View>)}
        </View>}
      </ScrollView>
      <Modal visible={!!t} animationType="slide" transparent onRequestClose={() => setT(null)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#0007', justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView style={{ maxHeight: '85%', backgroundColor: colors.bg, borderTopLeftRadius: 18, borderTopRightRadius: 18 }} contentContainerStyle={{ padding: 16, gap: 8 }} keyboardShouldPersistTaps="handled">
            <Text style={{ color: colors.sub, fontStyle: 'italic' }} numberOfLines={3}>“{t?.quote}”</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['comment', 'suggestion'] as const).map((k) => <Pressable key={k} onPress={() => setKind(k)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: kind === k ? colors.brand : colors.line, backgroundColor: kind === k ? colors.brand : colors.card }}><Text style={{ color: kind === k ? colors.onBrand : colors.ink }}>{k === 'comment' ? 'Yorum' : 'Öneri'}</Text></Pressable>)}
            </View>
            <TextInput value={body} onChangeText={setBody} multiline maxLength={2000} placeholder={kind === 'comment' ? 'Ne düşündün?' : 'Neden bu değişiklik?'} placeholderTextColor={colors.sub} style={{ minHeight: 70, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line, padding: 10, color: colors.ink, textAlignVertical: 'top' }} />
            {kind === 'suggestion' && <TextInput value={sug} onChangeText={setSug} multiline maxLength={2000} placeholder="Önerdiğin yeni metin (alıntının yerine geçer)" placeholderTextColor={colors.sub} style={{ minHeight: 70, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line, padding: 10, color: colors.ink, textAlignVertical: 'top' }} />}
            <Button title={busy ? 'Gönderiliyor…' : 'Gönder'} disabled={busy || !body.trim()} onPress={send} />
            <Button kind="ghost" title="Vazgeç" onPress={() => setT(null)} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
