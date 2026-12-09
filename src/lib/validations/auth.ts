import { z } from 'zod';

// Messages are stable i18n keys, not literal English — Zod schemas are built
// at module load time, before any component (and thus useTranslation()) can
// run, so screens run `errors.field?.message` through `t(...)` when reading
// it (see login.tsx/register.tsx/forgot-password.tsx).

// Must match Supabase → Auth → Email → "Minimum password length".
export const PASSWORD_MIN_LENGTH = 8;

// Digits in the email code ({{ .Token }}). Must match Supabase's email OTP length.
export const OTP_LENGTH = 6;

// Autofill and paste can bring stray spaces; Supabase lowercases emails itself.
const emailField = z.string().trim().min(1, 'validation.emailRequired').email('validation.emailInvalid');

const newPasswordField = z
  .string()
  .min(1, 'validation.passwordRequired')
  .min(PASSWORD_MIN_LENGTH, 'validation.passwordMinLength');

// Login only checks the field is filled: accounts created before the 8-character
// rule may still have shorter passwords, and Supabase is the judge anyway.
export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'validation.passwordRequired'),
});

export type LoginFormData = z.infer<typeof loginSchema>;

// How many more characters a new password needs (0 once it is long enough).
export function passwordCharsLeft(password: string): number {
  return Math.max(0, PASSWORD_MIN_LENGTH - password.length);
}

// The name is optional (it only personalises greetings); a blank one is dropped.
export const registerSchema = z.object({
  name: z.string().trim(),
  email: emailField,
  password: newPasswordField,
});

export type RegisterFormData = z.infer<typeof registerSchema>;

export const newPasswordSchema = z
  .object({
    password: newPasswordField,
    confirmPassword: z.string().min(1, 'validation.confirmPasswordRequired'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'validation.passwordsDoNotMatch',
    path: ['confirmPassword'],
  });

export type NewPasswordFormData = z.infer<typeof newPasswordSchema>;

export const forgotPasswordSchema = z.object({
  email: emailField,
});

export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

export const otpCodeSchema = z.object({
  code: z
    .string()
    .min(1, 'validation.codeRequired')
    .regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), 'validation.codeInvalid'),
});

export type OtpCodeFormData = z.infer<typeof otpCodeSchema>;
