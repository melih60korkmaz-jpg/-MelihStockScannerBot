import React from 'react';
import { Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { PostList } from '../../src/components/PostList';
import { colors } from '../../src/lib/theme';

export default function TagPage() {
  const { tag } = useLocalSearchParams<{ tag: string }>();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ title: `#${tag}` }} />
      <PostList scope="tag" arg={tag} header={<Text style={{ fontSize: 22, fontWeight: '800', color: colors.ink, alignSelf: 'flex-start', marginBottom: 12 }}>#{tag}</Text>}
        emptyTitle="Bu etikette paylaşım yok" emptyText="Gönderine #etiket yazarak bu başlığa paylaşım ekleyebilirsin." />
    </View>
  );
}
