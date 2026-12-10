import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, Text, View, useColorScheme } from 'react-native';

import { isAppleSignInAvailable } from '@/lib/appleAuth';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/utils/toast';

// "Continue with Apple" button, under an "or" divider, on login and register.
// It renders nothing unless this is iOS and Apple sign-in is available on the
// device. One button serves both screens: Apple creates the account on first
// use and logs in afterwards. It is a custom button (Apple's guidelines allow
// this: logo + "Continue with Apple", black on light, white on dark) so the
// label follows the in-app language and it matches the primary Button's size.
// `prominent` (login): the button comes first, so no "or" divider above it,
// and it is 52pt tall with an 18pt radius. It brings its own "or with email"
// divider below, so the divider disappears together with the button.
export function AppleSignInButton({ prominent = false }: { prominent?: boolean }) {
  const { t } = useTranslation();
  const isDark = useColorScheme() === 'dark';
  const signInWithApple = useAuthStore((state) => state.signInWithApple);
  const [isAvailable, setIsAvailable] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    let isMounted = true;
    isAppleSignInAvailable().then((available) => {
      if (isMounted) setIsAvailable(available);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  if (!isAvailable) return null;

  const onPress = async () => {
    if (isBusy) return;
    setIsBusy(true);
    const { error, cancelled } = await signInWithApple();
    setIsBusy(false);
    // Closing Apple's sheet is not an error: show nothing.
    if (cancelled) return;
    if (error) toast.error(error);
    // On success the session reaches useSession() and the root guard moves on.
  };

  return (
    <View className="gap-4">
      {!prominent && (
        <View className="flex-row items-center gap-3">
          <View className="h-px flex-1 bg-borderLight dark:bg-borderDark" />
          <Text className="text-label text-strongGray dark:text-gray">{t('auth.or')}</Text>
          <View className="h-px flex-1 bg-borderLight dark:bg-borderDark" />
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('auth.continueWithApple')}
        accessibilityState={{ disabled: isBusy, busy: isBusy }}
        disabled={isBusy}
        onPress={onPress}
        // Dimmed via style while signing in (no className swap).
        style={{ opacity: isBusy ? 0.5 : 1 }}
        className={`flex-row items-center justify-center gap-2 bg-black px-4 active:opacity-90 dark:bg-white ${
          prominent ? 'h-[52px] rounded-[18px]' : 'min-h-12 rounded-lg py-3'
        }`}>
        {isBusy ? (
          <ActivityIndicator color={isDark ? '#000000' : '#FFFFFF'} />
        ) : (
          <>
            <Ionicons name="logo-apple" size={20} color={isDark ? '#000000' : '#FFFFFF'} />
            <Text className="text-base font-semibold text-white dark:text-black">
              {t('auth.continueWithApple')}
            </Text>
          </>
        )}
      </Pressable>
      {prominent && (
        <View className="flex-row items-center gap-3">
          <View className="h-px flex-1 bg-borderLight dark:bg-borderDark" />
          <Text className="text-[13px] text-inkSecondary dark:text-gray">{t('auth.orWithEmail')}</Text>
          <View className="h-px flex-1 bg-borderLight dark:bg-borderDark" />
        </View>
      )}
    </View>
  );
}
