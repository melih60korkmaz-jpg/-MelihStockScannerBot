import { Illustration } from '../../src/components/Illustrations';
import { SERIF_BOLD } from '../../src/lib/fonts';
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { supabase } from '../../src/lib/supabase';
import { Button, Field } from '../../src/components/ui';
import { colors } from '../../src/lib/theme';
import { ageFromBirth, validUsername } from '../../src/lib/format';
import { friendly } from '../../src/lib/useAsync';

export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [username, setUsername] = useState(''); const [birth, setBirth] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email.includes('@') || password.length < 8) return Alert.alert('Eksik bilgi', 'Geçerli bir e-posta ve en az 8 karakterlik şifre girin.');
    setBusy(true);
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else {
        const u = username.trim().toLowerCase();
        if (!validUsername(u)) throw new Error('Kullanıcı adı 3-24 karakter; küçük harf, rakam ve _ içerebilir.');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || isNaN(Date.parse(birth))) throw new Error('Doğum tarihini YYYY-AA-GG biçiminde girin.');
        if (ageFromBirth(birth) < 13) throw new Error('Yaprak’ı kullanmak için en az 13 yaşında olmalısınız.');
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { username: u, display_name: u, birth_date: birth } } });
        if (error) throw error;
        if (!data.session) Alert.alert('E-postanızı doğrulayın', 'Hesabınızı etkinleştirmek için e-postanıza gönderilen bağlantıya tıklayın.');
      }
    } catch (e) { Alert.alert('Hata', friendly(e)); }
    setBusy(false);
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 80 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 4 }}><Illustration kind="leaf" size={104} /></View>
        <Text accessibilityRole="header" style={{ fontSize: 38, fontFamily: SERIF_BOLD, color: colors.brandDark, textAlign: 'center' }}>Yaprak</Text>
        <Text style={{ color: colors.sub, marginBottom: 28, textAlign: 'center' }}>Oku. Yaz. Paylaş.</Text>
        {mode === 'up' && <>
          <Field label="Kullanıcı adı" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
          <Field label="Doğum tarihi (YYYY-AA-GG)" value={birth} onChangeText={setBirth} placeholder="2000-01-31" keyboardType="numbers-and-punctuation" />
        </>}
        <Field label="E-posta" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
        <Button title={busy ? 'Bekleyin…' : mode === 'in' ? 'Giriş yap' : 'Hesap oluştur'} onPress={submit} disabled={busy} />
        <View style={{ height: 12 }} />
        <Button kind="ghost" title={mode === 'in' ? 'Hesabın yok mu? Kayıt ol' : 'Zaten hesabım var'} onPress={() => setMode(mode === 'in' ? 'up' : 'in')} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
