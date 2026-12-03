import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ActionSheet, type ActionSheetAction } from '@/components/ui/ActionSheet';
import { useCheckinHistory } from '@/hooks/useCheckins';
import { useExerciseLogHistory } from '@/hooks/useExerciseLogs';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { buildCheckinWeek } from '@/lib/checkinWeek';
import { WEEKDAY_LABELS_BY_LOCALE } from '@/lib/dates';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { weeklyTrainingProgress } from '@/lib/trainingInsights';
import { useToday } from '@/store/useTodayStore';
import { useTrainingStore } from '@/store/useTrainingStore';
import { haptics } from '@/utils/haptics';
import { toast } from '@/utils/toast';

// Same amber sun / indigo moon as CheckinStatusCard's row tiles.
const MORNING_ICON_COLOR = '#d97706';
const EVENING_ICON_COLOR = '#4f46e5';
const TRAINING_ICON_COLOR = '#0d9488';

const GOAL_OPTIONS = [1, 2, 3, 4, 5, 6, 7];

// One slot. Every visual state is a layer that's always rendered and shown via
// `style.opacity`: logging must not swap classes on a mounted element
// (NativeWind upgrade gotcha, CLAUDE.md).
function Dot({ logged, pendingToday }: { logged: boolean; pendingToday: boolean }) {
  return (
    <View className="h-5 w-5">
      <View
        className="absolute inset-0 rounded-full bg-borderLight dark:bg-borderDark"
        style={{ opacity: logged || pendingToday ? 0 : 1 }}
      />
      <View
        className="absolute inset-0 rounded-full border-2 border-dashed border-primary dark:border-primaryDark"
        style={{ opacity: pendingToday ? 1 : 0 }}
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
// cards that both showed a weekday row. Check-ins count "N of 14"; training
// is a weekly goal, not a streak: a rest day never "breaks" anything, and
// today's training slot is never drawn as pending.
export function WeekCard({ showTraining }: WeekCardProps) {
  const { t, locale } = useTranslation();
  const labels = WEEKDAY_LABELS_BY_LOCALE[locale];
  const today = useToday();

  const { checkins } = useCheckinHistory(30);
  const week = useMemo(() => buildCheckinWeek(checkins, today), [checkins, today]);

  // ~12 weeks so weeks-in-a-row can be counted.
  const { logs: exerciseLogs } = useExerciseLogHistory(84);
  const { profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const weeklyGoal = profile?.weekly_training_goal ?? 3;
  const training = useMemo(
    () => weeklyTrainingProgress(exerciseLogs, weeklyGoal, today),
    [exerciseLogs, weeklyGoal, today],
  );
  const trainedDays = useMemo(() => new Set(training.trainedDays), [training.trainedDays]);
  const [isGoalSheetOpen, setIsGoalSheetOpen] = useState(false);

  // One success buzz the first time the goal is reached in a given week.
  useEffect(() => {
    if (!showTraining || !training.goalMet) return;
    const { celebratedWeeks, markCelebrated } = useTrainingStore.getState();
    if (celebratedWeeks.includes(training.weekStart)) return;
    markCelebrated(training.weekStart);
    haptics.success();
  }, [showTraining, training.goalMet, training.weekStart]);

  const remaining = Math.max(training.goal - training.count, 0);
  const trainingFooter =
    training.weeksInARow >= 2
      ? t('training.weeksInARow', { count: training.weeksInARow })
      : training.goalMet
        ? t('training.goalReached')
        : t('training.remaining', { count: remaining });

  const goalActions: ActionSheetAction[] = GOAL_OPTIONS.map((goal) => ({
    label: t('training.goalOption', { count: goal }),
    onPress: async () => {
      setIsGoalSheetOpen(false);
      if (goal === training.goal) return;
      haptics.tick();
      const { error } = await updateProfile.mutateAsync({ weekly_training_goal: goal });
      if (error) toast.error(error);
    },
  }));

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
            <Text
              className="h-5 text-sm font-semibold text-black dark:text-white"
              style={{ opacity: day.isToday ? 1 : 0.45 }}
            >
              {labels[index]}
            </Text>
            <View className="relative items-center gap-2 px-2.5 py-2">
              <View
                pointerEvents="none"
                className="absolute inset-0 rounded-xl border-2 border-primary bg-primary/10 dark:border-primaryDark"
                style={{ opacity: day.isToday ? 1 : 0 }}
              />
              <Dot logged={day.morning} pendingToday={day.isToday && !day.morning} />
              <Dot logged={day.evening} pendingToday={day.isToday && !day.evening} />
              {showTraining && <Dot logged={trainedDays.has(day.date)} pendingToday={false} />}
            </View>
          </View>
        ))}
      </View>

      {showTraining && (
        <View className="flex-row items-center justify-between gap-3">
          <Text className="flex-shrink text-sm font-medium text-strongGray dark:text-white">{trainingFooter}</Text>
          <Pressable
            onPress={() => setIsGoalSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t('training.changeGoal')}
            hitSlop={8}
            className="flex-row items-baseline gap-1 rounded-full bg-primaryMuted px-3 py-1 active:opacity-70 dark:bg-primaryMutedDark"
          >
            <Text className="text-base font-bold text-black dark:text-white">
              {training.count} / {training.goal}
            </Text>
            <Text className="text-xs text-strongGray dark:text-gray">{t('training.thisWeek')}</Text>
          </Pressable>
        </View>
      )}

      {showTraining && (
        <ActionSheet visible={isGoalSheetOpen} actions={goalActions} onCancel={() => setIsGoalSheetOpen(false)} />
      )}
    </View>
  );
}
