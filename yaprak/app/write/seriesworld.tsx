import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ErrorState, H, Loading } from '../../src/components/ui';
import { Icon } from '../../src/components/Icon';
import { Empty } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as v2 from '../../src/lib/api2';
import * as a3 from '../../src/lib/api3';
import { useAsync } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';
import { mergeByName, shared } from '../../src/lib/seriesworld';

// Seri dünyası (yalnızca yazar): serideki tüm kitapların karakterleri, mekânları ve olayları tek ekranda; ortak olanlar ayrı gösterilir.
export default function SeriesWorld() {
  const { id } = useLocalSearchParams<{ id: string }>(); const router = useRouter(); const { userId } = useAuth();
  const d = useAsync(async () => {
    const [series, mine] = await Promise.all([a3.getSeries(id), api.myBooks(userId!)]);
    const books = mine.filter((b) => b.series_id === id).sort((a, b) => (a.series_order ?? 99) - (b.series_order ?? 99));
    const per = await Promise.all(books.map(async (b) => ({ b, ch: await v2.characters(b.id), w: await a3.worldEntries(b.id), t: await a3.timelineEvents(b.id) })));
    return { series, books, per };
  }, [id, userId]);
  if (d.error) return <ErrorState message={d.error} onRetry={d.reload} />;
  if (d.loading && !d.data) return <Loading />;
  const { series, books, per } = d.data!;
  if (!books.length) return <Empty text="Bu seride kitap yok. Önce Serilerim ekranından kitap ekle." />;
  const title = (bid: string) => { const i = books.findIndex((x) => x.id === bid); return `Kitap ${i + 1}`; };
  const chars = mergeByName(per.flatMap((p) => p.ch)); const places = mergeByName(per.flatMap((p) => p.w));
  const open = (path: string, bookId: string) => router.push({ pathname: path as never, params: { id: bookId } });
  const Row = ({ name, sub, bookIds, path, hasShared }: { name: string; sub?: string; bookIds: string[]; path: string; hasShared: boolean }) => (
    <Pressable onPress={() => open(path, bookIds[0])} accessibilityRole="button" style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: hasShared ? colors.brand : colors.line, padding: 12, marginBottom: 8 }}>
      <Text style={{ color: colors.ink, fontWeight: '700' }}>{name}</Text>
      {!!sub && <Text style={{ color: colors.sub, fontSize: 12 }} numberOfLines={1}>{sub}</Text>}
      <Text style={{ color: hasShared ? colors.brand : colors.sub, fontSize: 12, marginTop: 2 }}>{hasShared ? 'Ortak: ' : ''}{bookIds.map(title).join(', ')}</Text>
    </Pressable>);
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
      <View style={{ padding: 16 }}><Text style={{ color: colors.sub }}>“{series?.title ?? "Seri"}” serisindeki {books.length} kitap · {chars.length} karakter · {places.length} mekân/dünya kaydı. Ortak olanlar (birden fazla kitapta aynı adla geçen) çerçeveli gösterilir; dokununca ilk kitabın ilgili ekranı açılır.</Text></View>
      <H>{`Karakterler (${chars.length})`}</H>
      <View style={{ paddingHorizontal: 16 }}>
        {!chars.length && <Text style={{ color: colors.sub }}>Seride henüz karakter yok.</Text>}
        {chars.map((g) => <Row key={g.key} name={g.name} sub={g.items[0].role ?? undefined} bookIds={g.bookIds} path="/write/characters" hasShared={g.bookIds.length > 1} />)}
        {!!shared(chars).length && <Text style={{ color: colors.sub, fontSize: 12 }}>{shared(chars).length} karakter birden fazla kitapta geçiyor. Kitaplar arasında farklı bilgi girdiysen tutarlılığı elle kontrol et.</Text>}
      </View>
      <H>{`Mekân ve dünya (${places.length})`}</H>
      <View style={{ paddingHorizontal: 16 }}>
        {!places.length && <Text style={{ color: colors.sub }}>Seride henüz dünya kaydı yok.</Text>}
        {places.map((g) => <Row key={g.key} name={g.name} sub={g.items[0].description} bookIds={g.bookIds} path="/write/world" hasShared={g.bookIds.length > 1} />)}
      </View>
      <H>Olaylar (kitap kitap)</H>
      <View style={{ paddingHorizontal: 16, gap: 6 }}>
        {per.map((p, i) => (
          <Pressable key={p.b.id} onPress={() => open('/write/timeline', p.b.id)} accessibilityRole="button" style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="calendar" size={18} color={colors.brand} /><Text style={{ color: colors.ink, fontWeight: '700', flex: 1 }} numberOfLines={1}>Kitap {i + 1} · {p.b.title}</Text></View>
            <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>{p.t.length} olay{p.t.slice(0, 3).length ? ': ' + p.t.slice(0, 3).map((e) => e.title).join(' · ') : ''}</Text>
          </Pressable>))}
        <Text style={{ color: colors.sub, fontSize: 12 }}>Kitaplar arası zaman çelişkisi denetimi yapılmaz: her kitabın olay günleri kendi içinde sayılır.</Text>
      </View>
    </ScrollView>
  );
}
