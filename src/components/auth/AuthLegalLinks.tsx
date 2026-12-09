import { Linking, Pressable, Text, View } from 'react-native';

import { PRIVACY_POLICY_URL, TERMS_URL } from '@/constants/app';
import { useTranslation } from '@/lib/i18n/useTranslation';

// "By continuing you agree to the Terms and the Privacy Policy", under the
// buttons on login and register (App Review wants the policy reachable before
// an account is created).
export function AuthLegalLinks() {
  const { t } = useTranslation();
  return (
    <View className="flex-row flex-wrap items-center justify-center pb-2">
      <Text className="text-[13px] text-strongGray dark:text-gray">{t('auth.legalPrefix')} </Text>
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(TERMS_URL)} hitSlop={8}>
        <Text className="text-[13px] font-semibold text-primary underline dark:text-primaryDark">{t('auth.legalTerms')}</Text>
      </Pressable>
      <Text className="text-[13px] text-strongGray dark:text-gray"> {t('auth.legalAnd')} </Text>
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_POLICY_URL)} hitSlop={8}>
        <Text className="text-[13px] font-semibold text-primary underline dark:text-primaryDark">{t('auth.legalPrivacy')}</Text>
      </Pressable>
    </View>
  );
}
