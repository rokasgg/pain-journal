import type { QueryClient } from '@tanstack/react-query';

import { useHealthStore } from '@/store/useHealthStore';
import { usePhysioNotesStore } from '@/store/usePhysioNotesStore';
import { useTrainingStore } from '@/store/useTrainingStore';
import { useWrapStore } from '@/store/useWrapStore';

// Query keys that belong to the auth listener itself, not to the user's data.
const KEPT_QUERY_KEYS = ['session', 'passwordRecovery'];

// On sign-out (and after account deletion) nothing of the previous user may
// stay on the phone for the next one: cached query results (check-ins,
// profile, AI answers) and the persisted per-user stores (physio notes feed
// the next visit PDF). Device preferences (theme, language, haptics, sounds)
// and the journey store (already keyed per user id) are kept on purpose.
export function clearUserData(queryClient: QueryClient): void {
  queryClient.removeQueries({
    predicate: (query) => !KEPT_QUERY_KEYS.includes(String(query.queryKey[0])),
  });
  useWrapStore.setState(useWrapStore.getInitialState(), true);
  useHealthStore.setState(useHealthStore.getInitialState(), true);
  useTrainingStore.setState(useTrainingStore.getInitialState(), true);
  usePhysioNotesStore.setState(usePhysioNotesStore.getInitialState(), true);
}
