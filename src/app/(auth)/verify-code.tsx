import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { CodeEntryForm } from '@/components/auth/CodeEntryForm';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useKeepFocusedInputVisible } from '@/hooks/useKeepFocusedInputVisible';
import { isOtpPurpose } from '@/lib/authCode';

// Reached from register (purpose=signup), from login when the email isn't
// confirmed yet (signup), and from forgot-password (recovery). After a correct
// code the session appears and the root layout's guard takes over.
export default function VerifyCodeScreen() {
  const keepFocusedVisible = useKeepFocusedInputVisible();
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; purpose?: string }>();
  const email = typeof params.email === 'string' ? params.email : '';
  const purpose = isOtpPurpose(params.purpose) ? params.purpose : 'signup';

  // Only reachable without an email through a broken link; nothing to verify.
  if (!email) return <Redirect href={'/(auth)/login' as Href} />;

  const onChangeEmail = () => {
    if (router.canGoBack()) router.back();
    else router.replace((purpose === 'signup' ? '/(auth)/register' : '/(auth)/forgot-password') as Href);
  };

  return (
    <View className="flex-1 bg-background dark:bg-backgroundDark">
      <ScrollView
        {...keepFocusedVisible}
        className="flex-1 bg-background dark:bg-backgroundDark"
        contentContainerClassName="flex-grow justify-center px-6 py-8"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        <CodeEntryForm
          email={email}
          purpose={purpose}
          onChangeEmail={onChangeEmail}
          onLogin={purpose === 'signup' ? () => router.replace('/(auth)/login' as Href) : undefined}
        />
      </ScrollView>
      <LanguageToggle />
    </View>
  );
}
