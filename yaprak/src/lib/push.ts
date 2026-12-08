import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

const KEY = 'yaprak.pushToken';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function savedPushToken(): Promise<string | null> {
  return AsyncStorage.getItem(KEY);
}

/** İzin ister, Expo jetonunu alır, sunucuya kaydeder. Başarısızsa nedenini Türkçe fırlatır. */
export async function enablePush(): Promise<string> {
  if (Platform.OS === 'web') throw new Error('Bildirimler yalnızca telefonda çalışır.');
  if (!Device.isDevice) throw new Error('Bildirimler gerçek bir telefon gerektirir.');
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') throw new Error('Bildirim izni verilmedi. Telefon ayarlarından açabilirsin.');
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) throw new Error('Proje kimliği bulunamadı.');
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
  if (error) throw new Error('Jeton kaydedilemedi: ' + error.message);
  await AsyncStorage.setItem(KEY, token);
  return token;
}

export async function disablePush(): Promise<void> {
  const token = await AsyncStorage.getItem(KEY);
  if (token) await supabase.rpc('unregister_push_token', { p_token: token });
  await AsyncStorage.removeItem(KEY);
}

/** Sunucudan bu hesaba bir deneme bildirimi yollar; kaç cihaza gittiğini döndürür. */
export async function sendTestPush(): Promise<number> {
  const { data, error } = await supabase.rpc('push_test');
  if (error) throw new Error(error.message.includes('jeton') ? 'Önce bildirimleri aç.' : error.message);
  return Number(data ?? 0);
}
