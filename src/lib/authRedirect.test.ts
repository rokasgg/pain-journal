import { resolveAuthRedirect } from './authRedirect';

const base = { isAuthenticated: true, segments: ['(tabs)'], needsOnboarding: false, passwordRecovery: false };

describe('resolveAuthRedirect', () => {
  it('sends a signed-out user outside (auth) to login', () => {
    expect(resolveAuthRedirect({ ...base, isAuthenticated: false })).toBe('/(auth)/login');
  });

  it('leaves a signed-out user inside (auth) alone, including the code screen', () => {
    expect(resolveAuthRedirect({ ...base, isAuthenticated: false, segments: ['(auth)', 'verify-code'] })).toBeNull();
  });

  it('sends a signed-in user in (auth) to Home, or to onboarding when not onboarded', () => {
    expect(resolveAuthRedirect({ ...base, segments: ['(auth)', 'login'] })).toBe('/(tabs)');
    expect(resolveAuthRedirect({ ...base, segments: ['(auth)', 'verify-code'], needsOnboarding: true })).toBe(
      '/onboarding',
    );
  });

  it('keeps onboarding and Home consistent with the profile', () => {
    expect(resolveAuthRedirect({ ...base, needsOnboarding: true })).toBe('/onboarding');
    expect(resolveAuthRedirect({ ...base, needsOnboarding: true, segments: ['onboarding'] })).toBeNull();
    expect(resolveAuthRedirect({ ...base, segments: ['onboarding'] })).toBe('/(tabs)');
    expect(resolveAuthRedirect(base)).toBeNull();
  });

  describe('password recovery', () => {
    const recovering = { ...base, passwordRecovery: true };

    it('moves a user who just verified the code from the code screen to "New password"', () => {
      expect(resolveAuthRedirect({ ...recovering, segments: ['(auth)', 'verify-code'] })).toBe('/(auth)/new-password');
    });

    it('does not bounce the "New password" screen to Home while the password is unsaved', () => {
      expect(resolveAuthRedirect({ ...recovering, segments: ['(auth)', 'new-password'] })).toBeNull();
    });

    it('lets the user continue to Home once the password is saved (flag cleared)', () => {
      expect(resolveAuthRedirect({ ...base, segments: ['(auth)', 'new-password'] })).toBe('/(tabs)');
      expect(resolveAuthRedirect({ ...base, segments: ['(auth)', 'new-password'], needsOnboarding: true })).toBe(
        '/onboarding',
      );
    });

    it('does not interfere with a signed-in user changing their password from Settings', () => {
      expect(resolveAuthRedirect({ ...recovering, segments: ['settings', 'change-password'] })).toBeNull();
    });
  });
});
