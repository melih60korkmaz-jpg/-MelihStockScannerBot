import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

/** false ise uygulama sahte veri göstermez; yapılandırma ekranı açılır. */
export const isConfigured = /^https?:\/\//.test(url) && anon.length > 20;

export const supabase = createClient(isConfigured ? url : 'http://localhost', isConfigured ? anon : 'x'.repeat(24), {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});
