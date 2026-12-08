import React, { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { Button, Field } from './ui';
import { Icon } from './Icon';
import * as a3 from '../lib/api3';
import { useAsync, friendly } from '../lib/useAsync';
import { colors } from '../lib/theme';
import { dateTR } from '../lib/format';

const LABEL = { open: 'İnceleniyor', accepted: 'Kabul edildi', rejected: 'Reddedildi' } as const;

/** Kaldırılmış kitap için: durum açıklaması, itiraz formu ve önceki itirazlar. */
export function AppealPanel({ bookId, title, onRestored }: { bookId: string; title: string; onRestored?: () => void }) {
  const list = useAsync(() => a3.myAppeals(bookId), [bookId]);
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const open = list.data?.some((a) => a.status === 'open');
  const left = 3 - (list.data?.length ?? 0);
  async function send() {
    setBusy(true);
    try { await a3.createAppeal(bookId, msg.trim()); setMsg(''); await list.reload(); Alert.alert('İtirazın alındı', 'Bir moderatör inceleyecek. Sonuç bildirim olarak gelir.'); }
    catch (e) { Alert.alert('İtiraz gönderilemedi', friendly(e)); } finally { setBusy(false); }
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, gap: 12 }} keyboardShouldPersistTaps="handled">
      <View style={{ backgroundColor: colors.blushTint, borderRadius: 14, padding: 14, gap: 6, flexDirection: 'row' }}>
        <Icon name="flag" size={22} color={colors.blushText} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.blushText, fontWeight: '700' }}>“{title}” yayından kaldırıldı</Text>
          <Text style={{ color: colors.ink, marginTop: 4 }}>Bildirimler sonrası bir moderatör bu kitabı kaldırdı. Kitap herkese kapalı; düzenleme yapılamaz. Kaldırmanın hatalı olduğunu düşünüyorsan gerekçeni yazarak itiraz edebilirsin.</Text>
        </View>
      </View>
      {list.data?.some((a) => a.status === 'accepted') && <Text style={{ color: colors.sageText }} onPress={onRestored}>İtirazın kabul edildi; kitap taslak olarak geri açıldı. Sayfayı yenile.</Text>}
      {open ? <Text style={{ color: colors.sub }}>Açık bir itirazın var; sonuçlanana kadar yenisini gönderemezsin.</Text>
        : left <= 0 ? <Text style={{ color: colors.sub }}>Bu kitap için itiraz hakkın doldu.</Text>
        : <>
          <Field label={`İtiraz gerekçesi (en az 10 karakter, ${left} hakkın kaldı)`} value={msg} onChangeText={setMsg} multiline maxLength={1000} style={{ minHeight: 110, textAlignVertical: 'top' }} />
          <Button title={busy ? 'Gönderiliyor…' : 'İtiraz et'} onPress={send} disabled={busy || msg.trim().length < 10} />
        </>}
      {!!list.data?.length && <Text style={{ color: colors.ink, fontWeight: '700', marginTop: 8 }}>İtirazların</Text>}
      {list.data?.map((a) => (
        <View key={a.id} style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 4 }}>
          <Text style={{ color: a.status === 'accepted' ? colors.sageText : a.status === 'rejected' ? colors.blushText : colors.sub, fontWeight: '700' }}>{LABEL[a.status]} · {dateTR(a.created_at)}</Text>
          <Text style={{ color: colors.ink }}>{a.message}</Text>
          {!!a.admin_note && <Text style={{ color: colors.sub }}>Moderatör notu: {a.admin_note}</Text>}
        </View>))}
    </ScrollView>
  );
}
