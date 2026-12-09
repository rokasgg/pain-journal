import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { AppleSignInButton } from '@/components/auth/AppleSignInButton';
import { AuthLegalLinks } from '@/components/auth/AuthLegalLinks';
import { OakTree } from '@/components/OakTree';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useKeepFocusedInputVisible } from '@/hooks/useKeepFocusedInputVisible';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { loginSchema, type LoginFormData } from '@/lib/validations/auth';
import { useAuthStore } from '@/store/useAuthStore';
import { skipAuthForDev } from '@/utils/devAuth';
import { toast } from '@/utils/toast';

// Placeholder logo until there's a real one: the mighty oak, as on the splash.
const LOGO_SIZE = 120;

export default function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const keepFocusedVisible = useKeepFocusedInputVisible();
  const signIn = useAuthStore((state) => state.signIn);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const passwordRef = useRef<TextInput>(null);

  const {
    control,
    handleSubmit,
    trigger,
    clearErrors,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
    // Validate on submit and on blur only (never on mount or while typing). A
    // field's error is cleared by hand as soon as it is edited.
    mode: 'onSubmit',
    reValidateMode: 'onBlur',
  });

  const onSubmit = async (data: LoginFormData) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    const { error, needsConfirmation } = await signIn(data.email, data.password);
    setIsSubmitting(false);

    if (error) {
      toast.error(error);
      return;
    }

    // Email not confirmed yet: a fresh code was sent, so finish sign-up
    // instead of hitting a dead end.
    if (needsConfirmation) {
      router.push({ pathname: '/(auth)/verify-code', params: { email: data.email, purpose: 'signup' } } as unknown as Href);
      return;
    }

    // No success toast here — the root layout's splash screen already
    // covers the transition into the app, so a tap-to-dismiss "Welcome
    // back!" dialog on top of it was just an extra step to clear.
  };

  return (
    <View className="flex-1 bg-background dark:bg-backgroundDark">
      <ScrollView
        className="flex-1 bg-background dark:bg-backgroundDark"
        contentContainerClassName="flex-grow justify-center gap-4 px-5 py-8"
        {...keepFocusedVisible}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        <View className="items-center">
          <OakTree stage={5} variant="icon" size={LOGO_SIZE} />
        </View>
        <View className="items-center gap-1">
          <Text className="text-center text-[28px] font-bold text-primary dark:text-primaryDark">
            {t('auth.appTitle')}
          </Text>
          <Text className="text-center text-body text-inkSecondary dark:text-gray">{t('auth.loginSubtitle')}</Text>
        </View>

        <AppleSignInButton prominent />

        <View className="flex-row items-center gap-3">
          <View className="h-px flex-1 bg-borderLight dark:bg-borderDark" />
          <Text className="text-[13px] text-inkSecondary dark:text-gray">{t('auth.orWithEmail')}</Text>
          <View className="h-px flex-1 bg-borderLight dark:bg-borderDark" />
        </View>

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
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

        <View>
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
                textContentType="password"
                autoComplete="current-password"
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
          <Link href="/(auth)/forgot-password" asChild>
            <Pressable accessibilityRole="link" className="min-h-11 items-end justify-center self-end">
              <Text className="text-label font-semibold text-primary dark:text-primaryDark">{t('auth.forgotPassword')}</Text>
            </Pressable>
          </Link>
        </View>

        <Button title={t('auth.logIn')} size="large" onPress={handleSubmit(onSubmit)} loading={isSubmitting} />

        <View className="flex-row flex-wrap items-center justify-center">
          <Text className="text-[15px] text-inkSecondary dark:text-gray">{t('auth.noAccountQuestion')} </Text>
          <Link href="/(auth)/register" asChild>
            <Pressable accessibilityRole="link" hitSlop={12}>
              <Text className="text-[15px] font-semibold text-primary dark:text-primaryDark">{t('auth.signUp')}</Text>
            </Pressable>
          </Link>
        </View>

        <AuthLegalLinks />

        {__DEV__ && (
          <Pressable onPress={skipAuthForDev} className="items-center py-1">
            <Text className="text-xs text-gray dark:text-gray-600">{t('auth.skipLoginDev')}</Text>
          </Pressable>
        )}
      </ScrollView>
      <LanguageToggle />
    </View>
  );
}
