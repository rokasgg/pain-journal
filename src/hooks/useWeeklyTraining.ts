import { useEffect, useMemo } from 'react';

import { useExerciseLogHistory } from '@/hooks/useExerciseLogs';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { weeklyTrainingProgress } from '@/lib/trainingInsights';
import { useToday } from '@/store/useTodayStore';
import { useTrainingStore } from '@/store/useTrainingStore';
import { haptics } from '@/utils/haptics';
import { toast } from '@/utils/toast';

// This week's training against the weekly goal (a goal, not a streak: rest
// days never break anything). `celebrate` is for the one caller that owns
// the success buzz, so it fires once per week, not once per subscriber.
export function useWeeklyTraining({ celebrate = false }: { celebrate?: boolean } = {}) {
  // ~12 weeks so weeks-in-a-row can be counted.
  const { logs } = useExerciseLogHistory(84);
  const { profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const today = useToday();
  const goal = profile?.weekly_training_goal ?? 3;
  const progress = useMemo(() => weeklyTrainingProgress(logs, goal, today), [logs, goal, today]);

  useEffect(() => {
    if (!celebrate || !progress.goalMet) return;
    const { celebratedWeeks, markCelebrated } = useTrainingStore.getState();
    if (celebratedWeeks.includes(progress.weekStart)) return;
    markCelebrated(progress.weekStart);
    haptics.success();
  }, [celebrate, progress.goalMet, progress.weekStart]);

  const setGoal = async (next: number) => {
    if (next === goal) return;
    haptics.tick();
    const { error } = await updateProfile.mutateAsync({ weekly_training_goal: next });
    if (error) toast.error(error);
  };

  return { progress, goal, setGoal };
}
