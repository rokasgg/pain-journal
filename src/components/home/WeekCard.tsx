import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Text, useColorScheme, View } from 'react-native';

import { useCheckinHistory } from '@/hooks/useCheckins';
import { useWeeklyTraining } from '@/hooks/useWeeklyTraining';
import { buildCheckinWeek } from '@/lib/checkinWeek';
import { WEEKDAY_LABELS_BY_LOCALE } from '@/lib/dates';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';
import { useToday } from '@/store/useTodayStore';

// Same amber sun / indigo moon as CheckinStatusCard's row tiles.
const MORNING_ICON_COLOR = '#d97706';
const EVENING_ICON_COLOR = '#4f46e5';
const TRAINING_ICON_COLOR = colors.accent;
const TRAINING_PLACEHOLDER_OPACITY = 0.45;
// Days that haven't happened yet are fainter than missed ones, so the past
// reads "empty" and the future "not yet".
const FUTURE_FACTOR = 0.4;

// One slot. Every visual state is a layer that's always rendered and shown via
// `style.opacity`: logging must not swap classes on a mounted element
// (NativeWind upgrade gotcha, CLAUDE.md). "Not yet today" is a dashed outlined
// circle (the user prefers it over a plain one). `placeholderOpacity` is how
// visible the grey empty-slot dot is: the training row uses a much fainter
// one, so a week that's on track for a 3-a-week goal doesn't look like a row
// of misses.
function Dot({
  logged,
  pendingToday,
  placeholderOpacity = 1,
  future = false,
}: {
  logged: boolean;
  pendingToday: boolean;
  placeholderOpacity?: number;
  future?: boolean;
}) {
  return (
    <View className="h-5 w-5">
      <View
        className="absolute inset-0 rounded-full bg-borderLight dark:bg-borderDark"
        style={{ opacity: !logged && !pendingToday ? placeholderOpacity * (future ? FUTURE_FACTOR : 1) : 0 }}
      />
      <View
        className="absolute inset-0 rounded-full border-2 border-dashed border-primary dark:border-primaryDark"
        style={{ opacity: pendingToday && !logged ? 1 : 0 }}
      />
      <View className="absolute inset-0 rounded-full bg-primary dark:bg-primaryDark" style={{ opacity: logged ? 1 : 0 }} />
    </View>
  );
}

export interface WeekCardProps {
  showTraining: boolean;
}

// "This week" on Home: one Mon–Sun grid with a row per habit (☀️ morning,
// 🌙 evening, 🏋️ training when it's on). It replaced two separate weekly
// cards that both showed a weekday row. The header is just the title and
// "N of 14 check-ins"; the training goal (x / 3) lives on Home's Training row.
export function WeekCard({ showTraining }: WeekCardProps) {
  const { t, locale } = useTranslation();
  const labels = WEEKDAY_LABELS_BY_LOCALE[locale];
  const scheme = useColorScheme();
  const todayInk = scheme === 'dark' ? colors.white : colors.black;
  const otherInk = scheme === 'dark' ? colors.gray : colors.strongGray;
  const today = useToday();

  const { checkins } = useCheckinHistory(30);
  const week = useMemo(() => buildCheckinWeek(checkins, today), [checkins, today]);

  const { progress: training } = useWeeklyTraining();
  const trainedDays = useMemo(() => new Set(training.trainedDays), [training.trainedDays]);

  return (
    <View className="gap-4 rounded-3xl bg-surface p-5 dark:bg-surfaceDark">
      <View className="flex-row items-center justify-between">
        <Text className="text-heading text-black dark:text-white">{t('home.thisWeek')}</Text>
        <Text className="text-sm text-gray">{t('home.weekCount', { done: week.logged, total: week.total })}</Text>
      </View>

      <View className="flex-row">
        {/* Row markers. Mirrors a day column's geometry (h-5 label row, gap-2,
            py-2, h-5 dots with gap-2) so each icon centres on its dot row. */}
        <View className="items-center gap-2">
          <View className="h-5" />
          <View className="gap-2 py-2">
            <View className="h-5 w-5 items-center justify-center" accessibilityLabel={t('home.morning')}>
              <Ionicons name="sunny" size={14} color={MORNING_ICON_COLOR} />
            </View>
            <View className="h-5 w-5 items-center justify-center" accessibilityLabel={t('home.evening')}>
              <Ionicons name="moon" size={13} color={EVENING_ICON_COLOR} />
            </View>
            {showTraining && (
              <View className="h-5 w-5 items-center justify-center" accessibilityLabel={t('home.trainingRow')}>
                <Ionicons name="barbell" size={15} color={TRAINING_ICON_COLOR} />
              </View>
            )}
          </View>
        </View>
        {week.days.map((day, index) => (
          <View key={day.date} className="flex-1 items-center gap-2">
            {/* Colour through `style` (no class swap), and no opacity fade:
                faded letters fell below 4.5:1 contrast. */}
            <Text className="h-5 text-sm font-semibold" style={{ color: day.isToday ? todayInk : otherInk }}>
              {labels[index]}
            </Text>
            <View className="relative items-center gap-2 px-2.5 py-2">
              <View
                pointerEvents="none"
                className="absolute inset-0 rounded-xl border-2 border-primary bg-primary/10 dark:border-primaryDark"
                style={{ opacity: day.isToday ? 1 : 0 }}
              />
              <Dot logged={day.morning} pendingToday={day.isToday && !day.morning} future={day.isFuture} />
              <Dot logged={day.evening} pendingToday={day.isToday && !day.evening} future={day.isFuture} />
              {showTraining && <Dot logged={trainedDays.has(day.date)} pendingToday={day.isToday} future={day.isFuture} placeholderOpacity={TRAINING_PLACEHOLDER_OPACITY} />}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}
