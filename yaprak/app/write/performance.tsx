import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Empty, ErrorState, H, Loading, Stats } from '../../src/components/ui';
import { supabase } from '../../src/lib/supabase';
import { useAsync } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';
import { compact } from '../../src/lib/format';

type Row = { id: string; position: number; title: string; read_count: number; like_count: number; word_count: number };
type Ins = { chapter_id: string; comments: number; inline_comments: number; stalled: number };
type Passage = { chapter_id: string; quote: string; likes: number; replies: number };

/** Bölüm bazında performans: okunma, beğeni ve bir önceki bölüme göre devam oranı (kayıp). Veriler gerçek sayaçlardır. */
export default function Performance() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useAsync(async () => {
    const r = await supabase.from('book_chapters').select('id, position, title, read_count, like_count, word_count').eq('book_id', id).eq('status', 'published').order('position');
    if (r.error) throw new Error(r.error.message);
    const [ins, pas] = await Promise.all([supabase.rpc('author_chapter_insights', { p_book: id }), supabase.rpc('author_top_passages', { p_book: id })]);
    const insMap: Record<string, Ins> = {};
    for (const x of (ins.data ?? []) as Ins[]) insMap[x.chapter_id] = { ...x, comments: Number(x.comments), inline_comments: Number(x.inline_comments), stalled: Number(x.stalled) };
    return { rows: (r.data ?? []) as Row[], insMap, passages: ((pas.data ?? []) as Passage[]).map((x) => ({ ...x, replies: Number(x.replies) })) };
  }, [id]);
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data) return <Loading />;
  const { rows, insMap, passages } = q.data;
  if (!rows.length) return <Empty text="Yayımlanmış bölüm yok; performans verisi oluşmadı." />;
  const max = Math.max(1, ...rows.map((r) => r.read_count));
  let worst: { from: number; to: number; pct: number } | null = null;
  rows.forEach((r, i) => {
    if (i === 0 || rows[i - 1].read_count < 5) return;
    const pct = Math.round((r.read_count / rows[i - 1].read_count) * 100);
    if (!worst || pct < worst.pct) worst = { from: rows[i - 1].position, to: r.position, pct };
  });
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      {worst && (worst as { pct: number }).pct < 100 && (
        <View style={{ padding: 12, borderRadius: 12, backgroundColor: colors.tint, marginBottom: 8 }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>En büyük kayıp</Text>
          <Text style={{ color: colors.ink, marginTop: 2 }}>{(worst as { from: number }).from}. bölümden {(worst as { to: number }).to}. bölüme geçişte okurların %{(worst as { pct: number }).pct}’i devam etmiş.</Text>
        </View>)}
      {passages.length > 0 && <>
        <H>En çok tepki alan cümleler</H>
        {passages.map((p, i) => <View key={i} style={{ paddingVertical: 6 }}><Text style={{ color: colors.ink, fontStyle: 'italic' }} numberOfLines={2}>“{p.quote}”</Text><Text style={{ color: colors.sub, fontSize: 12 }}>♡ {p.likes} · {p.replies} yanıt</Text></View>)}
      </>}
      <H>Bölümler</H>
      {rows.map((r, i) => {
        const prev = i > 0 ? rows[i - 1].read_count : 0;
        const keep = i > 0 && prev >= 5 ? Math.round((r.read_count / prev) * 100) : null;
        return (
          <View key={r.id} style={{ marginHorizontal: 0, marginBottom: 10 }}>
            <Text numberOfLines={1} style={{ color: colors.ink, fontWeight: '600' }}>{r.position}. {r.title}</Text>
            <View style={{ height: 8, backgroundColor: colors.line, borderRadius: 4, marginVertical: 6 }}>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.brand, width: `${Math.round((r.read_count / max) * 100)}%` }} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Stats size={12} items={[{ icon: 'eye', n: compact(r.read_count), label: 'okunma' }, { icon: 'heart', n: compact(r.like_count), label: 'beğeni' }]} />
              <Text style={{ color: colors.sub, fontSize: 12 }}>{r.word_count} kelime{keep !== null ? ` · önceki bölüme göre %${keep}` : ''}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
              <Text style={{ color: colors.sub, fontSize: 12 }}>{insMap[r.id]?.comments ?? 0} yorum ({insMap[r.id]?.inline_comments ?? 0} satır içi)</Text>
              {!!insMap[r.id]?.stalled && <Text style={{ color: colors.sub, fontSize: 12 }}>{insMap[r.id].stalled} okur burada bıraktı (14+ gün)</Text>}
            </View>
          </View>);
      })}
      <Text style={{ color: colors.sub, fontSize: 12, marginTop: 8 }}>Okunma sayısı, bölümü açan benzersiz okuyuculara göre sunucuda sayılır.</Text>
    </ScrollView>);
}
