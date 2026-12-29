import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BookCover } from '../../components/book/BookCover';
import { BookTile, openBook } from '../../components/book/BookItems';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ProgressBar, ProgressRing } from '../../components/common/Progress';
import { Screen } from '../../components/common/Screen';
import { Text } from '../../components/common/Text';
import { useLibrary } from '../../features/library/LibraryProvider';
import { useSettings } from '../../features/settings/SettingsProvider';
import { formatDuration, readingSummary } from '../../features/statistics/reading';
import { continueBook, recentActivities, summarize, type Activity } from '../../features/statistics/summary';
import { fileUri } from '../../services/storage/bookFiles';
import { useResponsive } from '../../hooks/useResponsive';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import { formatDate, greetingFor, initials } from '../../utils/format';

const ACTIVITY = {
  added: { icon: 'add-circle-outline', label: 'Kitaplığa eklendi' },
  opened: { icon: 'book-outline', label: 'Okundu' },
  completed: { icon: 'checkmark-circle-outline', label: 'Tamamlandı' },
} as const satisfies Record<Activity['type'], object>;

export default function Home() {
  const { books, sessions } = useLibrary();
  const { settings } = useSettings();
  const { colors } = useTheme();
  const { isTablet } = useResponsive();
  const current = continueBook(books);
  const { reading, completed } = summarize(books);
  const name = settings.userName.trim();
  const goalSeconds = settings.dailyGoalMinutes * 60;
  const { todaySeconds, streak } = readingSummary(sessions, books, settings.dailyGoalMinutes, Date.now());
  const remaining = Math.max(0, goalSeconds - todaySeconds);

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="largeTitle">{greetingFor(new Date())}</Text>
          <Text tone="secondary">
            {books.length === 0
              ? name
                ? `${name}, kitaplığın seni bekliyor`
                : 'Kitaplığın seni bekliyor'
              : `${name ? `${name}, ` : ''}${reading} kitap okunuyor · ${completed} tamamlandı`}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Profil"
          onPress={() => router.navigate('/profile')}
          style={[styles.avatar, { backgroundColor: colors.card, borderColor: colors.divider }]}>
          {settings.profilePhoto ? (
            <Image source={{ uri: fileUri(settings.profilePhoto) }} style={styles.photo} />
          ) : name ? (
            <Text variant="heading" tone="accent">
              {initials(name)}
            </Text>
          ) : (
            <Ionicons name="person-outline" size={20} color={colors.accent} />
          )}
        </Pressable>
      </View>

      {books.length === 0 ? (
        <EmptyState
          icon="book-outline"
          title="İlk kitabını ekle"
          message="Dosyalar veya iCloud Drive'daki PDF'lerini seç. Kitapların yalnızca bu cihazda saklanır."
          actionLabel="PDF ekle"
          onAction={() => router.push('/import')}
        />
      ) : (
        <>
          {current && (
            <View style={styles.section}>
              <Text variant="title">Okumaya devam et</Text>
              <Card style={styles.continueCard}>
                <BookCover book={current} width={isTablet ? 120 : 92} />
                <View style={styles.continueInfo}>
                  <Text variant="heading" numberOfLines={2}>
                    {current.title}
                  </Text>
                  <Text variant="caption" tone="secondary" numberOfLines={1}>
                    {current.author}
                  </Text>
                  <ProgressBar value={current.progress} />
                  <Text variant="small" tone="secondary">
                    Sayfa {current.lastReadPage}
                    {current.pageCount ? ` / ${current.pageCount}` : ''} · %{Math.round(current.progress * 100)}
                  </Text>
                  <Button
                    label="Okumaya devam et"
                    onPress={() => router.push({ pathname: '/reader/[bookId]', params: { bookId: current.id } })}
                  />
                </View>
              </Card>
            </View>
          )}

          <View style={styles.section}>
            <Text variant="title">Son eklenenler</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
              {books.slice(0, 12).map((book) => (
                <BookTile key={book.id} book={book} width={isTablet ? 140 : 108} />
              ))}
            </ScrollView>
          </View>
        </>
      )}

      <Card style={styles.goal}>
        <ProgressRing value={todaySeconds / goalSeconds}>
          <Text variant="title">{Math.floor(todaySeconds / 60)}</Text>
          <Text variant="small" tone="secondary">
            / {settings.dailyGoalMinutes} dk
          </Text>
        </ProgressRing>
        <View style={styles.flex}>
          <Text variant="heading">Günlük okuma hedefi</Text>
          <Text variant="caption" tone="secondary">
            {remaining
              ? `Bugün ${formatDuration(todaySeconds)} okudun. Kalan: ${Math.ceil(remaining / 60)} dk.`
              : 'Bugünkü hedefini tamamladın.'}
            {streak > 1 ? ` Seri: ${streak} gün.` : ''}
          </Text>
        </View>
      </Card>

      {books.length > 0 && (
        <View style={styles.section}>
          <Text variant="title">Son aktiviteler</Text>
          <Card style={styles.activities}>
            {recentActivities(books).map((activity) => (
              <Pressable key={activity.key} accessibilityRole="button" onPress={() => openBook(activity.book)} style={styles.activity}>
                <Ionicons name={ACTIVITY[activity.type].icon} size={20} color={colors.accent} />
                <View style={styles.flex}>
                  <Text variant="caption" numberOfLines={1}>
                    {activity.book.title}
                  </Text>
                  <Text variant="small" tone="secondary">
                    {ACTIVITY[activity.type].label} · {formatDate(activity.at)}
                  </Text>
                </View>
              </Pressable>
            ))}
          </Card>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  photo: { width: 42, height: 42, borderRadius: 21 },
  avatar: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  section: { gap: spacing.md },
  continueCard: { flexDirection: 'row', gap: spacing.lg },
  continueInfo: { flex: 1, gap: spacing.sm, justifyContent: 'center' },
  shelf: { gap: spacing.md },
  goal: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  activities: { gap: spacing.md },
  activity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 36 },
});
