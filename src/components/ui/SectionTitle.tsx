import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { InfoButton } from '@/components/ui/InfoButton';
import { useTranslation } from '@/lib/i18n/useTranslation';

export interface SectionTitleProps {
  title: string;
  // Adds the small grey "neprivaloma" / "optional" next to the title.
  optional?: boolean;
  // Optional (i) popover next to the title.
  info?: string;
  right?: ReactNode;
}

// THE section/question title of the app (check-ins, flare-up, training):
// `text-section` (15 semibold) with a `text-label` "optional". Don't hand-roll
// another one; sizes live in tailwind.config.js (fontSize).
export function SectionTitle({ title, optional, info, right }: SectionTitleProps) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-baseline justify-between">
      <View className="flex-row items-baseline gap-2">
        <Text className="text-section text-ink dark:text-white">{title}</Text>
        {optional && <Text className="text-label text-inkSecondary dark:text-gray">{t('flareUp.optional')}</Text>}
        {info && <InfoButton title={title} message={info} />}
      </View>
      {right}
    </View>
  );
}
