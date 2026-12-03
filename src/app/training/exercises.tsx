import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BodyAreaIcon } from '@/components/training/BodyAreaIcon';
import { PremiumBadge } from '@/components/premium/PremiumBadge';
import { ActionSheet, type ActionSheetAction } from '@/components/ui/ActionSheet';
import { SettingsRow } from '@/components/settings/SettingsRow';
import { SettingsSection } from '@/components/settings/SettingsSection';
import { useExercises } from '@/hooks/useExercises';
import { usePremium } from '@/hooks/usePremium';
import { paywallHref } from '@/hooks/usePremiumAction';
import { usePresets } from '@/hooks/useRoutines';
import { useWeeklyTraining } from '@/hooks/useWeeklyTraining';
import { exerciseArea } from '@/lib/exerciseBodyArea';
import { formatCount } from '@/lib/i18n/plural';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';

// "My exercises": the library, the presets that pre-tick a set of it, and
// the (Premium) import from a physio sheet / visit / description. All of
// this except the import is free.
const COLLAPSED_EXERCISES = 5;

export default function MyExercisesScreen() {
  const router = useRouter();
  const { t, locale } = useTranslation();
  const { isPremium } = usePremium();
  const { exercises, isLoading: exercisesLoading } = useExercises();
  const { presets, isLoading: presetsLoading } = usePresets();
  const insets = useSafeAreaInsets();
  const { progress, goal, setGoal } = useWeeklyTraining();
  const [showAllExercises, setShowAllExercises] = useState(false);
  const [goalSheetOpen, setGoalSheetOpen] = useState(false);
  const goalActions: ActionSheetAction[] = [1, 2, 3, 4, 5, 6, 7].map((n) => ({
    label: t('training.goalOption', { count: n }),
    onPress: () => {
      setGoalSheetOpen(false);
      void setGoal(n);
    },
  }));
  const visibleExercises = showAllExercises ? exercises : exercises.slice(0, COLLAPSED_EXERCISES);
  const libraryIds = new Set(exercises.map((exercise) => exercise.id));

  if (exercisesLoading || presetsLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-background dark:bg-backgroundDark">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background dark:bg-backgroundDark">
      <ScrollView contentContainerClassName="gap-8 px-5 pb-8 pt-4">
        <SettingsSection>
          <SettingsRow
            icon="flag-outline"
            title={t('training.weeklyGoal')}
            subtitle={`${progress.count} / ${progress.goal} ${t('training.thisWeek')}`}
            value={t('training.goalOption', { count: goal })}
            onPress={() => setGoalSheetOpen(true)}
          />
        </SettingsSection>

        {/* Sets first: one tap logs a whole day, which is what people use most. */}
        <SettingsSection title={t('training.presetsSection')} footer={t('training.presetsFooter')}>
          {[
            ...presets.map((preset) => {
              const count = formatCount(preset.exercise_ids.filter((id) => libraryIds.has(id)).length, 'exercise', locale);
              return (
                <SettingsRow
                  key={preset.id}
                  icon="albums-outline"
                  title={preset.title}
                  subtitle={preset.in_rotation ? count : `${count} · ${t('training.hiddenBadge')}`}
                  onPress={() => router.push(`/training/preset/${preset.id}` as Href)}
                />
              );
            }),
            <SettingsRow
              key="new"
              icon="add"
              title={t('training.newPreset')}
              onPress={() => router.push('/training/preset/new' as Href)}
            />,
          ]}
        </SettingsSection>

        <SettingsSection title={t('training.exercisesSection')} footer={t('training.exercisesFooter')}>
          {[
            ...visibleExercises.map((exercise) => (
              <SettingsRow
                key={exercise.id}
                leading={<BodyAreaIcon area={exerciseArea(exercise)} />}
                title={exercise.name}
                subtitle={[exercise.target_sets_reps, exercise.muscle_group].filter(Boolean).join(' · ') || undefined}
                onPress={() => router.push(`/training/exercise/${exercise.id}` as Href)}
              />
            )),
            ...(exercises.length > COLLAPSED_EXERCISES
              ? [
                  <SettingsRow
                    key="toggle"
                    title={
                      showAllExercises
                        ? t('training.showLessExercises')
                        : t('training.showAllExercises', { count: exercises.length })
                    }
                    accessory={<Ionicons name={showAllExercises ? 'chevron-up' : 'chevron-down'} size={18} color={colors.gray} />}
                    onPress={() => setShowAllExercises((value) => !value)}
                  />,
                ]
              : []),
            <SettingsRow
              key="new"
              icon="add"
              title={t('training.newExercise')}
              onPress={() => router.push('/training/exercise/new' as Href)}
            />,
          ]}
        </SettingsSection>

        <SettingsSection footer={t('training.importBody')}>
          <SettingsRow
            icon="document-text-outline"
            title={t('training.importTitle')}
            accessory={isPremium ? undefined : <PremiumBadge />}
            onPress={() => router.push((isPremium ? '/routine/new' : paywallHref('routines')) as Href)}
          />
        </SettingsSection>
      </ScrollView>

      {/* Pinned: the page's one primary action must never be below the lists. */}
      <View
        className="border-t border-borderLight bg-background px-5 pt-3 dark:border-borderDark dark:bg-backgroundDark"
        style={{ paddingBottom: Math.max(insets.bottom, 12) }}
      >
        <Pressable
          onPress={() => router.push('/training/log' as Href)}
          accessibilityRole="button"
          className="items-center rounded-xl bg-primary py-4 active:opacity-90 dark:bg-primaryDark"
        >
          <Text className="text-nav text-white">{t('training.logTraining')}</Text>
        </Pressable>
      </View>
      <ActionSheet visible={goalSheetOpen} actions={goalActions} onCancel={() => setGoalSheetOpen(false)} />
    </View>
  );
}
