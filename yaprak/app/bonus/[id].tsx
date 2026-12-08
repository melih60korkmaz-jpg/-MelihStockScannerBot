import React from 'react';
import { ScrollView, Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Empty, ErrorState, Loading } from '../../src/components/ui';
import * as a3 from '../../src/lib/api3';
import { parseBlocks, plain } from '../../src/lib/markup';
import { SERIF, SERIF_BOLD } from '../../src/lib/fonts';
import { useAsync } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';

/** Yazarın okurlara açtığı bonus içerik (alternatif final, silinmiş sahne…). Yalnızca is_bonus olanlar okunabilir (RLS). */
export default function Bonus() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const a = useAsync(() => a3.getAlt(id), [id]);
  if (a.error) return <ErrorState message={a.error} onRetry={a.reload} />;
  if (a.loading && !a.data && a.data !== null) return <Loading />;
  if (!a.data) return <Empty text="Bu içerik bulunamadı ya da artık herkese açık değil." />;
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <Text style={{ color: colors.brand, fontSize: 12 }}>{a3.ALT_KINDS.find((k) => k[0] === a.data!.kind)?.[1]} · bonus</Text>
      <Text style={{ fontFamily: SERIF_BOLD, fontSize: 24, color: colors.ink, marginVertical: 10 }}>{a.data.title}</Text>
      {parseBlocks(a.data.content).map((b) => b.type === 'hr' ? <Text key={b.index} style={{ textAlign: 'center', color: colors.sub, marginVertical: 12 }}>* * *</Text> : b.type === 'img' ? null :
        <Text key={b.index} style={{ fontFamily: b.type === 'h' ? SERIF_BOLD : SERIF, fontSize: b.type === 'h' ? 20 : 17, lineHeight: 28, color: colors.ink, marginBottom: 14, fontStyle: b.type === 'q' ? 'italic' : 'normal' }}>{plain(b.text)}</Text>)}
    </ScrollView>
  );
}
