import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OakTree } from '@/components/OakTree';
import { PRIVACY_POLICY_URL, TERMS_URL } from '@/constants/app';
import { premiumQueryKey } from '@/hooks/usePremium';
import { useSession } from '@/hooks/useSession';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { trialLengthDays } from '@/lib/premium';
import { getPackages, getTrialEligibility, premiumInfoFrom, purchase, restore, type PurchasesPackage } from '@/lib/purchases';
import { colors } from '@/lib/theme';
import { haptics } from '@/utils/haptics';
import { scheduleTrialEndingReminder } from '@/utils/notifications';
import { toast } from '@/utils/toast';

// Design: assets/possible-app-design/subscription ("Premium · B Oak growth").

type BenefitKey = 'findings' | 'ai' | 'visits' | 'history';

const BENEFITS: { key: BenefitKey; icon: keyof typeof Ionicons.glyphMap; tile: string; color: string }[] = [
  { key: 'findings', icon: 'bulb-outline', tile: 'bg-[#F6E6DD] dark:bg-[#3A2A22]', color: '#B5562E' },
  { key: 'ai', icon: 'chatbubble-outline', tile: 'bg-[#E6E6F8] dark:bg-[#26264A]', color: '#5B5BD6' },
  { key: 'visits', icon: 'document-text-outline', tile: 'bg-[#EFE6FC] dark:bg-[#2E2346]', color: '#7C3AED' },
  { key: 'history', icon: 'trending-up-outline', tile: 'bg-[#E2ECE5] dark:bg-[#1C2B22]', color: colors.primary },
];

const MINT = 'bg-[#E2ECE5] dark:bg-[#16241B]';

// Only the two subscriptions are sold (no lifetime); anything else in the
// offering is ignored. Annual first.
function sortPackages(packages: PurchasesPackage[]): PurchasesPackage[] {
  const rank = (pkg: PurchasesPackage) => (pkg.packageType === 'ANNUAL' ? 0 : 1);
  return packages
    .filter((pkg) => pkg.packageType === 'ANNUAL' || pkg.packageType === 'MONTHLY')
    .sort((a, b) => rank(a) - rank(b));
}

// The annual plan's saving against 12 monthly payments, as a whole percent.
function annualDiscount(packages: PurchasesPackage[]): number | null {
  const annual = packages.find((pkg) => pkg.packageType === 'ANNUAL');
  const monthly = packages.find((pkg) => pkg.packageType === 'MONTHLY');
  if (!annual || !monthly || monthly.product.price <= 0) return null;
  const percent = Math.round((1 - annual.product.price / (monthly.product.price * 12)) * 100);
  return percent > 0 ? percent : null;
}

