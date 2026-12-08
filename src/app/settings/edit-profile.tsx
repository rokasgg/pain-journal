import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { SettingsFieldRow } from '@/components/settings/SettingsFieldRow';
import { SettingsSection } from '@/components/settings/SettingsSection';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useSession } from '@/hooks/useSession';
import { isPrivateRelayEmail } from '@/lib/authProviders';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';
import { editProfileSchema, type EditProfileFormData } from '@/lib/validations/profile';
import { headerRightWithoutGlass } from '@/lib/navigation/headerItems';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/utils/toast';

// Settings → Edit profile (design from assets/possible-app-design/setting).
// A pushed page like the other settings sub-pages: native "‹ Settings" back,
// Save in the header. Leaving with unsaved edits (back button or swipe)
// asks first, since there's no explicit Cancel any more.
export default function EditProfileScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { user } = useSession();
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDiscardVisible, setIsDiscardVisible] = useState(false);
  // Set right before the post-save router.back(), so the guard lets it through.
  const skipGuardRef = useRef(false);
  const isDirtyRef = useRef(false);
  const pendingLeaveRef = useRef<(() => void) | null>(null);

  const currentName = (user?.user_metadata?.name as string | undefined) ?? '';
  const email = user?.email ?? '';

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors, isDirty },
  } = useForm<EditProfileFormData>({
    resolver: zodResolver(editProfileSchema),
    defaultValues: { name: currentName },
  });

  const name = watch('name');
  const initial = (name.trim() || currentName.trim()).charAt(0).toUpperCase();

  const onSubmit = async (data: EditProfileFormData) => {
    if (!user) return;
    setIsSubmitting(true);

    const { error } = await updateProfile({ name: data.name.trim() });
    setIsSubmitting(false);
    if (error) {
      toast.error(error);
      return;
    }

    // Toast before back (CLAUDE.md: toast-then-navigate ordering).
    toast.success(t('editProfile.profileUpdated'));
    skipGuardRef.current = true;
    router.back();
  };

  const canSave = isDirty && !isSubmitting;

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (skipGuardRef.current || !isDirtyRef.current) return;
      e.preventDefault();
      pendingLeaveRef.current = () => navigation.dispatch(e.data.action);
      setIsDiscardVisible(true);
    });
    return unsubscribe;
  }, [navigation]);

  return (
    <>
      <Stack.Screen
        options={headerRightWithoutGlass(
          isSubmitting ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Pressable
              onPress={handleSubmit(onSubmit)}
              disabled={!canSave}
              hitSlop={10}
              accessibilityRole="button"
              // Disabled look via style, not a toggled class (NativeWind
              // upgrade gotcha, CLAUDE.md).
              style={{ opacity: canSave ? 1 : 0.4 }}
            >
              <Text className="text-base font-bold text-primary dark:text-white">{t('common.save')}</Text>
            </Pressable>
          ),
        )}
      />

      <ScrollView
        className="flex-1 bg-background dark:bg-backgroundDark"
        contentContainerClassName="gap-8 px-5 pb-12 pt-6"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
      >
        <View className="items-center">
          <View
            className="items-center justify-center rounded-full bg-primary dark:bg-primaryDark"
            style={{ width: 104, height: 104 }}
          >
            <Text className="text-5xl font-bold text-white">{initial}</Text>
          </View>
        </View>

        <View className="gap-2">
          <SettingsSection footer={errors.name?.message ? undefined : t('editProfile.emailHint')}>
            <Controller
              control={control}
              name="name"
              render={({ field: { onChange, onBlur, value } }) => (
                <SettingsFieldRow
                  label={t('editProfile.nameLabel')}
                  placeholder={t('auth.namePlaceholder')}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  autoCapitalize="words"
                  textContentType="name"
                  autoComplete="name"
                  returnKeyType="done"
                  clearAccessibilityLabel={t('editProfile.clearName')}
                />
              )}
            />
            <SettingsFieldRow
              label={t('editProfile.emailLabel')}
              value={isPrivateRelayEmail(email) ? t('settings.appleHiddenEmail') : email}
              readOnly
            />
          </SettingsSection>
          {errors.name?.message && (
            <Text className="px-1 text-sm text-red-600 dark:text-red-500">{t(errors.name.message)}</Text>
          )}
        </View>
      </ScrollView>

      <ConfirmModal
        visible={isDiscardVisible}
        title={t('editProfile.discardTitle')}
        message={t('editProfile.discardMessage')}
        confirmLabel={t('editProfile.discardConfirm')}
        variant="destructive"
        onConfirm={() => {
          setIsDiscardVisible(false);
          skipGuardRef.current = true;
          pendingLeaveRef.current?.();
        }}
        onCancel={() => setIsDiscardVisible(false)}
      />
    </>
  );
}
