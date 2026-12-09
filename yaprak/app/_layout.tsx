import React, { useEffect } from 'react';
import { BRAND } from '../src/lib/palette';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Pressable, Text, View } from 'react-native';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { isConfigured } from '../src/lib/supabase';
import { Loading } from '../src/components/ui';
import { useFonts, Lora_400Regular, Lora_400Regular_Italic, Lora_600SemiBold } from '@expo-google-fonts/lora';
import { Fraunces_600SemiBold, Fraunces_400Regular_Italic } from '@expo-google-fonts/fraunces';
import { IntroSplash } from '../src/components/IntroSplash';
import { ThemeProvider } from '../src/lib/themeContext';
import { colors } from '../src/lib/theme';
import { ToastHost } from '../src/components/kit';

function Gate() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  useEffect(() => {
    if (loading || !isConfigured) return;
    const inAuth = segments[0] === '(auth)' || segments[0] === 'legal';
    if (!session && !inAuth) router.replace('/(auth)/login');
    else if (session && segments[0] === '(auth)') router.replace('/(tabs)');
  }, [session, loading, segments, router]);

  if (!isConfigured) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
        <Text style={{ fontSize: 22, fontWeight: '700', color: colors.ink, marginBottom: 12 }}>Yaprak yapılandırılmadı</Text>
        <Text style={{ color: colors.sub, lineHeight: 22 }}>
          Çevrimiçi sistem için Supabase bağlantısı gerekiyor. `.env` dosyasında EXPO_PUBLIC_SUPABASE_URL ve EXPO_PUBLIC_SUPABASE_ANON_KEY
          değerlerini tanımlayın (örnek: `.env.example`) ve `supabase/migrations` dosyalarını projeye uygulayın. Bağlantı olmadan sahte veri gösterilmez.
        </Text>
      </View>
    );
  }
  if (loading) return <Loading />;
  return (
    <Stack screenOptions={{ animation: 'slide_from_right', animationDuration: 260, gestureEnabled: true, headerBackTitle: 'Geri', headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.brandDark, headerTitleStyle: { color: colors.ink, fontFamily: 'Fraunces_600SemiBold' }, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false, animation: 'fade' }} />
      <Stack.Screen name="book/[id]" options={{ title: '' }} />
      <Stack.Screen name="read/[id]" options={{ headerShown: false, animation: 'fade_from_bottom', animationDuration: 320 }} />
      <Stack.Screen name="write/book" options={{ title: 'Kitap' }} />
      <Stack.Screen name="write/chapters" options={{ title: 'Bölümler' }} />
      <Stack.Screen name="write/chapter" options={{ title: 'Bölüm' }} />
      <Stack.Screen name="user/[id]" options={{ title: 'Profil' }} />
      <Stack.Screen name="notifications" options={{ title: 'Bildirimler' }} />
      <Stack.Screen name="dashboard" options={{ title: 'Yazar paneli' }} />
      <Stack.Screen name="stats" options={{ title: 'Okuma istatistiklerim' }} />
      <Stack.Screen name="follows" options={{ title: 'Takip' }} />
      <Stack.Screen name="notes" options={{ title: 'Notlarım ve vurgularım' }} />
      <Stack.Screen name="legal/privacy" options={{ title: 'Gizlilik Politikası' }} />
      <Stack.Screen name="legal/terms" options={{ title: 'Kullanım Koşulları' }} />
      <Stack.Screen name="admin/index" options={{ title: 'Yönetim paneli' }} />
      <Stack.Screen name="post/drafts" options={{ title: 'Taslaklarım' }} />
      <Stack.Screen name="tag/[tag]" options={{ title: 'Etiket' }} />
      <Stack.Screen name="follow-requests" options={{ title: 'Takip istekleri' }} />
      <Stack.Screen name="story/view" options={{ headerShown: false, animation: 'fade', gestureEnabled: true }} />
      <Stack.Screen name="story/new" options={{ title: 'Yeni hikâye' }} />
      <Stack.Screen name="story/close-friends" options={{ title: 'Yakın arkadaşlar' }} />
      <Stack.Screen name="history" options={{ title: 'Okuma geçmişi' }} />
      <Stack.Screen name="copyright/[id]" options={{ title: 'Telif bildirimi' }} />
      <Stack.Screen name="story/archive" options={{ title: 'Hikâye arşivi' }} />
      <Stack.Screen name="messages/index" options={{ title: 'Sohbet' }} />
      <Stack.Screen name="messages/settings" options={{ title: 'Sohbet ayarları' }} />
      <Stack.Screen name="messages/friends" options={{ title: 'Arkadaşlarım' }} />
      <Stack.Screen name="messages/groups" options={{ title: 'Gruplarım' }} />
      <Stack.Screen name="messages/group-new" options={{ title: 'Grup kur' }} />
      <Stack.Screen name="messages/discover" options={{ title: 'Grupları keşfet' }} />
      <Stack.Screen name="messages/group/[id]" options={{ title: 'Grup' }} />
      <Stack.Screen name="messages/group-info/[id]" options={{ title: 'Grup bilgisi' }} />
      <Stack.Screen name="messages/rooms" options={{ title: 'Topluluklar' }} />
      <Stack.Screen name="notification-settings" options={{ title: 'Bildirim ayarları' }} />
      <Stack.Screen name="sanctions" options={{ title: 'Yaptırımlarım' }} />
      <Stack.Screen name="support" options={{ title: 'Yöneticiyle iletişim' }} />
      <Stack.Screen name="messages/blocked" options={{ title: 'Engellediklerim' }} />
      <Stack.Screen name="messages/[id]" options={{ title: 'Sohbet' }} />
      <Stack.Screen name="clubs/index" options={{ title: 'Okuma kulüpleri' }} />
      <Stack.Screen name="clubs/[id]" options={{ title: 'Kulüp' }} />
      <Stack.Screen name="goals" options={{ title: 'Seri ve hedefler' }} />
      <Stack.Screen name="summary" options={{ title: 'Yıllık özet' }} />
      <Stack.Screen name="quote/new" options={{ title: 'Alıntı kartı' }} />
      <Stack.Screen name="quotes" options={{ title: 'Alıntılar' }} />
      <Stack.Screen name="academy/index" options={{ title: 'Yazarlık akademisi' }} />
      <Stack.Screen name="academy/[slug]" options={{ title: 'Ders' }} />
      <Stack.Screen name="cover-studio" options={{ title: 'Kapak stüdyosu' }} />
      <Stack.Screen name="contests/index" options={{ title: 'Yarışmalar' }} />
      <Stack.Screen name="contests/[id]" options={{ title: 'Yarışma' }} />
      <Stack.Screen name="admin/contest" options={{ title: 'Yarışma yönetimi' }} />
      <Stack.Screen name="garden/[id]" options={{ title: 'Bahçe' }} />
      <Stack.Screen name="write/collab" options={{ title: 'Ortak yazarlar' }} />
      <Stack.Screen name="write/performance" options={{ title: 'Bölüm performansı' }} />
      <Stack.Screen name="write/story" options={{ title: 'Seçimli hikâye' }} />
      <Stack.Screen name="write/characters" options={{ title: 'Karakterler' }} />
      <Stack.Screen name="write/plan" options={{ title: 'Hikâye planı' }} />
      <Stack.Screen name="write/world" options={{ title: 'Dünya ve mekânlar' }} />
      <Stack.Screen name="write/series" options={{ title: 'Serilerim' }} />
      <Stack.Screen name="write/seriesworld" options={{ title: 'Seri dünyası' }} />
      <Stack.Screen name="write/timeline" options={{ title: 'Zaman çizelgesi' }} />
      <Stack.Screen name="write/relmap" options={{ title: 'İlişki haritası' }} />
      <Stack.Screen name="write/board" options={{ title: 'Bölüm panosu' }} />
      <Stack.Screen name="write/research" options={{ title: 'Araştırma defteri' }} />
      <Stack.Screen name="write/alt" options={{ title: 'Alternatif içerik' }} />
      <Stack.Screen name="write/beta" options={{ title: 'Beta okuyucular' }} />
      <Stack.Screen name="beta/index" options={{ title: 'Beta davetlerim' }} />
      <Stack.Screen name="beta/book/[id]" options={{ title: 'Beta okuma' }} />
      <Stack.Screen name="beta/chapter/[id]" options={{ title: 'Taslak okuma' }} />
      <Stack.Screen name="bonus/[id]" options={{ title: 'Bonus içerik' }} />
      <Stack.Screen name="write/calendar" options={{ title: 'Yayın takvimi' }} />
      <Stack.Screen name="write/export" options={{ title: 'Dışa aktar' }} />
      <Stack.Screen name="write/trash" options={{ title: 'Çöp kutusu' }} />
      <Stack.Screen name="write/goals" options={{ title: 'Yazma hedeflerim' }} />
      <Stack.Screen name="write/pick" options={{ title: 'Kitap seç' }} />
      <Stack.Screen name="series/[id]" options={{ title: 'Seri' }} />
      <Stack.Screen name="post/new" options={{ title: 'Yeni paylaşım' }} />
      <Stack.Screen name="post/[id]" options={{ title: 'Gönderi' }} />
    </Stack>
  );
}
/** Beklenmeyen bir ekran hatasında beyaz ekran yerine anlaşılır bir ekran ve yeniden deneme. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  if (__DEV__) console.error(error);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 }}>
      <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '800', color: colors.ink }}>Bir şeyler ters gitti</Text>
      <Text style={{ color: colors.sub, textAlign: 'center' }}>Bu ekran açılamadı. Verilerin güvende. Tekrar deneyebilirsin.</Text>
      <Pressable accessibilityRole="button" onPress={() => retry()} style={{ backgroundColor: colors.brand, paddingVertical: 12, paddingHorizontal: 24, borderRadius: 12 }}>
        <Text style={{ color: colors.onBrand, fontWeight: '700' }}>Tekrar dene</Text>
      </Pressable>
    </View>);
}

export default function Root() {
  const [fontsLoaded, fontError] = useFonts({ Lora_400Regular, Lora_400Regular_Italic, Lora_600SemiBold, Fraunces_600SemiBold, Fraunces_400Regular_Italic });
  if (!fontsLoaded && !fontError) return <View style={{ flex: 1, backgroundColor: BRAND.deepNavy }} />;
  return (
    <SafeAreaProvider>
      <ThemeProvider>{(dark) => (<><StatusBar style={dark ? 'light' : 'dark'} /><View style={{ flex: 1, alignItems: 'center', backgroundColor: colors.bg }}><View style={{ flex: 1, width: '100%', maxWidth: 780 }}><AuthProvider><Gate key={dark ? 'd' : 'l'} /><ToastHost /></AuthProvider></View></View><IntroSplash /></>)}</ThemeProvider>
    </SafeAreaProvider>);
}
