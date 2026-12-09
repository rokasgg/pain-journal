jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

import { QueryClient } from '@tanstack/react-query';

import { clearUserData } from '@/store/clearUserData';
import { usePhysioNotesStore } from '@/store/usePhysioNotesStore';
import { useWrapStore } from '@/store/useWrapStore';

describe('clearUserData', () => {
  it('drops cached user data but keeps the auth listener entries', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['session'], { user: { id: 'a' } });
    queryClient.setQueryData(['passwordRecovery'], false);
    queryClient.setQueryData(['profile', 'a'], { id: 'a' });
    queryClient.setQueryData(['checkins', 'a'], [1, 2]);

    clearUserData(queryClient);

    expect(queryClient.getQueryData(['session'])).toEqual({ user: { id: 'a' } });
    expect(queryClient.getQueryData(['passwordRecovery'])).toBe(false);
    expect(queryClient.getQueryData(['profile', 'a'])).toBeUndefined();
    expect(queryClient.getQueryData(['checkins', 'a'])).toBeUndefined();
  });

  it('resets the persisted per-user stores', () => {
    usePhysioNotesStore.getState().addNote({ question: 'q', text: 'private answer', addedAt: '2026-01-01' });
    useWrapStore.getState().markSeen('2026-01');

    clearUserData(new QueryClient());

    expect(usePhysioNotesStore.getState().notes).toEqual([]);
    expect(useWrapStore.getState().seenMonths).toEqual([]);
    // Actions survive the reset.
    expect(typeof usePhysioNotesStore.getState().addNote).toBe('function');
  });
});
