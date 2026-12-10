import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { PaywallContent } from '@/components/premium/PaywallContent';
import { PremiumWelcome } from '@/components/premium/PremiumWelcome';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { isPremiumFeature, type PremiumFeature } from '@/lib/premium';

// A pushed page (swipe back still works), drawn full screen with its own ✕;
// the root layout hides the native header for it.
export default function PaywallScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ feature?: string }>();
  const feature: PremiumFeature = isPremiumFeature(params.feature) ? params.feature : 'findings';

  const [welcome, setWelcome] = useState<'purchase' | 'restore' | null>(null);

  // After a purchase/restore the paywall turns into a welcome screen (an
  // in-tree view, not a Modal) instead of a plain toast.
  if (welcome) return <PremiumWelcome restored={welcome === 'restore'} onContinue={() => router.back()} />;

  return (
    <PaywallContent
      subtitle={t(`premium.features.${feature}.body`)}
      onClose={() => router.back()}
      closeLabel={t('premium.paywall.close')}
      onActivated={(via) => setWelcome(via === 'purchase' ? 'purchase' : 'restore')}
    />
  );
}
