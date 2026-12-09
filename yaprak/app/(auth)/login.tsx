import { LogoMark } from '../../src/components/Logo';
import { DISPLAY } from '../../src/lib/fonts';
import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { supabase } from '../../src/lib/supabase';
import { Button, Field } from '../../src/components/ui';
import { CheckRow } from '../../src/components/kit';
import { TERMS_VERSION } from '../../src/lib/legal';
import { colors } from '../../src/lib/theme';
import { ageFromBirth, validUsername } from '../../src/lib/format';
import { friendly } from '../../src/lib/useAsync';

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<'in' | 'up' | 'verify' | 'forgot' | 'reset'>('in');
  const [code, setCode] = useState(''); const [newPw, setNewPw] = useState('');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [username, setUsername] = useState(''); const [birth, setBirth] = useState('');
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);

  async function submit() {
    if (mode === 'forgot') return sendReset();
    if (mode === 'verify') return confirmCode();
    if (mode === 'reset') return applyReset();
    if (!email.includes('@') || password.length < 8) return Alert.alert('Eksik bilgi', 'Geçerli bir e-posta ve en az 8 karakterlik şifre girin.');
    setBusy(true);
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else {
        const u = username.trim().toLowerCase();
        if (!agreed) throw new Error('Hesap oluşturmak için Kullanım Koşulları’nı ve Gizlilik Politikası’nı kabul etmelisiniz.');
        if (!validUsername(u)) throw new Error('Kullanıcı adı 3-24 karakter; küçük harf, rakam ve _ içerebilir.');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || isNaN(Date.parse(birth))) throw new Error('Doğum tarihini YYYY-AA-GG biçiminde girin.');
        if (ageFromBirth(birth) < 13) throw new Error('Sayfiye’yi kullanmak için en az 13 yaşında olmalısınız.');
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { username: u, display_name: u, birth_date: birth, terms_version: TERMS_VERSION } } });
        if (error) throw error;
        if (!data.session) { setMode('verify'); setCode(''); Alert.alert('E-postanızı doğrulayın', 'E-postanıza gönderilen doğrulama kodunu bir sonraki ekranda girin.'); }
      }
    } catch (e) { Alert.alert('Hata', friendly(e)); }
    setBusy(false);
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try { await fn(); } catch (e) { Alert.alert('Hata', friendly(e)); }
    setBusy(false);
  }
  const sendReset = () => run(async () => {
    if (!email.includes('@')) throw new Error('Geçerli bir e-posta girin.');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (error) throw error;
    setMode('reset'); setCode(''); setNewPw('');
    Alert.alert('Kod gönderildi', 'Bu adres kayıtlıysa e-postanıza bir kod gönderildi. Kodu ve yeni şifrenizi girin.');
  });
  const applyReset = () => run(async () => {
    if (!/^\d{6,10}$/.test(code.trim())) throw new Error('E-postadaki sayısal kodu girin.');
    if (newPw.length < 8) throw new Error('Yeni şifre en az 8 karakter olmalı.');
    const v = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
    if (v.error) throw v.error;
    const u = await supabase.auth.updateUser({ password: newPw });
    if (u.error) throw u.error;
    Alert.alert('Şifre güncellendi', 'Yeni şifrenizle giriş yaptınız.');
  });
  const confirmCode = () => run(async () => {
    if (!/^\d{6,10}$/.test(code.trim())) throw new Error('E-postadaki sayısal kodu girin.');
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'signup' });
    if (error) throw error;
  });
  const resend = () => run(async () => {
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
    if (error) throw error;
    Alert.alert('Gönderildi', 'Yeni kod e-postanıza gönderildi.');
  });
  const title = mode === 'in' ? 'Giriş yap' : mode === 'up' ? 'Hesap oluştur' : mode === 'verify' ? 'Hesabı doğrula' : mode === 'forgot' ? 'Kod gönder' : 'Şifreyi güncelle';
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 80 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 4 }}><View style={{ width: 104, height: 104, borderRadius: 30, backgroundColor: '#382820', alignItems: 'center', justifyContent: 'center' }}><LogoMark size={70} /></View></View>
        <Text accessibilityRole="header" style={{ fontSize: 38, fontFamily: DISPLAY, color: colors.brandDark, textAlign: 'center' }}>Sayfiye</Text>
        <Text style={{ color: colors.sub, marginBottom: 28, textAlign: 'center' }}>Oku. Yaz. Paylaş.</Text>
        {mode === 'up' && <>
          <Field label="Kullanıcı adı" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
          <Field label="Doğum tarihi (YYYY-AA-GG)" value={birth} onChangeText={setBirth} placeholder="2000-01-31" keyboardType="numbers-and-punctuation" />
        </>}
        <Field label="E-posta" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" editable={mode !== 'verify' && mode !== 'reset'} />
        {(mode === 'in' || mode === 'up') && <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />}
        {(mode === 'verify' || mode === 'reset') && <Field label="E-postadaki kod" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={10} />}
        {mode === 'reset' && <Field label="Yeni şifre (en az 8 karakter)" value={newPw} onChangeText={setNewPw} secureTextEntry autoComplete="new-password" />}
        {mode === 'forgot' && <Text style={{ color: colors.sub, marginBottom: 12 }}>E-postanıza tek kullanımlık bir kod göndereceğiz.</Text>}
        {mode === 'up' && (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 12 }}>
            <CheckRow on={agreed} label="" onPress={() => setAgreed((v) => !v)} style={{ minHeight: 44, minWidth: 28 }} />
            <Text style={{ flex: 1, color: colors.ink, lineHeight: 20, paddingTop: 10 }}>
              <Text style={{ color: colors.brand, fontWeight: '700', textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => router.push('/legal/terms')}>Kullanım Koşulları</Text>{'’nı ve '}
              <Text style={{ color: colors.brand, fontWeight: '700', textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => router.push('/legal/privacy')}>Gizlilik Politikası</Text>{'’nı okudum, kabul ediyorum.'}
            </Text>
          </View>)}
        <Button title={busy ? 'Bekleyin…' : title} onPress={submit} disabled={busy || (mode === 'up' && !agreed)} />
        <View style={{ height: 12 }} />
        {mode === 'in' && <><Button kind="ghost" title="Hesabın yok mu? Kayıt ol" onPress={() => setMode('up')} /><View style={{ height: 8 }} /><Button kind="ghost" title="Şifremi unuttum" onPress={() => setMode('forgot')} /></>}
        {mode === 'up' && <Button kind="ghost" title="Zaten hesabım var" onPress={() => setMode('in')} />}
        {mode === 'verify' && <><Button kind="ghost" title="Kodu tekrar gönder" onPress={resend} disabled={busy} /><View style={{ height: 8 }} /><Button kind="ghost" title="Giriş ekranına dön" onPress={() => setMode('in')} /></>}
        {(mode === 'forgot' || mode === 'reset') && <Button kind="ghost" title="Giriş ekranına dön" onPress={() => setMode('in')} />}
        {mode !== 'up' && <Text style={{ color: colors.sub, fontSize: 12, textAlign: 'center', marginTop: 24, lineHeight: 18 }}>
          {'Devam ederek '}
          <Text style={{ color: colors.brand }} onPress={() => router.push('/legal/terms')}>Kullanım Koşulları</Text>{'’nı ve '}
          <Text style={{ color: colors.brand }} onPress={() => router.push('/legal/privacy')}>Gizlilik Politikası</Text>{'’nı kabul etmiş olursunuz.'}
        </Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
