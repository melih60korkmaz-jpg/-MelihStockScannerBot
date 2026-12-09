import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorState, Field, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import { supabase } from '../../src/lib/supabase';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { colors } from '../../src/lib/theme';

/** Telif hakkı ihlal bildirimi: hak sahibi bilgileri ve doğruluk beyanı gerekir; bildirim moderasyon kuyruğuna düşer. */
export default function CopyrightReport() {
  const { id } = useLocalSearchParams<{ id: string }>(); const router = useRouter();
  const book = useAsync(() => api.getBook(id), [id]);
  const [name, setName] = useState(''); const [contact, setContact] = useState(''); const [original, setOriginal] = useState(''); const [statement, setStatement] = useState('');
  const [ok, setOk] = useState(false); const [busy, setBusy] = useState(false);
  const valid = name.trim().length >= 2 && contact.trim().length >= 5 && original.trim().length >= 5 && statement.trim().length >= 20 && ok;
  async function send() {
    if (!valid || busy) return; setBusy(true);
    try {
      const r = await supabase.rpc('report_copyright', { p_book: id, p_name: name, p_contact: contact, p_original: original, p_statement: statement, p_declared: ok });
      if (r.error) throw new Error(r.error.message);
      Alert.alert('Bildirimin alındı', 'Moderatörler inceleyecek. Girdiğin iletişim bilgisi yalnızca yönetim ekibi tarafından görülür.', [{ text: 'Tamam', onPress: () => router.back() }]);
    } catch (e) { Alert.alert('Gönderilemedi', friendly(e)); } finally { setBusy(false); }
  }
  if (book.error) return <ErrorState message={book.error} onRetry={book.reload} />;
  if (book.loading && !book.data) return <Loading />;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 8 }} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 18, fontWeight: '700' }}>Telif hakkı ihlali bildir</Text>
        <Text style={{ color: colors.sub }}>“{book.data?.title}” kitabının sana ait bir eseri izinsiz kullandığını düşünüyorsan formu doldur. Asılsız bildirimler hesabına yaptırım getirebilir.</Text>
        <Field label="Hak sahibinin adı soyadı" value={name} onChangeText={setName} maxLength={120} />
        <Field label="İletişim (e-posta veya telefon)" value={contact} onChangeText={setContact} maxLength={160} autoCapitalize="none" keyboardType="email-address" />
        <Field label="Özgün eser / kaynak (kitap adı, bağlantı, yayın bilgisi)" value={original} onChangeText={setOriginal} maxLength={240} />
        <Field label="Açıklama (hangi bölümler, nasıl kullanılmış; en az 20 karakter)" value={statement} onChangeText={setStatement} multiline maxLength={400} style={{ minHeight: 90, textAlignVertical: 'top' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 8 }}>
          <Switch value={ok} onValueChange={setOk} accessibilityLabel="Doğruluk beyanı" />
          <Text style={{ flex: 1, color: colors.ink }}>Bildirimin doğru olduğunu ve eserin hak sahibi olduğumu ya da hak sahibi adına yetkili olduğumu beyan ederim.</Text>
        </View>
        <Button title={busy ? 'Gönderiliyor…' : 'Bildirimi gönder'} disabled={!valid || busy} onPress={send} />
        <Pressable onPress={() => router.push('/legal/terms')} accessibilityRole="link"><Text style={{ color: colors.brand, marginTop: 8 }}>Kullanım şartları</Text></Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
