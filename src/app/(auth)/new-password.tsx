import { Pressable, ScrollView, Text, View } from 'react-native';

import { NewPasswordForm } from '@/components/auth/NewPasswordForm';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useKeepFocusedInputVisible } from '@/hooks/useKeepFocusedInputVisible';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { useAuthStore } from '@/store/useAuthStore';

// Reached only through the root layout's guard: a verified reset code signs the
// user in, and while the new password is unsaved the guard keeps them here.
// Saving it clears that flag and the guard moves on to Home. "Cancel" signs out,
// so nobody is stuck on this screen.
export default function NewPasswordScreen() {
  const { t } = useTranslation();
  const keepFocusedVisible = useKeepFocusedInputVisible();
  const signOut = useAuthStore((state) => state.signOut);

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
        <Text className="text-center text-title text-primary dark:text-primaryDark">{t('auth.newPasswordTitle')}</Text>
        <Text className="mb-2 text-center text-body text-strongGray dark:text-gray">
          {t('auth.newPasswordSubtitle')}
        </Text>

        <NewPasswordForm />

        <Pressable onPress={() => signOut()} accessibilityRole="button" className="items-center py-3">
          <Text className="text-body text-black dark:text-white">{t('common.cancel')}</Text>
        </Pressable>
      </ScrollView>
      <LanguageToggle />
    </View>
  );
}
