import { useMemo } from 'react';

import { useCheckinDays } from '@/hooks/useCheckins';
import { useProfile } from '@/hooks/useProfile';
import { usePresets } from '@/hooks/useRoutines';

import {
  countLoggedDays,
  getJourneyState,
  isCareStepDue,
  resolveTrainingEnabled,
  type JourneyState,
  type MilestoneKey,
} from '@/lib/journey';
import { useToday } from '@/store/useTodayStore';

// Same lookback as the oak and the check-in celebration, so they share one
// small (date, type) query.
const JOURNEY_LOOKBACK_DAYS = 365;
const ALL_UNLOCKED = getJourneyState(Number.MAX_SAFE_INTEGER);

export interface Journey {
  state: JourneyState;
  isUnlocked: (key: MilestoneKey) => boolean;
  trainingEnabled: boolean;
  careStepDue: boolean;
  isLoading: boolean;
}

export function useJourney(): Journey {
  const { checkinDays, isLoading: checkinsLoading } = useCheckinDays(JOURNEY_LOOKBACK_DAYS);
  const { profile, isLoading: profileLoading } = useProfile();
  const { presets: routines, isLoading: routinesLoading } = usePresets();
  const isLoading = checkinsLoading || profileLoading || routinesLoading;
  const today = useToday();

  return useMemo(() => {
    // While loading, report everything unlocked: an existing user should
    // never see locks flash on for a moment before their data arrives.
    const state = isLoading ? ALL_UNLOCKED : getJourneyState(countLoggedDays(checkinDays));
    return {
      state,
      isUnlocked: (key: MilestoneKey) => state.unlocked.has(key),
      trainingEnabled: resolveTrainingEnabled(profile, routines.length > 0),
      careStepDue: !isLoading && isCareStepDue(state, profile, today),
      isLoading,
    };
  }, [isLoading, checkinDays, profile, routines.length, today]);
}
