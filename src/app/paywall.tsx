import { useLocalSearchParams, useRouter } from 'expo-router';

import { PaywallContent } from '@/components/premium/PaywallContent';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { isPremiumFeature, type PremiumFeature } from '@/lib/premium';
import { toast } from '@/utils/toast';

// A pushed page (swipe back still works), drawn full screen with its own ✕;
// the root layout hides the native header for it.
export default function PaywallScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ feature?: string }>();
  const feature: PremiumFeature = isPremiumFeature(params.feature) ? params.feature : 'findings';

  return (
    <PaywallContent
      subtitle={t(`premium.features.${feature}.body`)}
      onClose={() => router.back()}
      closeLabel={t('premium.paywall.close')}
      onActivated={(via) => {
        // Toast before back(): see CLAUDE.md Toasts (success checkmark timing).
        toast.success(t(via === 'purchase' ? 'premium.paywall.success' : 'premium.paywall.restored'));
        router.back();
      }}
    />
  );
}
