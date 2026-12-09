import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';

// Back chevron pinned top-left inside the safe area (the auth stack has no
// header), the mirror of LanguageToggle. 44x44 touch target.
export function AuthBackButton() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dark = useColorScheme() === 'dark';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/login'))}
      className="absolute left-3 h-11 w-11 items-center justify-center"
      style={{ top: insets.top + 4 }}
    >
      <Ionicons name="chevron-back" size={28} color={dark ? colors.primaryDark : colors.primary} />
    </Pressable>
  );
}
