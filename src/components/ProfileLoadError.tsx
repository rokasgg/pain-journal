import { Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/lib/i18n/useTranslation';

// Shown by the root layout when a signed-in user's profile could not be
// loaded (offline cold start, server error). Without it the guard would treat
// the missing profile as "not onboarded" and send them through onboarding,
// which would overwrite their real profile.
export function ProfileLoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background px-6 dark:bg-backgroundDark">
      <Text className="text-center text-title font-semibold text-ink dark:text-white">{t('profileLoadError.title')}</Text>
      <Text className="text-center text-body text-inkSecondary dark:text-gray">{t('profileLoadError.body')}</Text>
      <Button title={t('errorBoundary.tryAgain')} onPress={onRetry} className="self-stretch" />
    </View>
  );
}
