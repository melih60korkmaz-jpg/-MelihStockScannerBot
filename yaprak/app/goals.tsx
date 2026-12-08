import { Icon } from '../src/components/Icon';
import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, ErrorState, Field, H, Loading } from '../src/components/ui';
import { FadeIn, PressableScale } from '../src/components/Motion';
import { BadgeCelebrate } from '../src/components/BadgeCelebrate';
import * as api from '../src/lib/api';
import * as v2 from '../src/lib/api2';
import { useAsync, friendly } from '../src/lib/useAsync';
import { useAuth } from '../src/lib/auth';
import { useBusy } from '../src/lib/useBusy';
import { colors } from '../src/lib/theme';
import { DISPLAY } from '../src/lib/fonts';

const mins = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} sa ${Math.floor((s % 3600) / 60)} dk` : `${Math.floor(s / 60)} dk`);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const MILES = [3, 7, 30, 100, 365];

function Bar({ label, now, goal, unit }: { label: string; now: number; goal: number; unit: string }) {
  const p = goal > 0 ? Math.min(100, Math.round((now / goal) * 100)) : 0;
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: colors.ink, fontWeight: '600' }}>{label}</Text>
        <Text style={{ color: colors.sub }}>{goal > 0 ? `${Math.round(now)} / ${goal} ${unit}${p >= 100 ? ' · hedef tamam' : ''}` : 'Hedef yok'}</Text></View>
      <View style={{ height: 10, backgroundColor: colors.line, borderRadius: 5, marginTop: 6 }}><View style={{ height: 10, borderRadius: 5, backgroundColor: p >= 100 ? colors.accent : colors.brand, width: `${p}%` }} /></View>
    </View>);
}
function Calendar({ rows }: { rows: { day: string; seconds: number }[] }) {
  const map = new Map(rows.map((r) => [r.day, r.seconds])); const today = new Date(); today.setHours(12, 0, 0, 0);
  const start = new Date(today); start.setDate(start.getDate() - 83 - ((today.getDay() + 6) % 7)); // pazartesiye hizala
  const cols: { day: string; s: number; future: boolean }[][] = [];
  for (let w = 0; w < 13; w++) { const col = []; for (let d = 0; d < 7; d++) { const dt = new Date(start); dt.setDate(start.getDate() + w * 7 + d); const k = iso(dt); col.push({ day: k, s: map.get(k) ?? 0, future: dt > today }); } cols.push(col); }
  const tone = (s: number) => (s >= 1800 ? colors.brandDark : s >= 600 ? colors.brand : s >= 60 ? colors.sage : colors.line);
  return (
    <View accessibilityLabel="Okuma takvimi, son 13 hafta" style={{ flexDirection: 'row', gap: 4, justifyContent: 'center' }}>
      {cols.map((col, i) => <View key={i} style={{ gap: 4 }}>{col.map((c) => <View key={c.day} style={{ width: 20, height: 20, borderRadius: 5, backgroundColor: c.future ? 'transparent' : tone(c.s), opacity: c.future ? 0 : 1 }} />)}</View>)}
    </View>);
}

export default function Goals() {
  const { userId } = useAuth(); const router = useRouter();
  const ov = useAsync(v2.readerOverview, []);
  const cal = useAsync(() => { const t = new Date(); const f = new Date(); f.setDate(t.getDate() - 100); return v2.readingCalendar(iso(f), iso(t)); }, []);
  const badges = useAsync(async () => { const [all, mine] = await Promise.all([api.allBadges(), api.earnedBadges(userId!)]); return { all, mine }; }, [userId]);
  const [d, setD] = useState('0'); const [w, setW] = useState('0'); const [m, setM] = useState('0'); const [notify, setNotify] = useState(true);
  const [busy, run] = useBusy(); const [fresh, setFresh] = useState<api.BadgeRow[]>([]);
  useEffect(() => { if (ov.data) { setD(String(ov.data.daily_goal)); setW(String(ov.data.weekly_goal)); setM(String(ov.data.monthly_goal)); setNotify(ov.data.notify_goals); } }, [ov.data]);
  useEffect(() => { (async () => { const keys = await api.awardBadges(); if (keys.length) { const all = await api.allBadges(); setFresh(all.filter((b) => keys.includes(b.key))); badges.reload(); } })().catch(() => {}); }, []); // eslint-disable-line
  if (ov.error) return <ErrorState message={ov.error} onRetry={ov.reload} />;
  if (!ov.data) return <Loading />;
  const o = ov.data;
  const save = () => run(async () => {
    const dd = parseInt(d || '0', 10), ww = parseInt(w || '0', 10), mm = parseInt(m || '0', 10);
    if ([dd, ww, mm].some((x) => isNaN(x) || x < 0) || dd > 1440 || ww > 1680 || mm > 60) { Alert.alert('Geçersiz hedef', 'Günlük en fazla 1440, haftalık en fazla 1680 dakika; aylık en fazla 60 kitap.'); return; }
    try { await v2.updateGoals(userId!, { daily_goal_minutes: dd, weekly_goal_minutes: ww, monthly_book_goal: mm, notify_goals: notify }); await ov.reload(); Alert.alert('Hedeflerin kaydedildi'); } catch (e) { Alert.alert('Kaydedilemedi', friendly(e)); }
  });
  const earned = new Set(badges.data?.mine ?? []);
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <FadeIn><View style={{ backgroundColor: colors.brandDark, borderRadius: 20, padding: 20, alignItems: 'center' }}>
        <Text style={{ color: colors.onBrand, fontSize: 13 }}>Okuma serisi</Text>
        <Text accessibilityLabel={`${o.streak} günlük seri`} style={{ color: colors.onBrand, fontSize: 52, fontFamily: DISPLAY }}>{o.streak}<Text style={{ fontSize: 18 }}> gün</Text></Text>
        <Text style={{ color: colors.onBrand, fontSize: 12 }}>En uzun seri: {o.longest_streak} gün · bugün {mins(o.today_seconds)}</Text>
        <Text style={{ color: colors.onBrand, opacity: 0.7, fontSize: 11, marginTop: 6, textAlign: 'center' }}>Seri, okuyucu ekranında günde en az 1 dakika gerçekten okuyarak kazanılır; uygulamayı açmak yetmez.</Text>
      </View></FadeIn>
      <H>Hedeflerim</H>
      <Bar label="Günlük" now={o.today_seconds / 60} goal={o.daily_goal} unit="dk" />
      <Bar label="Haftalık" now={o.week_seconds / 60} goal={o.weekly_goal} unit="dk" />
      <Bar label="Bu ay tamamlanan kitap" now={o.month_books} goal={o.monthly_goal} unit="kitap" />
      <Field label="Günlük hedef (dakika, 0 = kapalı)" value={d} onChangeText={setD} keyboardType="number-pad" />
      <Field label="Haftalık hedef (dakika, 0 = kapalı)" value={w} onChangeText={setW} keyboardType="number-pad" />
      <Field label="Aylık kitap hedefi (0 = kapalı)" value={m} onChangeText={setM} keyboardType="number-pad" />
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
        <View style={{ flex: 1, paddingRight: 12 }}><Text style={{ color: colors.ink }}>Hedef bildirimleri</Text><Text style={{ color: colors.sub, fontSize: 12 }}>Hedefe ulaşınca bir kez bildirilir. Hatırlatma veya baskı bildirimi göndermeyiz.</Text></View>
        <Switch value={notify} onValueChange={setNotify} />
      </View>
      <Button title={busy ? 'Bekleyin…' : 'Hedefleri kaydet'} onPress={save} disabled={busy} />
      <H>Okuma takvimi</H>
      {cal.data ? <Calendar rows={cal.data} /> : <Text style={{ color: colors.sub }}>Yükleniyor…</Text>}
      <Text style={{ color: colors.sub, fontSize: 12, textAlign: 'center', marginTop: 8 }}>Son 13 hafta · koyu renk = daha çok okuma</Text>
      <H>Seri başarıları</H>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {MILES.map((n) => { const ok = o.longest_streak >= n; return (
          <View key={n} style={{ width: '18%', minWidth: 58, alignItems: 'center', padding: 8, borderRadius: 12, backgroundColor: ok ? colors.tint : colors.card, borderWidth: 1, borderColor: ok ? colors.brand : colors.line, opacity: ok ? 1 : 0.6 }}>
            <Icon name={ok ? 'flame' : 'lock'} size={20} color={ok ? colors.blush : colors.sub} /><Text style={{ color: colors.ink, fontWeight: '700' }}>{n}</Text><Text style={{ color: colors.sub, fontSize: 10 }}>gün</Text></View>); })}
      </View>
      <H>Toplamlar</H>
      <View style={{ backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 4 }}>
        <Text style={{ color: colors.ink }}>Toplam okuma süresi: <Text style={{ fontWeight: '700' }}>{mins(o.total_seconds)}</Text></Text>
        <Text style={{ color: colors.ink }}>Tamamlanan kitap: <Text style={{ fontWeight: '700' }}>{o.books_completed}</Text></Text>
        <Text style={{ color: colors.ink }}>Okunan bölüm: <Text style={{ fontWeight: '700' }}>{o.chapters_read}</Text></Text>
        <Text style={{ color: colors.ink }}>Kazanılan rozet: <Text style={{ fontWeight: '700' }}>{earned.size} / {badges.data?.all.length ?? '…'}</Text></Text>
      </View>
      <View style={{ gap: 10, marginTop: 16 }}>
        <PressableScale onPress={() => router.push('/summary')} accessibilityRole="button" accessibilityLabel="Yıllık okuma özetim" style={{ padding: 16, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line }}><Text style={{ color: colors.ink, fontWeight: '700' }}>Yıllık okuma özetim</Text><Text style={{ color: colors.sub }}>Paylaşılabilir kartla yılını gör</Text></PressableScale>
        <PressableScale onPress={() => router.push(`/garden/${userId}`)} accessibilityRole="button" accessibilityLabel="Bahçem" style={{ padding: 16, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line }}><Text style={{ color: colors.ink, fontWeight: '700' }}>Bahçem</Text><Text style={{ color: colors.sub }}>Okuduğun her kitap bir ağaç</Text></PressableScale>
      </View>
      <BadgeCelebrate badges={fresh} onClose={() => setFresh([])} />
    </ScrollView>
  );
}
