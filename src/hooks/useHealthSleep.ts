import { useQuery } from '@tanstack/react-query';

import { readLastNightSleep } from '@/lib/health/healthkit';
import type { HealthSleep } from '@/lib/sleep';
import { useHealthStore } from '@/store/useHealthStore';
import { useToday } from '@/store/useTodayStore';

// Last night's sleep from Apple Health, for the morning check-in's "Kiek
// miegojote?" card (design: "Rytas – miegas (Apple Sveikata)"). null when
// Health isn't connected (Settings → Apple Health), unavailable (Android, old
// builds) or has nothing for last night: the card then shows the −/+ stepper.
// `wanted` is false for check-ins that never show it (evening, edits), so the
// native read is skipped.
export function useHealthSleep(wanted = true): HealthSleep | null {
  const connected = useHealthStore((s) => s.enabled);
  const enabled = connected && wanted;
  const today = useToday();
  const { data } = useQuery({
    queryKey: ['health', 'sleep', today],
    queryFn: () => readLastNightSleep(new Date()),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
  return enabled ? (data ?? null) : null;
}
