import { useQuery } from '@tanstack/react-query';
import { parseISO } from 'date-fns';

import { readDayActivity, type HealthActivity } from '@/lib/health/healthkit';
import { useHealthStore } from '@/store/useHealthStore';

// A day's steps and workouts from Apple Health, for the evening check-in.
// null when Health isn't connected or unavailable.
// `wanted` is false for check-ins that never show it (morning, edits), so the
// native read is skipped.
export function useHealthActivity(date: string, wanted = true): HealthActivity | null {
  const connected = useHealthStore((s) => s.enabled);
  const enabled = connected && wanted;
  const { data } = useQuery({
    queryKey: ['health', 'activity', date],
    queryFn: () => readDayActivity(parseISO(date), new Date()),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
  return enabled ? (data ?? null) : null;
}
