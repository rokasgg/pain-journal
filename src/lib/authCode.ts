import { OTP_LENGTH } from '@/lib/validations/auth';

// Supabase allows one email per address every 60 s by default, so the
// "Resend code" button waits the same time.
export const RESEND_COOLDOWN_SECONDS = 60;

export type OtpPurpose = 'signup' | 'recovery';

export function isOtpPurpose(value: unknown): value is OtpPurpose {
  return value === 'signup' || value === 'recovery';
}

// iOS autofill, paste from Mail ("123 456") or a stray letter: keep digits only,
// at most OTP_LENGTH of them.
export function sanitizeCode(text: string): string {
  return text.replace(/\D/g, '').slice(0, OTP_LENGTH);
}

// Whole seconds until another code may be sent (0 = allowed now).
export function cooldownRemaining(
  sentAtMs: number | null,
  nowMs: number,
  cooldownSeconds = RESEND_COOLDOWN_SECONDS,
): number {
  if (sentAtMs === null) return 0;
  const left = cooldownSeconds - Math.floor((nowMs - sentAtMs) / 1000);
  return Math.max(0, Math.min(cooldownSeconds, left));
}
