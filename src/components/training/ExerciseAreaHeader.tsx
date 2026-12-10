import { Text, View } from 'react-native';

import { BodyAreaIcon } from '@/components/training/BodyAreaIcon';
import type { BodyArea } from '@/lib/exerciseBodyArea';
import { useTranslation } from '@/lib/i18n/useTranslation';

// A group label in a long exercise list: body icon, area name, count.
export function ExerciseAreaHeader({ area, count }: { area: BodyArea | null; count: number }) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-2 px-1">
      <BodyAreaIcon area={area} size={22} />
      <Text className="text-label font-semibold uppercase text-strongGray dark:text-gray">
        {area ? t(`training.bodyAreas.${area}`) : t('training.areaOther')}
      </Text>
      <Text className="text-caption text-strongGray dark:text-gray">{count}</Text>
    </View>
  );
}
