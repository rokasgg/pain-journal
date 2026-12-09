import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Controller, useForm, useWatch, type Control } from 'react-hook-form';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppleSignInButton } from '@/components/auth/AppleSignInButton';
import { AuthBackButton } from '@/components/auth/AuthBackButton';
import { AuthLegalLinks } from '@/components/auth/AuthLegalLinks';
import { OakTree } from '@/components/OakTree';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useKeepFocusedInputVisible } from '@/hooks/useKeepFocusedInputVisible';
import { useTranslation } from '@/lib/i18n/useTranslation';
import {
  PASSWORD_MIN_LENGTH,
  passwordCharsLeft,
  registerSchema,
  type RegisterFormData,
} from '@/lib/validations/auth';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/utils/toast';

// Placeholder logo until there's a real one (login shows stage 5).
const LOGO_SIZE = 96;

// Live hint under the password: counts down, then turns into a green tick.
// It watches the field itself so typing re-renders only this line.
function PasswordHint({ control }: { control: Control<RegisterFormData> }) {
  const { t } = useTranslation();
  const password = useWatch({ control, name: 'password' });
  const left = passwordCharsLeft(password);
  return left === 0 ? (
    <Text className="text-[13px] font-semibold text-primary dark:text-primaryDark">{t('auth.passwordHintValid')}</Text>
  ) : (
    <Text className="text-[13px] text-inkSecondary dark:text-gray">
      {t('auth.passwordHintRemaining', { min: PASSWORD_MIN_LENGTH, count: left })}
    </Text>
  );
}

export default function RegisterScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keepFocusedVisible = useKeepFocusedInputVisible();
  const signUp = useAuthStore((state) => state.signUp);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const {
    control,
    handleSubmit,
    trigger,
    clearErrors,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
    // Same rules as login: validate on submit and on blur only, and clear a
    // field's error as soon as it is edited.
    mode: 'onSubmit',
    reValidateMode: 'onBlur',
  });

  const onSubmit = async (data: RegisterFormData) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    const { error } = await signUp(data.email, data.password, data.name);
    setIsSubmitting(false);

    if (error) {
      toast.error(error);
      return;
    }

    // Always go to the code screen, even when the email already has an
    // account (Supabase then sends nothing): the app never reveals which
    // emails are registered. The code screen points to "Log in" as well.
    router.push({ pathname: '/(auth)/verify-code', params: { email: data.email, purpose: 'signup' } } as unknown as Href);
  };

  return (
    <View className="flex-1 bg-background dark:bg-backgroundDark">
      <ScrollView
        className="flex-1 bg-background dark:bg-backgroundDark"
        contentContainerClassName="flex-grow justify-center gap-4 px-5 pb-8"
        // Clear of the pinned back chevron and language toggle.
        contentContainerStyle={{ paddingTop: insets.top + 56 }}
        {...keepFocusedVisible}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        <View className="items-center">
          <OakTree stage={4} variant="icon" size={LOGO_SIZE} />
        </View>
        <View className="items-center gap-1">
          <Text className="text-center text-[26px] font-bold text-primary dark:text-primaryDark">
            {t('auth.registerTitle')}
          </Text>
          <Text className="text-center text-[15px] text-inkSecondary dark:text-gray">{t('auth.registerSubtitle')}</Text>
        </View>

        <AppleSignInButton prominent />

        <View className="flex-row items-center gap-3">
          <View className="h-px flex-1 bg-borderLight dark:bg-borderDark" />
          <Text className="text-[13px] text-inkSecondary dark:text-gray">{t('auth.orWithEmail')}</Text>
          <View className="h-px flex-1 bg-borderLight dark:bg-borderDark" />
        </View>

        <Controller
          control={control}
          name="name"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              variant="auth"
              label={t('auth.nameOptionalLabel')}
              placeholder={t('auth.nameOptionalPlaceholder')}
              textContentType="givenName"
              autoComplete="given-name"
              autoCapitalize="words"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => emailRef.current?.focus()}
              onChangeText={onChange}
              onBlur={onBlur}
              value={value}
            />
          )}
        />

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              ref={emailRef}
              variant="auth"
              label={t('auth.emailLabel')}
              placeholder={t('auth.emailPlaceholder')}
              textContentType="emailAddress"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passwordRef.current?.focus()}
              onChangeText={(text) => {
                if (errors.email) clearErrors('email');
                onChange(text);
              }}
              onBlur={() => {
                onBlur();
                void trigger('email');
              }}
              value={value}
              error={errors.email?.message && t(errors.email.message)}
            />
          )}
        />

        <View className="gap-1.5">
          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                ref={passwordRef}
                variant="auth"
                label={t('auth.passwordLabel')}
                placeholder={t('auth.passwordPlaceholder')}
                isPassword
                // A *new* password: lets iOS offer its strong-password suggestion.
                textContentType="newPassword"
                autoComplete="new-password"
                returnKeyType="go"
                onSubmitEditing={handleSubmit(onSubmit)}
                onChangeText={(text) => {
                  if (errors.password) clearErrors('password');
                  onChange(text);
                }}
                onBlur={() => {
                  onBlur();
                  void trigger('password');
                }}
                value={value}
                error={errors.password?.message && t(errors.password.message)}
              />
            )}
          />
          {/* The error line already says it when the password is too short. */}
          {!errors.password && <PasswordHint control={control} />}
        </View>

        <Button title={t('auth.createAccount')} size="large" onPress={handleSubmit(onSubmit)} loading={isSubmitting} />

        <View className="flex-row flex-wrap items-center justify-center">
          <Text className="text-[15px] text-inkSecondary dark:text-gray">{t('auth.haveAccountQuestion')} </Text>
          <Link href="/(auth)/login" asChild>
            <Pressable accessibilityRole="link" hitSlop={12}>
              <Text className="text-[15px] font-semibold text-primary dark:text-primaryDark">{t('auth.logInAction')}</Text>
            </Pressable>
          </Link>
        </View>

        <AuthLegalLinks />
      </ScrollView>
      <AuthBackButton />
      <LanguageToggle />
    </View>
  );
}