function TrialTimeline({ days }: { days: number }) {
  const { t } = useTranslation();
  // The reminder fires 2 days before the trial ends (scheduleTrialEndingReminder).
  const remindDay = Math.max(1, days - 2);
  const steps = [
    { title: t('premium.paywall.timeline.todayTitle'), body: t('premium.paywall.timeline.todayBody') },
    {
      title: t('premium.paywall.timeline.remindTitle', { day: remindDay }),
      body: t('premium.paywall.timeline.remindBody'),
    },
    { title: t('premium.paywall.timeline.startTitle', { days }), body: t('premium.paywall.timeline.startBody') },
  ];
  return (
    <View className="mt-3.5 gap-1.5" accessible accessibilityLabel={steps.map((s) => `${s.title}: ${s.body}`).join('. ')}>
      <View className="flex-row items-center px-[22px]">
        <View className="h-8 w-8 items-center justify-center rounded-full bg-primary dark:bg-primaryDark">
          <Ionicons name="leaf" size={15} color={colors.white} />
        </View>
        <View className="h-[3px] flex-1 rounded-sm bg-primary dark:bg-primaryDark" />
        <View className={`h-10 w-10 items-center justify-center rounded-full border-2 border-primary dark:border-primaryDark ${MINT}`}>
          <OakTree stage={3} size={24} variant="icon" />
        </View>
        <View className="h-[3px] flex-1 rounded-sm bg-[#C9D3CC] dark:bg-[#2A3A30]" />
        <View className={`h-12 w-12 items-center justify-center rounded-full ${MINT}`}>
          <OakTree stage={5} size={32} variant="icon" />
        </View>
      </View>
      <View className="flex-row">
        {steps.map((step) => (
          <View key={step.title} className="flex-1 items-center">
            <Text className="text-[13px] font-semibold text-ink dark:text-white">{step.title}</Text>
            <Text className="text-caption text-inkSecondary dark:text-gray">{step.body}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

interface PaywallContentProps {
  /** The line under the title: the feature on /paywall, the purpose in onboarding. */
  subtitle: string;
  /** The ✕ in the top-right corner. */
  onClose: () => void;
  closeLabel: string;
  /** Premium became active after a purchase or restore. */
  onActivated: (via: 'purchase' | 'restore') => void;
  /** No packages to sell (Expo Go, Android, missing key). Without it, an inline note shows. */
  onUnavailable?: () => void;
  /** Locks every button (e.g. while onboarding is finishing). */
  disabled?: boolean;
  /** Also show `closeLabel` as a visible text link under the footer (onboarding's "Not now"). */
  showCloseText?: boolean;
}

/** The full-screen paywall, shared by the /paywall route and onboarding's trial step. */
export function PaywallContent({
  subtitle,
  onClose,
  closeLabel,
  onActivated,
  onUnavailable,
  disabled = false,
  showCloseText = false,
}: PaywallContentProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const queryClient = useQueryClient();
  const { user } = useSession();

  const [packages, setPackages] = useState<PurchasesPackage[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<'purchase' | 'restore' | null>(null);
  // product id -> can still use the free trial. Empty until loaded: no trial promise meanwhile.
  const [trialEligible, setTrialEligible] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    getPackages().then(({ packages: loaded }) => {
      if (cancelled) return;
      const sorted = sortPackages(loaded);
      setPackages(sorted);
      setSelectedId(sorted[0]?.identifier ?? null);
      if (sorted.length === 0) onUnavailable?.();
      getTrialEligibility(sorted.map((pkg) => pkg.product.identifier)).then((eligible) => {
        if (!cancelled) setTrialEligible(eligible);
      });
    });
    return () => {
      cancelled = true;
    };
    // Load once on mount; onUnavailable is read at that moment on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = packages?.find((pkg) => pkg.identifier === selectedId) ?? null;
  // The free trial is only promised when the offer is free, its length is
  // known and this Apple ID can still use it (a trial is once per group).
  const trialDays = selected?.product.introPrice?.price === 0 ? trialLengthDays(selected.product.introPrice) : null;
  const hasTrial = !!selected && trialDays !== null && trialEligible[selected.product.identifier] === true;
  const discount = packages ? annualDiscount(packages) : null;
  const locked = disabled || busy !== null;

  const refreshEntitlement = () => queryClient.invalidateQueries({ queryKey: premiumQueryKey(user?.id) });

  const onPurchase = async () => {
    if (!selected || locked) return;
    setBusy('purchase');
    const result = await purchase(selected);
    if (result.cancelled) {
      setBusy(null);
      return;
    }
    if (result.error || !result.info) {
      setBusy(null);
      toast.error(t('premium.paywall.error'));
      return;
    }
    refreshEntitlement();
    const info = premiumInfoFrom(result.info);
    // Best-effort reminder (only if notifications are already allowed; never prompts); the timeline doesn't promise it.
    if (info.active && info.isTrial && info.expiresAt) await scheduleTrialEndingReminder(info.expiresAt);
    setBusy(null);
    if (info.active) onActivated('purchase');
  };

  const onRestore = async () => {
    if (locked) return;
    setBusy('restore');
    const result = await restore();
    setBusy(null);
    if (result.error) {
      toast.error(t('premium.paywall.error'));
      return;
    }
    refreshEntitlement();
    if (premiumInfoFrom(result.info).active) {
      onActivated('restore');
    } else {
      toast.info(t('premium.paywall.nothingToRestore'));
    }
  };

  // The caller moves on when there's nothing to sell, so don't flash an empty offer.
  if (onUnavailable && (packages === null || packages.length === 0)) {
    return (
      <View className="flex-1 items-center justify-center bg-background dark:bg-backgroundDark">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const period = selected?.packageType === 'ANNUAL' ? t('premium.paywall.periodYear') : t('premium.paywall.periodMonth');

  return (
    <View className="flex-1 bg-background dark:bg-backgroundDark">
      <ScrollView
        className="flex-1"
        contentContainerClassName="grow px-5"
        contentContainerStyle={{ paddingBottom: 16 }}
      >
        {/* Hero: a mint band that runs under the status bar, the oak in a soft halo. */}
        <View className={`-mx-5 items-center rounded-b-[32px] px-5 pb-10 ${MINT}`} style={{ paddingTop: insets.top + 28 }}>
          <View className="h-[136px] w-[136px] items-center justify-center rounded-full bg-white/[0.55] dark:bg-white/5">
            <OakTree stage={5} size={104} variant="icon" />
          </View>
          <Text className="mt-1 text-center text-[27px] font-bold leading-[31px] text-ink dark:text-white" accessibilityRole="header">
            {t('premium.paywall.titleStart')}
            <Text className="text-primary dark:text-primaryDark">{t('premium.paywall.titleAccent')}</Text>
          </Text>
          <Text className="mt-2 max-w-[320px] text-center text-[15px] leading-5 text-inkSecondary dark:text-gray">{subtitle}</Text>
        </View>

        <View className="-mt-6 gap-2 rounded-[22px] bg-surface px-4 py-3 dark:bg-surfaceDark">
          {BENEFITS.map((benefit) => (
            <View key={benefit.key} className="flex-row items-center gap-3">
              <View className={`h-[30px] w-[30px] items-center justify-center rounded-[10px] ${benefit.tile}`}>
                <Ionicons name={benefit.icon} size={17} color={benefit.color} />
              </View>
              <Text className="flex-1 text-[15px] text-ink dark:text-white">{t(`premium.paywall.benefits.${benefit.key}`)}</Text>
            </View>
          ))}
          <View className="h-px bg-borderLight dark:bg-borderDark" />
          <View className="flex-row items-center gap-3">
            <View className="w-[30px] items-center">
              <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
            </View>
            <Text className="flex-1 text-[13px] text-inkSecondary dark:text-gray">{t('premium.paywall.subtitle')}</Text>
          </View>
        </View>

        {hasTrial && trialDays !== null && <TrialTimeline days={trialDays} />}
      </ScrollView>

      {/* The plans and the CTA stay pinned to the bottom of the screen so the prices are always
          visible; only the content above scrolls. */}
      <View className="gap-3 px-5 pt-3" style={{ paddingBottom: insets.bottom + 8 }}>
        {packages === null ? (
          <ActivityIndicator color={colors.primary} />
        ) : packages.length === 0 ? (
          <Text className="text-center text-label text-inkSecondary dark:text-gray">{t('premium.paywall.unavailable')}</Text>
        ) : (
          <View className="flex-row gap-2.5">
            {packages.map((pkg) => {
              const isSelected = pkg.identifier === selectedId;
              const isAnnual = pkg.packageType === 'ANNUAL';
              return (
                <Pressable
                  key={pkg.identifier}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    if (!isSelected) haptics.tick();
                    setSelectedId(pkg.identifier);
                  }}
                  // Selection via style, never a className swap (NativeWind remount gotcha).
                  style={{ borderColor: isSelected ? colors.primary : 'transparent' }}
                  className="flex-1 rounded-[18px] border-2 bg-surface px-3.5 py-3 dark:bg-surfaceDark"
                >
                  <View className="flex-row items-center justify-between gap-1">
                    <Text className="text-[15px] font-semibold text-ink dark:text-white">
                      {isAnnual ? t('premium.paywall.annual') : t('premium.paywall.monthly')}
                    </Text>
                    {isAnnual && discount !== null && (
                      <View className="rounded-full bg-primary px-[7px] py-0.5 dark:bg-primaryDark">
                        <Text className="text-[11px] font-bold text-white">{t('premium.paywall.discount', { percent: discount })}</Text>
                      </View>
                    )}
                  </View>
                  <Text className="mt-1 text-[17px] font-bold text-ink dark:text-white">{pkg.product.priceString}</Text>
                  <Text className="text-caption text-inkSecondary dark:text-gray">
                    {isAnnual && pkg.product.pricePerMonthString
                      ? t('premium.paywall.perMonth', { price: pkg.product.pricePerMonthString })
                      : t('premium.paywall.perMonthPlain')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          disabled={!selected || locked}
          onPress={onPurchase}
          style={{ opacity: !selected ? 0.5 : 1 }}
          className="h-[54px] items-center justify-center rounded-[18px] bg-primary active:opacity-90 dark:bg-primaryDark"
        >
          {busy === 'purchase' || disabled ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text className="text-[17px] font-semibold text-white">
              {hasTrial ? t('premium.paywall.startTrial', { days: trialDays ?? 0 }) : t('premium.paywall.continue')}
            </Text>
          )}
        </Pressable>
        {selected && (
          <Text className="text-center text-caption text-inkSecondary dark:text-gray">
            {hasTrial
              ? t('premium.paywall.trialTerms', { days: trialDays ?? 0, price: selected.product.priceString, period })
              : t('premium.paywall.terms')}
          </Text>
        )}

        <View className="flex-row flex-wrap items-center justify-center gap-x-[18px] gap-y-2">
          <Pressable accessibilityRole="button" onPress={onRestore} disabled={locked} hitSlop={8}>
            {busy === 'restore' ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Text className="text-[13px] font-semibold text-primary dark:text-primaryDark">{t('premium.paywall.restore')}</Text>
            )}
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(TERMS_URL)} hitSlop={8}>
            <Text className="text-[13px] text-inkSecondary dark:text-gray">{t('premium.paywall.termsLink')}</Text>
          </Pressable>
          {!!PRIVACY_POLICY_URL && (
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_POLICY_URL)} hitSlop={8}>
              <Text className="text-[13px] text-inkSecondary dark:text-gray">{t('premium.paywall.privacyLink')}</Text>
            </Pressable>
          )}
        </View>
        {showCloseText && (
          <Pressable accessibilityRole="button" onPress={onClose} disabled={locked} hitSlop={8} className="items-center py-2.5">
            <Text className="text-[15px] font-semibold text-inkSecondary dark:text-gray">{closeLabel}</Text>
          </Pressable>
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={closeLabel}
        onPress={onClose}
        disabled={locked}
        hitSlop={4}
        className="absolute right-4 h-11 w-11 items-center justify-center rounded-full bg-black/5 dark:bg-white/10"
        style={{ top: insets.top + 6 }}
      >
        <Ionicons name="close" size={20} color={isDark ? colors.gray : colors.inkSecondary} />
      </Pressable>
    </View>
  );
}
