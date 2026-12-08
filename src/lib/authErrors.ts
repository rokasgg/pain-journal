import { t } from '@/lib/i18n/useTranslation';

// Supabase Auth error codes (https://supabase.com/docs/guides/auth/debugging/error-codes)
// mapped to our own copy. Codes not listed fall back to Supabase's own message.
const CODE_TO_KEY: Record<string, string> = {
  invalid_credentials: 'auth.errors.invalidCredentials',
  // Supabase answers a wrong code and an expired code the same way.
  otp_expired: 'auth.errors.codeInvalid',
  over_email_send_rate_limit: 'auth.errors.tooManyEmails',
  over_request_rate_limit: 'auth.errors.tooManyRequests',
  weak_password: 'auth.errors.weakPassword',
  same_password: 'auth.errors.samePassword',
  email_address_invalid: 'validation.emailInvalid',
  signup_disabled: 'auth.errors.signupDisabled',
};

export interface AuthErrorLike {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
}

export function authErrorKey(error: AuthErrorLike): string | null {
  if (error.code && CODE_TO_KEY[error.code]) return CODE_TO_KEY[error.code];
  // supabase-js reports a failed fetch (offline) as AuthRetryableFetchError.
  if (error.name === 'AuthRetryableFetchError') return 'auth.errors.network';
  return null;
}

export function authErrorMessage(error: AuthErrorLike): string {
  const key = authErrorKey(error);
  if (key) return t(key);
  return error.message || t('auth.errors.generic');
}
