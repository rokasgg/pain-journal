import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { useAnalyzePatterns } from '@/hooks/useAnalyzePatterns';
import { useProfile } from '@/hooks/useProfile';
import { formatCheckinDate, toLocalDate } from '@/lib/dates';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';
import { toast } from '@/utils/toast';
import { PremiumScreen } from '@/components/premium/PremiumScreen';

function PatternsModalContent() {
  const { t } = useTranslation();
  const { profile, isLoading: isProfileLoading } = useProfile();
  const { mutateAsync, isPending } = useAnalyzePatterns();

  const handleRun = async () => {
    const result = await mutateAsync();
    if (result.error) toast.error(result.error);
  };

  // `?run=1` (Insights → "Create a new pattern analysis") starts a run on
  // open. It's still an explicit tap, just one screen earlier — runs bill the
  // model, so nothing else ever triggers one.
  const { run } = useLocalSearchParams<{ run?: string }>();
  const startedRef = useRef(false);
  const aiAllowed = profile?.ai_insights_enabled ?? false;
  useEffect(() => {
    if (run !== '1' || startedRef.current || isProfileLoading || !aiAllowed) return;
    startedRef.current = true;
    void handleRun();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, [run, isProfileLoading, aiAllowed]);

  const analysis = profile?.last_pattern_analysis ?? null;
  const analyzedAt = profile?.last_pattern_analysis_at ?? null;
  const aiInsightsEnabled = profile?.ai_insights_enabled ?? false;

  return (
    <ScrollView className="flex-1 bg-background dark:bg-backgroundDark" contentContainerClassName="gap-6 px-6 py-6">
      <Text className="text-sm text-gray-500 dark:text-gray">
        {t('patterns.description')}
      </Text>

      {isProfileLoading ? (
        <ActivityIndicator />
      ) : !aiInsightsEnabled ? (
        <Text className="text-base text-gray-500 dark:text-gray">{t('patterns.aiDisabled')}</Text>
      ) : analysis ? (
        <View className="gap-2">
          {analyzedAt && (
            <Text className="text-xs uppercase text-gray-500 dark:text-gray">
              {t('patterns.lastRun', { date: formatCheckinDate(toLocalDate(analyzedAt)) })}
            </Text>
          )}
          <Text className="text-base leading-6 text-black dark:text-white">{analysis}</Text>
          <Text className="text-xs text-strongGray dark:text-gray">{t('chat.disclaimer')}</Text>
        </View>
      ) : (
        <Text className="text-base text-gray-500 dark:text-gray">
          {t('patterns.noAnalysisYet')}
        </Text>
      )}

      {aiInsightsEnabled && (
        <Pressable
          onPress={handleRun}
          disabled={isPending}
          className="items-center rounded-lg bg-primary py-3 disabled:opacity-50 dark:bg-primaryDark"
        >
          {isPending ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text className="font-semibold text-white">
              {analysis ? t('patterns.reRunAnalysis') : t('patterns.runAnalysis')}
            </Text>
          )}
        </Pressable>
      )}
    </ScrollView>
  );
}

// Premium-only (CLAUDE.md "Premium"): the content's hooks never run for free users.
export default function PatternsModal() {
  return (
    <PremiumScreen feature="ai">
      <PatternsModalContent />
    </PremiumScreen>
  );
}
