import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OakTree } from '@/components/OakTree';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';
import { haptics } from '@/utils/haptics';

const UNLOCKED = [
  { key: 'findings', icon: 'bulb-outline' },
  { key: 'ai', icon: 'chatbubble-outline' },
  { key: 'visits', icon: 'document-text-outline' },
  { key: 'history', icon: 'trending-up-outline' },
] as const;

interface PremiumWelcomeProps {
  restored: boolean;
  onContinue: () => void;
}

// Shown in place of the paywall right after a purchase or restore: a warm
// "you're in" moment that also reminds what Premium unlocked. Plain in-tree
// view (no <Modal>), so it is safe while a screen is being pushed/dismissed.
export function PremiumWelcome({ restored, onContinue }: PremiumWelcomeProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    haptics.success();
  }, []);

  return (
    <View className="flex-1 bg-background dark:bg-backgroundDark">
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 32, paddingHorizontal: 24, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={ZoomIn.duration(600)} className="items-center">
          <OakTree stage={5} size={150} />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(350).duration(500)} className="mt-4 items-center gap-2">
          <Text className="text-center text-display text-ink dark:text-white">
            {restored ? t('premium.welcome.restoredTitle') : t('premium.welcome.title')}
          </Text>
          <Text className="text-center text-body text-strongGray dark:text-gray">{t('premium.welcome.subtitle')}</Text>
        </Animated.View>

        <View className="mt-8 gap-3">
          {UNLOCKED.map((item, index) => (
            <Animated.View
              key={item.key}
              entering={FadeInDown.delay(700 + index * 160).duration(450)}
              className="flex-row items-center gap-3 rounded-2xl bg-white p-4 dark:bg-[#1C2B22]"
            >
              <View className="h-10 w-10 items-center justify-center rounded-full bg-[#E2ECE5] dark:bg-[#16241B]">
                <Ionicons name={item.icon} size={20} color={colors.primary} />
              </View>
              <Text className="flex-1 text-body text-ink dark:text-white">{t(`premium.paywall.benefits.${item.key}`)}</Text>
              <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
            </Animated.View>
          ))}
        </View>
      </ScrollView>

      <Animated.View entering={FadeIn.delay(1500).duration(400)} className="px-6" style={{ paddingBottom: insets.bottom + 12 }}>
        <Button title={t('premium.welcome.cta')} onPress={onContinue} />
      </Animated.View>
    </View>
  );
}
