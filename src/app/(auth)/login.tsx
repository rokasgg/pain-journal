import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, ScrollView, Text, View } from 'react-native';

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
const LOGO_SIZE = 96;

export default function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const keepFocusedVisible = useKeepFocusedInputVisible();
  const signIn = useAuthStore((state) => state.signIn);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data: LoginFormData) => {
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
        contentContainerClassName="flex-grow justify-center gap-4 px-6 py-8"
        {...keepFocusedVisible}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        <View className="mb-2 items-center">
          <OakTree stage={5} variant="icon" size={LOGO_SIZE} />
        </View>
        <Text className="mb-1 text-center text-2xl font-bold text-primary dark:text-primaryDark">
          {t('auth.appTitle')}
        </Text>
        <Text className="mb-4 text-center text-sm text-gray-500 dark:text-gray">{t('auth.loginSubtitle')}</Text>

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label={t('auth.emailLabel')}
              placeholder={t('auth.emailPlaceholder')}
              textContentType="emailAddress"
              autoComplete="email"
              autoCapitalize="none"
              keyboardType="email-address"
              onChangeText={onChange}
              onBlur={onBlur}
              value={value}
              error={errors.email?.message && t(errors.email.message)}
            />
          )}
        />

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label={t('auth.passwordLabel')}
              placeholder={t('auth.passwordPlaceholder')}
              isPassword
              textContentType="password"
              autoComplete="current-password"
              onChangeText={onChange}
              onBlur={onBlur}
              value={value}
              error={errors.password?.message && t(errors.password.message)}
            />
          )}
        />

        <Button
          title={t('auth.logIn')}
          onPress={handleSubmit(onSubmit)}
          loading={isSubmitting}
          className="mt-2"
        />

        <AppleSignInButton />

        <AuthLegalLinks />

        <Link href="/(auth)/forgot-password" asChild>
          <Pressable className="items-center py-1">
            <Text className="text-sm text-black dark:text-white">{t('auth.forgotPassword')}</Text>
          </Pressable>
        </Link>

        <Link href="/(auth)/register" asChild>
          <Pressable className="items-center py-3">
            <Text className="text-black dark:text-white">{t('auth.noAccountRegister')}</Text>
          </Pressable>
        </Link>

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
