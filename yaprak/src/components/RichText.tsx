import React from 'react';
import { Text, type TextStyle, type StyleProp } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../lib/supabase';
import { colors } from '../lib/theme';

const RE = /(#[A-Za-z0-9_çğıöşüÇĞİÖŞÜâîûÂÎÛ]{2,40}|@[A-Za-z0-9_]{3,30})/g;
/** Gönderi/yorum metni: #etiket etiket sayfasına, @kullanıcı profile gider. */
export function RichText({ text, style, numberOfLines }: { text: string; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const router = useRouter();
  const open = async (tok: string) => {
    if (tok[0] === '#') { router.push({ pathname: '/tag/[tag]', params: { tag: tok.slice(1) } }); return; }
    const r = await supabase.from('profiles').select('id').ilike('username', tok.slice(1)).maybeSingle();
    if (r.data?.id) router.push(`/user/${r.data.id}`);
  };
  const parts = text.split(RE);
  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {parts.map((p, i) => (i % 2 === 1
        ? <Text key={i} onPress={() => open(p)} accessibilityRole="link" style={{ color: colors.brand, fontWeight: '600' }}>{p}</Text>
        : p))}
    </Text>
  );
}
