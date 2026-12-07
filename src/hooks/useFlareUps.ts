import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { parseISO, subDays } from 'date-fns';
import { useEffect, useState } from 'react';

import { useSession } from '@/hooks/useSession';
import { minutesSince } from '@/lib/dates';
import { t } from '@/lib/i18n/useTranslation';
import { supabase } from '@/lib/supabase';
import { useToday } from '@/store/useTodayStore';
import type { FlareUp, FlareUpInsert } from '@/types/database.types';

const FOLLOW_UP_WINDOW_DAYS = 5;

export function useFlareUps(days = 30) {
  const { user } = useSession();
  const today = useToday();
  const since = subDays(parseISO(today), days).toISOString();

  const { data: flareUps, isLoading } = useQuery({
    queryKey: ['flareUps', user?.id, days],
    queryFn: async (): Promise<FlareUp[]> => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('flare_ups')
        .select('*')
        .eq('user_id', user.id)
        .gte('occurred_at', since)
        .order('occurred_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as FlareUp[];
    },
    enabled: !!user,
    staleTime: 60_000,
  });

  return { flareUps: flareUps ?? [], isLoading };
}

export function useUpdateFlareUp() {
  const { user } = useSession();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: { id: string } & Partial<Omit<FlareUpInsert, 'user_id'>>): Promise<{ error: string | null }> => {
      if (!user) return { error: t('common.notSignedIn') };

      const { error } = await supabase
        .from('flare_ups')
        .update({ ...updates, status_updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', user.id);

      return { error: error?.message ?? null };
    },
    onSuccess: (result) => {
      if (!result.error) {
        queryClient.invalidateQueries({ queryKey: ['flareUps', user?.id] });
      }
    },
  });
}

// Best-effort: any flare-up still 'ongoing'/'unknown' after FOLLOW_UP_WINDOW_DAYS
// gets auto-closed so nothing stays "open" forever without the user having to
// keep answering the morning follow-up prompt. Same silent-failure convention
// as refreshPhysioFocus in usePhysioAssessments.ts.
async function autoResolveStaleFlareUps(userId: string) {
  try {
    const { data: stale } = await supabase
      .from('flare_ups')
      .select('id, occurred_at')
      .eq('user_id', userId)
      .in('status', ['ongoing', 'unknown']);

    if (!stale) return;

    const cutoff = subDays(new Date(), FOLLOW_UP_WINDOW_DAYS);
    const toResolve = stale.filter((flareUp) => new Date(flareUp.occurred_at) < cutoff);

    await Promise.all(
      toResolve.map((flareUp) =>
        supabase
          .from('flare_ups')
          .update({
            status: 'resolved',
            status_updated_at: new Date().toISOString(),
            resolved_duration_minutes: minutesSince(flareUp.occurred_at),
            resolution_note: 'auto-resolved after 5 days',
          })
          .eq('id', flareUp.id),
      ),
    );
  } catch {
    // Silently ignore — the prompt just won't refresh until next time.
  }
}

// Drives the morning check-in's optional flare-up follow-up prompt: the most
// recent flare-up from the last FOLLOW_UP_WINDOW_DAYS whose status is still
// 'ongoing'/'unknown', or null if there's nothing to ask about.
// `isLoading` stays true until the flare-ups are loaded *and* today's stale
// sweep has settled, so the candidate doesn't change after the wizard shows.
// The sweep runs once per user per day, not on every mount.
const sweeps = new Map<string, Promise<void>>();

export function useFlareUpFollowUpCandidate() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  const today = useToday();
  const { flareUps, isLoading: flareUpsLoading } = useFlareUps(FOLLOW_UP_WINDOW_DAYS);
  const sweepKey = user ? `${user.id}:${today}` : null;
  const [sweptKey, setSweptKey] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !sweepKey) return;
    let sweep = sweeps.get(sweepKey);
    if (!sweep) {
      sweep = autoResolveStaleFlareUps(user.id).then(() =>
        queryClient.invalidateQueries({ queryKey: ['flareUps', user.id] }),
      );
      sweeps.set(sweepKey, sweep);
    }
    let cancelled = false;
    void sweep.then(() => {
      if (!cancelled) setSweptKey(sweepKey);
    });
    return () => {
      cancelled = true;
    };
  }, [user, sweepKey, queryClient]);

  const isLoading = flareUpsLoading || (!!sweepKey && sweptKey !== sweepKey);
  const candidate = flareUps.find((flareUp) => flareUp.status === 'ongoing' || flareUp.status === 'unknown') ?? null;
  return { candidate: isLoading ? null : candidate, isLoading };
}

export function useCreateFlareUp() {
  const { user } = useSession();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      flareUp: Omit<FlareUpInsert, 'user_id'>,
    ): Promise<{ error: string | null }> => {
      if (!user) return { error: t('common.notSignedIn') };

      const { error } = await supabase
        .from('flare_ups')
        .insert({ ...flareUp, user_id: user.id, status_updated_at: new Date().toISOString() });

      return { error: error?.message ?? null };
    },
    onSuccess: (result) => {
      if (!result.error) {
        queryClient.invalidateQueries({ queryKey: ['flareUps', user?.id] });
      }
    },
  });
}
