import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO, subDays } from 'date-fns';

import { useSession } from '@/hooks/useSession';

import { t } from '@/lib/i18n/useTranslation';
import { supabase } from '@/lib/supabase';
import type { Checkin, CheckinInsert } from '@/types/database.types';
import { useToday } from '@/store/useTodayStore';

export function useTodayCheckins() {
  const { user } = useSession();
  const date = useToday();

  const { data: checkins, isLoading } = useQuery({
    queryKey: ['checkins', 'today', user?.id, date],
    queryFn: async (): Promise<Checkin[]> => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('checkins')
        .select('*')
        .eq('user_id', user.id)
        .eq('checkin_date', date);
      if (error) throw error;
      return (data ?? []) as Checkin[];
    },
    enabled: !!user,
  });

  return { checkins: checkins ?? [], isLoading };
}

export function useCheckinsForDate(date: string) {
  const { user } = useSession();

  const { data: checkins, isLoading } = useQuery({
    queryKey: ['checkins', 'date', user?.id, date],
    queryFn: async (): Promise<Checkin[]> => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('checkins')
        .select('*')
        .eq('user_id', user.id)
        .eq('checkin_date', date);
      if (error) throw error;
      return (data ?? []) as Checkin[];
    },
    enabled: !!user && !!date,
  });

  return { checkins: checkins ?? [], isLoading };
}

export function useCheckinHistory(days = 30) {
  const { user } = useSession();
  const today = useToday();
  const since = format(subDays(parseISO(today), days), 'yyyy-MM-dd');

  const { data: checkins, isLoading } = useQuery({
    queryKey: ['checkins', 'history', user?.id, days],
    queryFn: async (): Promise<Checkin[]> => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('checkins')
        .select('*')
        .eq('user_id', user.id)
        .gte('checkin_date', since)
        .order('checkin_date', { ascending: false });
      if (error) throw error;
      return (data ?? []) as Checkin[];
    },
    enabled: !!user,
    staleTime: 60_000,
  });

  return { checkins: checkins ?? [], isLoading };
}

// Just the (date, type) of each check-in. Counting logged days, the oak stage
// and the celebration snapshot only need these, so they share this small query
// instead of pulling every column (symptoms jsonb etc.) for a year of rows.
// The key sits under ['checkins','history',user] so saves still invalidate it.
export type CheckinDay = Pick<Checkin, 'checkin_date' | 'type'>;

export function useCheckinDays(days = 365) {
  const { user } = useSession();
  const today = useToday();
  const since = format(subDays(parseISO(today), days), 'yyyy-MM-dd');

  const { data, isLoading } = useQuery({
    queryKey: ['checkins', 'history', user?.id, 'days', days],
    queryFn: async (): Promise<CheckinDay[]> => {
      if (!user) return [];
      const { data: rows, error } = await supabase
        .from('checkins')
        .select('checkin_date, type')
        .eq('user_id', user.id)
        .gte('checkin_date', since);
      if (error) throw error;
      return (rows ?? []) as CheckinDay[];
    },
    enabled: !!user,
    staleTime: 60_000,
  });

  return { checkinDays: data ?? [], isLoading };
}

export function useUpsertCheckin() {
  const { user } = useSession();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      checkin: Omit<CheckinInsert, 'user_id'>,
    ): Promise<{ error: string | null }> => {
      if (!user) return { error: t('common.notSignedIn') };

      const { error } = await supabase
        .from('checkins')
        .upsert({ ...checkin, user_id: user.id }, { onConflict: 'user_id,checkin_date,type' });

      return { error: error?.message ?? null };
    },
    onSuccess: (result) => {
      if (!result.error) {
        queryClient.invalidateQueries({ queryKey: ['checkins', 'today', user?.id] });
        queryClient.invalidateQueries({ queryKey: ['checkins', 'history', user?.id] });
        queryClient.invalidateQueries({ queryKey: ['checkins', 'date', user?.id] });
      }
    },
  });
}

export function useDeleteCheckin() {
  const { user } = useSession();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<{ error: string | null }> => {
      if (!user) return { error: t('common.notSignedIn') };

      const { error } = await supabase.from('checkins').delete().eq('id', id).eq('user_id', user.id);

      return { error: error?.message ?? null };
    },
    onSuccess: (result) => {
      if (!result.error) {
        queryClient.invalidateQueries({ queryKey: ['checkins', 'today', user?.id] });
        queryClient.invalidateQueries({ queryKey: ['checkins', 'history', user?.id] });
        queryClient.invalidateQueries({ queryKey: ['checkins', 'date', user?.id] });
      }
    },
  });
}
