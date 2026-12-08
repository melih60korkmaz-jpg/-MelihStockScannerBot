import React from 'react';
import { ScrollView, Text } from 'react-native';
import { colors } from '../lib/theme';
import { SERIF_BOLD } from '../lib/fonts';

export type LegalSection = { h: string; p: string[] };

export function LegalDoc({ title, updated, sections }: { title: string; updated: string; sections: LegalSection[] }) {
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <Text accessibilityRole="header" style={{ fontSize: 24, fontFamily: SERIF_BOLD, color: colors.ink }}>{title}</Text>
      <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4, marginBottom: 12 }}>Son güncelleme: {updated}</Text>
      <Text style={{ color: colors.sub, fontSize: 12, lineHeight: 18, padding: 10, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.line, marginBottom: 8 }}>
        Bu metin yayın öncesi hukuki incelemeden geçirilmek üzere hazırlanmış bir taslaktır; işletmeci kimliği ve iletişim bilgileri yayından önce eklenecektir.
      </Text>
      {sections.map((s) => (
        <React.Fragment key={s.h}>
          <Text accessibilityRole="header" style={{ fontSize: 16, fontWeight: '700', color: colors.ink, marginTop: 18, marginBottom: 6 }}>{s.h}</Text>
          {s.p.map((t, i) => <Text key={i} style={{ color: colors.ink, lineHeight: 22, marginBottom: 6 }}>{t}</Text>)}
        </React.Fragment>
      ))}
    </ScrollView>
  );
}
