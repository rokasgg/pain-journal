import { Pressable, Text, useColorScheme, View } from 'react-native';

import { BodyAreaIcon } from '@/components/training/BodyAreaIcon';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { BODY_AREAS, type BodyArea } from '@/lib/exerciseBodyArea';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';
import { haptics } from '@/utils/haptics';

const LABEL_KEYS: Record<BodyArea, string> = {
  neck: 'training.bodyAreas.neck',
  trapezius: 'training.bodyAreas.trapezius',
  shoulders: 'training.bodyAreas.shoulders',
  chest: 'training.bodyAreas.chest',
  shoulder_blades: 'training.bodyAreas.shoulderBlades',
  lower_back: 'training.bodyAreas.lowerBack',
  hip: 'training.bodyAreas.hip',
  glutes: 'training.bodyAreas.glutes',
  quads: 'training.bodyAreas.quads',
  knee: 'training.bodyAreas.knee',
  shin: 'training.bodyAreas.shin',
  foot: 'training.bodyAreas.foot',
};

export function bodyAreaLabelKey(area: BodyArea): string {
  return LABEL_KEYS[area];
}

const COLUMNS = 4;

interface ChipProps {
  // null = the "None" chip, which has no icon.
  area: BodyArea | null;
  label: string;
  selected: boolean;
  onPress: () => void;
}

// Selected state goes through `style`, never a className swap (NativeWind
// remounts an element whose className starts setting variables later).
function AreaChip({ area, label, selected, onPress }: ChipProps) {
  const scheme = useColorScheme();
  const ring = scheme === 'dark' ? colors.primaryDark : colors.accent;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      className="flex-1 items-center justify-center gap-1 rounded-xl border-2 bg-surface px-1 py-2.5 dark:bg-surfaceDark"
      style={{ borderColor: selected ? ring : 'transparent' }}
    >
      {area && <BodyAreaIcon area={area} size={30} />}
      <Text className="text-caption text-ink dark:text-white" numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export interface BodyAreaPickerProps {
  value: BodyArea | null;
  onChange: (area: BodyArea | null) => void;
}

// "Body area" icon choice for an exercise: the 12 icons plus "None".
export function BodyAreaPicker({ value, onChange }: BodyAreaPickerProps) {
  const { t } = useTranslation();
  const choose = (area: BodyArea | null) => {
    if (area !== value) haptics.tick();
    onChange(area);
  };

  const rows: BodyArea[][] = [];
  for (let i = 0; i < BODY_AREAS.length; i += COLUMNS) rows.push(BODY_AREAS.slice(i, i + COLUMNS) as BodyArea[]);

  return (
    <View className="gap-2">
      <SectionTitle title={t('training.bodyAreaTitle')} optional />
      {/* Even columns that fill the width (a fixed-width wrap left a wide
          empty strip on the right). "None" is its own full-width row. */}
      {rows.map((row) => (
        <View key={row[0]} className="flex-row gap-2">
          {row.map((area) => (
            <AreaChip key={area} area={area} label={t(LABEL_KEYS[area])} selected={value === area} onPress={() => choose(area)} />
          ))}
        </View>
      ))}
      <View className="flex-row">
        <AreaChip area={null} label={t('training.bodyAreaNone')} selected={value === null} onPress={() => choose(null)} />
      </View>
    </View>
  );
}
