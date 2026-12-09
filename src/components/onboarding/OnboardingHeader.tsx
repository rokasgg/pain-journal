import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, useColorScheme, View } from 'react-native';

import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';

export interface OnboardingHeaderProps {
  step: number;
  totalSteps: number;
  onBack: () => void;
}

// Back chevron, a thin progress bar and "N / total". Colours come from
// `style` (light/dark via useColorScheme), never className swaps.
export function OnboardingHeader({ step, totalSteps, onBack }: OnboardingHeaderProps) {
  const { t } = useTranslation();
  const isDark = useColorScheme() === 'dark';
  const accent = isDark ? colors.primaryDark : colors.primary;
  const progress = Math.min(Math.max(step / totalSteps, 0), 1);

  return (
    <View className="flex-row items-center gap-2 px-3 pt-2">
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        className="items-center justify-center active:opacity-60"
        style={{ width: 44, height: 44 }}
      >
        <Ionicons name="chevron-back" size={26} color={accent} />
      </Pressable>

      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: totalSteps, now: step }}
        className="flex-1 overflow-hidden"
        style={{ height: 6, borderRadius: 3, backgroundColor: isDark ? colors.borderDark : colors.selectBorder }}
      >
        <View style={{ height: 6, borderRadius: 3, width: `${progress * 100}%`, backgroundColor: accent }} />
      </View>

      <Text
        className="text-right text-inkSecondary dark:text-gray"
        style={{ fontSize: 13, minWidth: 44, fontVariant: ['tabular-nums'] }}
      >
        {`${step} / ${totalSteps}`}
      </Text>
    </View>
  );
}
