import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, Text, View, type TextInput } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { cooldownRemaining, sanitizeCode, type OtpPurpose } from '@/lib/authCode';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { OTP_LENGTH, otpCodeSchema, type OtpCodeFormData } from '@/lib/validations/auth';
import { useAuthStore } from '@/store/useAuthStore';
import { haptics } from '@/utils/haptics';
import { toast } from '@/utils/toast';

interface CodeEntryFormProps {
  email: string;
  purpose: OtpPurpose;
  // Omit when the email can't be changed (Settings → Change password).
  onChangeEmail?: () => void;
  // The email is the signed-in user's own, so there's no account to hide:
  // use the plain "we sent a code" wording for a reset code.
  ownEmail?: boolean;
  // Sign-up only: the email may already have an account (Supabase then sends
  // no code and the app doesn't say so), so offer the way to log in.
  onLogin?: () => void;
  // Called after a successful verify. Usually nothing is needed: the new
  // session reaches useSession() and the root layout's guard moves on.
  onVerified?: () => void;
}

// One 6-digit field for the code Supabase emails ({{ .Token }}). Submits on its
// own once all digits are in (typed, pasted or autofilled by iOS from Mail).
// A wrong/expired code shows under the field rather than in a toast: toasts are
// tap-to-dismiss dialogs and would get in the way of retyping.
export function CodeEntryForm({ email, purpose, onChangeEmail, ownEmail, onLogin, onVerified }: CodeEntryFormProps) {
  const { t } = useTranslation();
  const verifyCode = useAuthStore((state) => state.verifyCode);
  const resendCode = useAuthStore((state) => state.resendCode);

  const inputRef = useRef<TextInput>(null);
  const submittingRef = useRef(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [resentNotice, setResentNotice] = useState(false);
  // The screen opens right after a code was sent, so the cooldown starts now.
  const [sentAt, setSentAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  const secondsLeft = cooldownRemaining(sentAt, now);

  useEffect(() => {
    if (secondsLeft === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<OtpCodeFormData>({
    resolver: zodResolver(otpCodeSchema),
    defaultValues: { code: '' },
  });

  const submit = async ({ code }: OtpCodeFormData) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsVerifying(true);
    setVerifyError(null);
    const { error } = await verifyCode(email, code, purpose);
    submittingRef.current = false;
    setIsVerifying(false);

    if (error) {
      haptics.error();
      setVerifyError(error);
      // Clear so the next code (typed or autofilled) starts fresh.
      setValue('code', '');
      inputRef.current?.focus();
      return;
    }
    haptics.success();
    onVerified?.();
  };

  const onResend = async () => {
    if (secondsLeft > 0 || isResending) return;
    setIsResending(true);
    const { error } = await resendCode(email, purpose);
    setIsResending(false);
    if (error) {
      toast.error(error);
      return;
    }
    const sent = Date.now();
    setSentAt(sent);
    setNow(sent);
    setVerifyError(null);
    setResentNotice(true);
  };

  const fieldError = errors.code?.message ? t(errors.code.message) : undefined;
  // Reset: never confirm that an account exists for this email.
  const subtitle = t(purpose === 'recovery' && !ownEmail ? 'auth.verifySubtitleRecovery' : 'auth.verifySubtitle', {
    email,
  });

  return (
    <View className="gap-4">
      <Text className="text-center text-title text-primary dark:text-primaryDark">{t('auth.verifyTitle')}</Text>
      <Text className="text-center text-body text-strongGray dark:text-gray">{subtitle}</Text>

      <Controller
        control={control}
        name="code"
        render={({ field: { onChange, onBlur, value } }) => (
          <Input
            ref={inputRef}
            label={t('auth.codeLabel')}
            placeholder={'0'.repeat(OTP_LENGTH)}
            value={value}
            onBlur={onBlur}
            onChangeText={(text) => {
              const clean = sanitizeCode(text);
              onChange(clean);
              if (verifyError) setVerifyError(null);
              if (clean.length === OTP_LENGTH) submit({ code: clean });
            }}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            autoFocus
            editable={!isVerifying}
            accessibilityHint={subtitle}
            inputClassName="text-center text-title tracking-widest"
            error={verifyError ?? fieldError}
          />
        )}
      />

      <Button title={t('auth.verify')} onPress={() => handleSubmit(submit)()} loading={isVerifying} />

      {resentNotice && (
        <Text className="text-center text-label text-strongGray dark:text-gray">{t('auth.codeResent')}</Text>
      )}

      <Pressable
        onPress={onResend}
        disabled={secondsLeft > 0 || isResending}
        accessibilityRole="button"
        accessibilityState={{ disabled: secondsLeft > 0 || isResending }}
        className="items-center py-2"
      >
        <Text
          // Dimmed via style while counting down (no className swap).
          style={{ opacity: secondsLeft > 0 || isResending ? 0.5 : 1 }}
          className="text-body font-semibold text-primary dark:text-primaryDark"
        >
          {secondsLeft > 0 ? t('auth.resendIn', { seconds: secondsLeft }) : t('auth.resendCode')}
        </Text>
      </Pressable>

      {onChangeEmail && (
        <Pressable onPress={onChangeEmail} accessibilityRole="button" className="items-center py-2">
          <Text className="text-body text-black dark:text-white">{t('auth.changeEmail')}</Text>
        </Pressable>
      )}

      {onLogin && (
        // Sign-up only. If the email already has an account, no code is sent
        // (and the app must not say so), so point at logging in without
        // confirming anything about this email.
        <View className="gap-1 rounded-2xl bg-surface px-4 py-3 dark:bg-surfaceDark">
          <Text className="text-center text-label text-inkSecondary dark:text-gray">{t('auth.noCodeHint')}</Text>
          <Pressable onPress={onLogin} accessibilityRole="button" className="items-center py-1">
            <Text className="text-body font-semibold text-primary dark:text-primaryDark">{t('auth.haveAccountLogin')}</Text>
          </Pressable>
        </View>
      )}

      <Text className="text-center text-caption text-strongGray dark:text-gray">{t('auth.verifyHint')}</Text>
    </View>
  );
}
