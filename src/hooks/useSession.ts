import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { supabase } from '@/lib/supabase';
import { clearUserData } from '@/store/clearUserData';

export const sessionQueryKey = ['session'] as const;
// true between "reset code verified" and "new password saved". Verifying a
// recovery code signs the user in, so this is what tells the root layout's
// guard to show "New password" instead of Home. Memory only (not persisted):
// if the app is killed in between, the user is simply signed in.
export const passwordRecoveryQueryKey = ['passwordRecovery'] as const;

async function fetchSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

// Ensures only one supabase.auth.onAuthStateChange subscription exists no
// matter how many components call useSession() at once — every caller pushes
// into the same query cache entry, so N listeners would just mean N redundant
// setQueryData calls per auth event.
let listenerRefCount = 0;
let unsubscribe: (() => void) | null = null;

function subscribeAuthListener(onChange: (event: AuthChangeEvent, session: Session | null) => void) {
  listenerRefCount += 1;

  if (!unsubscribe) {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      onChange(event, session);
    });
    unsubscribe = () => data.subscription.unsubscribe();
  }

  return () => {
    listenerRefCount -= 1;
    if (listenerRefCount === 0 && unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
  };
}

export function useSession() {
  const queryClient = useQueryClient();

  const { data: session, isLoading } = useQuery({
    queryKey: sessionQueryKey,
    queryFn: fetchSession,
    // The cache is only ever updated by the onAuthStateChange push below, so
    // it should never be considered stale/refetched in the background —
    // that would race the listener and could momentarily show a stale user.
    staleTime: Infinity,
  });

  const { data: passwordRecovery } = useQuery({
    queryKey: passwordRecoveryQueryKey,
    queryFn: () => false,
    initialData: false,
    // Written only by the auth listener below.
    staleTime: Infinity,
    gcTime: Infinity,
  });

  useEffect(() => {
    return subscribeAuthListener((event, newSession) => {
      // The flag goes first so both land in the same render.
      if (event === 'PASSWORD_RECOVERY') {
        queryClient.setQueryData(passwordRecoveryQueryKey, true);
      } else if (event === 'USER_UPDATED' || event === 'SIGNED_OUT') {
        // USER_UPDATED = the new password was saved (updateUser).
        queryClient.setQueryData(passwordRecoveryQueryKey, false);
      }
      queryClient.setQueryData(sessionQueryKey, newSession);
      // Signed out (or the account was deleted): nothing of this user may
      // stay on the phone for the next one.
      if (event === 'SIGNED_OUT') clearUserData(queryClient);
    });
  }, [queryClient]);

  return {
    session: session ?? null,
    user: session?.user ?? null,
    isLoading,
    passwordRecovery,
  };
}
