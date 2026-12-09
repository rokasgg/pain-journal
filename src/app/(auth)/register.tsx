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
import { registerSchema, type RegisterFormData } from '@/lib/validations/auth';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/utils/toast';

// Placeholder logo until there's a real one (login shows stage 5).
const LOGO_SIZE = 96;

export default function RegisterScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const keepFocusedVisible = useKeepFocusedInputVisible();
  const signUp = useAuthStore((state) => state.signUp);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async (data: RegisterFormData) => {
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
        contentContainerClassName="flex-grow justify-center gap-4 px-6 py-8"
        {...keepFocusedVisible}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        <View className="mb-2 items-center">
          <OakTree stage={4} variant="icon" size={LOGO_SIZE} />
        </View>
        <Text className="mb-4 text-center text-2xl font-bold text-primary dark:text-primaryDark">
          {t('auth.registerTitle')}
        </Text>

        <Controller
          control={control}
          name="name"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label={t('auth.nameLabel')}
              placeholder={t('auth.namePlaceholder')}
              textContentType="name"
              autoComplete="name"
              onChangeText={onChange}
              onBlur={onBlur}
              value={value}
              error={errors.name?.message && t(errors.name.message)}
            />
          )}
        />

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
              // Both password fields declare themselves as a *new* password —
              // without this iOS guesses and paints its yellow "Strong
              // Password" autofill styling onto just one of them.
              textContentType="newPassword"
              autoComplete="new-password"
              onChangeText={onChange}
              onBlur={onBlur}
              value={value}
              error={errors.password?.message && t(errors.password.message)}
            />
          )}
        />

        <Controller
          control={control}
          name="confirmPassword"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label={t('auth.confirmPasswordLabel')}
              placeholder={t('auth.passwordPlaceholder')}
              isPassword
              textContentType="newPassword"
              autoComplete="new-password"
              onChangeText={onChange}
              onBlur={onBlur}
              value={value}
              error={errors.confirmPassword?.message && t(errors.confirmPassword.message)}
            />
          )}
        />

        <Button
          title={t('auth.createAccount')}
          onPress={handleSubmit(onSubmit)}
          loading={isSubmitting}
          className="mt-2"
        />

        <AppleSignInButton />

        <AuthLegalLinks />

        <Link href="/(auth)/login" asChild>
          <Pressable className="items-center py-3">
            <Text className="text-black dark:text-white">{t('auth.haveAccountLogin')}</Text>
          </Pressable>
        </Link>
      </ScrollView>
      <LanguageToggle />
    </View>
  );
}
