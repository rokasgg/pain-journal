import { create } from 'zustand';

import type { OtpPurpose } from '@/lib/authCode';
import { authErrorMessage, type AuthErrorLike } from '@/lib/authErrors';
import { requestAppleSignIn } from '@/lib/appleAuth';
import { extractFunctionErrorMessage } from '@/lib/functionsError';
import { t } from '@/lib/i18n/useTranslation';
import { supabase } from '@/lib/supabase';
import { useLocaleStore } from '@/store/useLocaleStore';

type AuthResult = { error: string | null };

function toResult(error: AuthErrorLike | null | undefined): AuthResult {
  return { error: error ? authErrorMessage(error) : null };
}

// supabase-js reports API errors in its return value, but a broken network
// stack can still throw. Actions here must never throw (CLAUDE.md).
async function safely<T extends AuthResult>(run: () => Promise<T>): Promise<T | AuthResult> {
  try {
    return await run();
  } catch {
    return { error: t('auth.errors.network') };
  }
}

// session/user live in the React Query cache via useSession() — this store
// only wraps the write-side Supabase auth calls. It currently holds no state
// of its own; the auth results flow back through onAuthStateChange into the
// query cache rather than through a `set()` call here (see useSession.ts).
interface AuthActions {
  signUp: (email: string, password: string, name: string) => Promise<{ error: string | null }>;
  // `needsConfirmation`: the email isn't confirmed yet. A fresh code has been
  // requested and the caller should open the code screen.
  signIn: (email: string, password: string) => Promise<{ error: string | null; needsConfirmation?: boolean }>;
  // Native Sign in with Apple. `cancelled`: the user closed Apple's sheet, which
  // is not an error and shows nothing.
  signInWithApple: () => Promise<{ error: string | null; cancelled?: boolean }>;
  verifyCode: (email: string, code: string, purpose: OtpPurpose) => Promise<{ error: string | null }>;
  resendCode: (email: string, purpose: OtpPurpose) => Promise<{ error: string | null }>;
  signOut: () => Promise<{ error: string | null }>;
  // Emails a 6-digit reset code. Supabase answers the same whether or not the
  // email has an account, so callers must show the same message either way.
  requestPasswordReset: (email: string) => Promise<{ error: string | null }>;
  // Needs a session: the one a verified recovery code just created.
  setNewPassword: (password: string) => Promise<{ error: string | null }>;
  updateProfile: (updates: { name?: string }) => Promise<{ error: string | null }>;
  deleteAccount: () => Promise<{ error: string | null }>;
}

export const useAuthStore = create<AuthActions>(() => ({
  // With "Confirm email" on, this emails a code and returns no session. If the
  // email already has a confirmed account, Supabase returns a fake success and
  // sends nothing, so the caller can't (and mustn't) tell the cases apart.
  // `locale` lets the email templates pick EN or LT ({{ .Data.locale }}).
  signUp: (email: string, password: string, name: string) =>
    safely(async () => {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { ...(name.trim() ? { name: name.trim() } : {}), locale: useLocaleStore.getState().locale } },
      });
      return toResult(error);
    }),

  signIn: (email: string, password: string) =>
    safely(async () => {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error?.code === 'email_not_confirmed') {
        // Send a fresh code. If that's rate-limited, the last code may still
        // be valid, and the code screen has its own Resend button.
        await supabase.auth.resend({ type: 'signup', email });
        return { error: null, needsConfirmation: true };
      }
      return toResult(error);
    }),

  // A successful verify signs the user in (onAuthStateChange → useSession):
  // 'signup' emits SIGNED_IN, 'recovery' emits PASSWORD_RECOVERY.
  verifyCode: (email: string, code: string, purpose: OtpPurpose) =>
    safely(async () => {
      const { error } = await supabase.auth.verifyOtp({ email, token: code, type: purpose });
      return toResult(error);
    }),

  // `resend` only covers sign-up (and email change); a recovery code is
  // re-sent by asking for a reset again.
  resendCode: (email: string, purpose: OtpPurpose) =>
    safely(async () => {
      const { error } =
        purpose === 'signup'
          ? await supabase.auth.resend({ type: 'signup', email })
          : await supabase.auth.resetPasswordForEmail(email);
      return toResult(error);
    }),

  signOut: async () => {
    const { error } = await supabase.auth.signOut();
    return { error: error?.message ?? null };
  },

  // Permanent: the delete-account edge function removes all of the user's
  // rows and the auth user itself (service role, server-side).
  // Then the now-invalid local session is cleared — `scope: 'local'` because
  // the user no longer exists server-side, so a global sign-out would fail.
  // The SIGNED_OUT event reaches useSession() and the root layout redirects
  // to login.
  //
  // For a Sign in with Apple account the function also revokes Apple's tokens
  // first (App Store requirement). It uses the refresh token that apple-link
  // stored at sign-in, so the app never asks Apple a second time (iOS cancelled
  // that second sheet). If none was stored it answers apple_token_missing.
  deleteAccount: () =>
    safely(async () => {
      const { error } = await supabase.functions.invoke('delete-account');
      if (error) {
        return { error: await extractFunctionErrorMessage(error, error.message) };
      }
      await supabase.auth.signOut({ scope: 'local' });
      return { error: null };
    }),

  signInWithApple: () =>
    safely(async () => {
      const apple = await requestAppleSignIn();
      if (apple.status === 'cancelled') return { error: null, cancelled: true };
      if (apple.status !== 'ok') return { error: t('auth.errors.appleUnavailable') };

      // Apple signs the hash of the nonce into the token; Supabase hashes this
      // raw value and compares, so a stolen token can't be replayed.
      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: apple.identityToken,
        nonce: apple.rawNonce,
      });
      if (error) return toResult(error);

      // Hand Apple's one-time code to the server now (it expires in ~5 minutes)
      // so account deletion can later revoke the Apple login. Best effort: the
      // sign-in itself succeeded, and a missing token is reported at deletion.
      if (apple.authorizationCode) {
        // invoke() reports a failed call as { error } instead of throwing, so
        // check it and try once more (a flaky network shouldn't leave the
        // account undeletable). The code is single use, so only retry when
        // the call itself failed.
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            const { error: linkError } = await supabase.functions.invoke('apple-link', {
              body: { authorizationCode: apple.authorizationCode },
            });
            if (!linkError) break;
          } catch {
            // try again, then give up
          }
        }
      }

      // Apple sends the name only the first time, so save it right now. Never
      // overwrite a name that already exists (e.g. an email account that this
      // Apple sign-in was linked to). A failure here must not fail the sign-in.
      const existingName = data.user?.user_metadata?.name;
      if (apple.fullName && !existingName) {
        await supabase.auth.updateUser({ data: { name: apple.fullName } });
      }
      return { error: null };
    }),

  requestPasswordReset: (email: string) =>
    safely(async () => {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      return toResult(error);
    }),

  // The USER_UPDATED event that follows clears the recovery flag in
  // useSession(), which lets the root guard move the user on.
  setNewPassword: (password: string) =>
    safely(async () => {
      const { error } = await supabase.auth.updateUser({ password });
      return toResult(error);
    }),

  updateProfile: async ({ name }) => {
    const data: Record<string, string> = {};
    if (name !== undefined) data.name = name;

    const { error } = await supabase.auth.updateUser({ data });
    return { error: error?.message ?? null };
  },
}));
