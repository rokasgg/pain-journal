import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { newPasswordSchema, type NewPasswordFormData } from '@/lib/validations/auth';
import { useAuthStore } from '@/store/useAuthStore';
import { haptics } from '@/utils/haptics';
import { toast } from '@/utils/toast';

interface NewPasswordFormProps {
  // Called after the password is saved and the success toast is shown. The
  // auth flow passes nothing (the root guard moves on once the recovery flag
  // clears); Settings passes `router.back`. The toast comes first, per the
  // "toast before router.back()" rule.
  onDone?: () => void;
}

// Two password fields for the step after a verified reset code. Server
// errors (same password, weak password, offline) are toasts; field rules
// (length, match) show under the fields.
export function NewPasswordForm({ onDone }: NewPasswordFormProps) {
  const { t } = useTranslation();
  const setNewPassword = useAuthStore((state) => state.setNewPassword);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<NewPasswordFormData>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = async (data: NewPasswordFormData) => {
    setIsSubmitting(true);
    const { error } = await setNewPassword(data.password);
    setIsSubmitting(false);

    if (error) {
      haptics.error();
      toast.error(error);
      return;
    }
    haptics.success();
    toast.success(t('auth.passwordUpdated'));
    onDone?.();
  };

  return (
    <View className="gap-4">
      <Controller
        control={control}
        name="password"
        render={({ field: { onChange, onBlur, value } }) => (
          <Input
            label={t('auth.newPasswordLabel')}
            placeholder={t('auth.passwordPlaceholder')}
            isPassword
            // Both fields are *new* passwords, so iOS offers a strong one and
            // doesn't paint its autofill styling on just one of them.
            textContentType="newPassword"
            autoComplete="new-password"
            autoFocus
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
        title={t('auth.saveNewPassword')}
        onPress={() => handleSubmit(onSubmit)()}
        loading={isSubmitting}
        className="mt-2"
      />
    </View>
  );
}
