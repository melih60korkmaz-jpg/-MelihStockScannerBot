import { router } from 'expo-router';
import { View } from 'react-native';

import { Button } from '../components/common/Button';
import { Text } from '../components/common/Text';

export default function NotFound() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
      <Text variant="title">Sayfa bulunamadı</Text>
      <Button label="Ana sayfaya dön" onPress={() => router.replace('/')} />
    </View>
  );
}
