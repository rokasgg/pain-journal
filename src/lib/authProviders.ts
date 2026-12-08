import type { User } from '@supabase/supabase-js';

type ProviderUser = Pick<User, 'app_metadata' | 'identities'> | null | undefined;

// Every way this account can sign in, e.g. ['email'], ['apple'] or ['email', 'apple']
// (Supabase links identities that share a verified email into one user).
export function getAuthProviders(user: ProviderUser): string[] {
  if (!user) return [];
  const fromMetadata = Array.isArray(user.app_metadata?.providers) ? (user.app_metadata.providers as string[]) : [];
  const fromIdentities = (user.identities ?? []).map((identity) => identity.provider);
  return Array.from(new Set([...fromMetadata, ...fromIdentities]));
}

export function hasAppleLogin(user: ProviderUser): boolean {
  return getAuthProviders(user).includes('apple');
}

// An Apple-only account has no password, so "Change password" doesn't apply.
// No provider info at all (the dev "skip login" user) counts as a password account.
export function hasPasswordLogin(user: ProviderUser): boolean {
  const providers = getAuthProviders(user);
  return providers.length === 0 || providers.includes('email');
}

// "Hide my email": Apple gives the app a forwarding address instead of the real one.
export function isPrivateRelayEmail(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith('@privaterelay.appleid.com');
}

interface AppleFullName {
  givenName?: string | null;
  familyName?: string | null;
}

// Apple sends the name only on the very first sign-in. Either part may be missing.
export function buildAppleDisplayName(fullName: AppleFullName | null | undefined): string | null {
  const name = [fullName?.givenName, fullName?.familyName]
    .map((part) => part?.trim())
    .filter((part): part is string => !!part)
    .join(' ');
  return name || null;
}

// expo-apple-authentication rejects with this code when the user closes Apple's sheet.
export function isAppleCancelError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'ERR_REQUEST_CANCELED';
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
