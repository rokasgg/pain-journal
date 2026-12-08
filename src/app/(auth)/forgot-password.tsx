import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useKeepFocusedInputVisible } from '@/hooks/useKeepFocusedInputVisible';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { forgotPasswordSchema, type ForgotPasswordFormData } from '@/lib/validations/auth';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/utils/toast';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const keepFocusedVisible = useKeepFocusedInputVisible();
  const requestPasswordReset = useAuthStore((state) => state.requestPasswordReset);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (data: ForgotPasswordFormData) => {
    setIsSubmitting(true);
    const { error } = await requestPasswordReset(data.email);
    setIsSubmitting(false);

    if (error) {
      toast.error(error);
      return;
    }

    // Same result whether or not the email has an account (Supabase sends no
    // code in that case): the code screen words it "If an account exists…".
    router.push({
      pathname: '/(auth)/verify-code',
      params: { email: data.email, purpose: 'recovery' },
    } as unknown as Href);
  };

  return (
    <View className="flex-1 bg-background dark:bg-backgroundDark">
      <ScrollView
        {...keepFocusedVisible}
        className="flex-1 bg-background dark:bg-backgroundDark"
        contentContainerClassName="flex-grow justify-center gap-4 px-6 py-8"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        <Text className="text-center text-title text-primary dark:text-primaryDark">{t('auth.resetPasswordTitle')}</Text>
        <Text className="mb-2 text-center text-body text-strongGray dark:text-gray">
          {t('auth.resetPasswordSubtitle')}
        </Text>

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

        <Button
          title={t('auth.sendCode')}
          onPress={() => handleSubmit(onSubmit)()}
          loading={isSubmitting}
          className="mt-2"
        />

        <Link href="/(auth)/login" asChild>
          <Pressable className="items-center py-3">
            <Text className="text-black dark:text-white">{t('auth.backToLogin')}</Text>
          </Pressable>
        </Link>
      </ScrollView>
      <LanguageToggle />
    </View>
  );
}
