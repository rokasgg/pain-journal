import { create } from 'zustand';

import type { OtpPurpose } from '@/lib/authCode';
import { authErrorMessage, type AuthErrorLike } from '@/lib/authErrors';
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
  verifyCode: (email: string, code: string, purpose: OtpPurpose) => Promise<{ error: string | null }>;
  resendCode: (email: string, purpose: OtpPurpose) => Promise<{ error: string | null }>;
  signOut: () => Promise<{ error: string | null }>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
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
        options: { data: { name, locale: useLocaleStore.getState().locale } },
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
  deleteAccount: async () => {
    const { error } = await supabase.functions.invoke('delete-account');
    if (error) {
      return { error: await extractFunctionErrorMessage(error, error.message) };
    }
    await supabase.auth.signOut({ scope: 'local' });
    return { error: null };
  },

  resetPassword: async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    return { error: error?.message ?? null };
  },

  updateProfile: async ({ name }) => {
    const data: Record<string, string> = {};
    if (name !== undefined) data.name = name;

    const { error } = await supabase.auth.updateUser({ data });
    return { error: error?.message ?? null };
  },
}));
