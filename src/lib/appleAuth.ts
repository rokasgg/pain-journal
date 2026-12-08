import { Platform } from 'react-native';

import { buildAppleDisplayName, bytesToHex, isAppleCancelError } from '@/lib/authProviders';

// The only importer of expo-apple-authentication and expo-crypto (CLAUDE.md
// rule 4). Both are native modules, loaded with a guarded dynamic import() so
// an old build or Expo Go without them just hides the Apple button.
type AppleModule = typeof import('expo-apple-authentication');
type CryptoModule = typeof import('expo-crypto');

export interface AppleAuthLoaders {
  loadApple: () => Promise<AppleModule | null>;
  loadCrypto: () => Promise<CryptoModule | null>;
}

export type AppleSignInResult =
  | {
      status: 'ok';
      identityToken: string;
      // The original nonce. Apple got only its SHA-256 hash; Supabase checks
      // the raw value against the hash inside the token (replay protection).
      rawNonce: string;
      // Only on the user's very first sign-in with this app; null afterwards.
      fullName: string | null;
      // One-time code (valid ~5 minutes) that the apple-link function trades for
      // the refresh token needed to revoke this Apple login on account deletion.
      authorizationCode: string | null;
    }
  | { status: 'cancelled' }
  | { status: 'unavailable' };

// The loaders are a parameter so tests can pass fake modules (Jest can't run
// the dynamic import()). The app uses the default instance exported below.
export function createAppleAuth({ loadApple, loadCrypto }: AppleAuthLoaders) {
  // false = don't show the button (not iOS, module missing, or Apple sign-in
  // unavailable on this device).
  async function isAppleSignInAvailable(): Promise<boolean> {
    const apple = await loadApple();
    if (!apple) return false;
    try {
      return await apple.isAvailableAsync();
    } catch {
      return false;
    }
  }

  async function createNonce(): Promise<{ raw: string; hashed: string } | null> {
    const crypto = await loadCrypto();
    if (!crypto) return null;
    const raw = bytesToHex(crypto.getRandomBytes(32));
    const hashed = await crypto.digestStringAsync(crypto.CryptoDigestAlgorithm.SHA256, raw);
    return { raw, hashed };
  }

  // Opens Apple's native sheet. Never throws: cancel and failure are results.
  async function requestAppleSignIn(): Promise<AppleSignInResult> {
    const apple = await loadApple();
    if (!apple) return { status: 'unavailable' };
    try {
      const nonce = await createNonce();
      if (!nonce) return { status: 'unavailable' };
      const credential = await apple.signInAsync({
        requestedScopes: [apple.AppleAuthenticationScope.FULL_NAME, apple.AppleAuthenticationScope.EMAIL],
        nonce: nonce.hashed,
      });
      if (!credential.identityToken) return { status: 'unavailable' };
      return {
        status: 'ok',
        identityToken: credential.identityToken,
        rawNonce: nonce.raw,
        fullName: buildAppleDisplayName(credential.fullName),
        authorizationCode: credential.authorizationCode ?? null,
      };
    } catch (error) {
      return isAppleCancelError(error) ? { status: 'cancelled' } : { status: 'unavailable' };
    }
  }

  return { isAppleSignInAvailable, requestAppleSignIn };
}

async function loadAppleModule(): Promise<AppleModule | null> {
  if (Platform.OS !== 'ios') return null;
  try {
    return await import('expo-apple-authentication');
  } catch {
    return null;
  }
}

async function loadCryptoModule(): Promise<CryptoModule | null> {
  try {
    return await import('expo-crypto');
  } catch {
    return null;
  }
}

export const { isAppleSignInAvailable, requestAppleSignIn } = createAppleAuth({
  loadApple: loadAppleModule,
  loadCrypto: loadCryptoModule,
});
