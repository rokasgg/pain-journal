export interface AuthRedirectInput {
  isAuthenticated: boolean;
  // useSegments() of the current route, e.g. ['(auth)', 'login'].
  segments: readonly string[];
  // Signed in but the profile isn't onboarded yet.
  needsOnboarding: boolean;
  // A reset code was just verified and the new password isn't saved yet.
  passwordRecovery: boolean;
}

export const LOGIN_ROUTE = '/(auth)/login';
export const NEW_PASSWORD_ROUTE = '/(auth)/new-password';
const ONBOARDING_ROUTE = '/onboarding';
const HOME_ROUTE = '/(tabs)';

// Where the root layout's guard must send the user, or null to stay put. The
// only place that decides auth/onboarding redirects (screens never redirect).
//
// Verifying a reset code signs the user in. Without the recovery rule the
// guard would see "signed in inside (auth)" and jump to Home, skipping the
// "New password" screen.
export function resolveAuthRedirect({
  isAuthenticated,
  segments,
  needsOnboarding,
  passwordRecovery,
}: AuthRedirectInput): string | null {
  const inAuthGroup = segments[0] === '(auth)';
  const inOnboarding = segments[0] === 'onboarding';

  if (!isAuthenticated && !inAuthGroup) return LOGIN_ROUTE;

  if (isAuthenticated && inAuthGroup) {
    if (passwordRecovery) return segments[1] === 'new-password' ? null : NEW_PASSWORD_ROUTE;
    return needsOnboarding ? ONBOARDING_ROUTE : HOME_ROUTE;
  }

  if (needsOnboarding && !inOnboarding) return ONBOARDING_ROUTE;
  if (!needsOnboarding && inOnboarding) return HOME_ROUTE;
  return null;
}
