import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { CodeEntryForm } from '@/components/auth/CodeEntryForm';
import { NewPasswordForm } from '@/components/auth/NewPasswordForm';
import { Button } from '@/components/ui/Button';
import { useKeepFocusedInputVisible } from '@/hooks/useKeepFocusedInputVisible';
import { useSession } from '@/hooks/useSession';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { useAuthStore } from '@/store/useAuthStore';
import { toast } from '@/utils/toast';

type Step = 'intro' | 'code' | 'password';

// Same flow as "Forgot password", for a signed-in user: a code to their own
// email, then a new password. The step is local state: verifying the code
// also raises the global recovery flag, but that only matters inside (auth)
// (see lib/authRedirect.ts), so this screen isn't redirected.
export default function ChangePasswordScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const keepFocusedVisible = useKeepFocusedInputVisible();
  const { user } = useSession();
  const requestPasswordReset = useAuthStore((state) => state.requestPasswordReset);
  const [step, setStep] = useState<Step>('intro');
  const [isSending, setIsSending] = useState(false);
  const email = user?.email ?? '';

  const sendCode = async () => {
    if (!email) return;
    setIsSending(true);
    const { error } = await requestPasswordReset(email);
    setIsSending(false);
    if (error) {
      toast.error(error);
      return;
    }
    setStep('code');
  };

  return (
    <ScrollView
      {...keepFocusedVisible}
      className="flex-1 bg-background dark:bg-backgroundDark"
      contentContainerClassName="flex-grow gap-4 px-6 py-8"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
    >
      {step === 'intro' && (
        <View className="gap-4">
          <Text className="text-body text-strongGray dark:text-gray">
            {t('settings.changePasswordIntro', { email })}
          </Text>
          <Button title={t('auth.sendCode')} onPress={sendCode} loading={isSending} disabled={!email} />
        </View>
      )}

      {step === 'code' && (
        <CodeEntryForm email={email} purpose="recovery" ownEmail onVerified={() => setStep('password')} />
      )}

      {step === 'password' && (
        <View className="gap-4">
          <Text className="text-body text-strongGray dark:text-gray">{t('auth.newPasswordSubtitle')}</Text>
          {/* Success toast first, then back (toast-before-back rule). */}
          <NewPasswordForm onDone={() => router.back()} />
        </View>
      )}
    </ScrollView>
  );
}
