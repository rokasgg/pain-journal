import { Pressable, Text, useColorScheme, View } from 'react-native';

import { colors } from '@/lib/theme';

export interface OptionCardProps {
  label: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
}

// One full-width single-choice card with a radio on the left. The border is
// 1px idle / 2px selected and the padding gives the difference back, so the
// outer size never changes. Every value comes from `style` (NativeWind
// remount gotcha: no className swaps on select).
export function OptionCard({ label, description, selected, onPress }: OptionCardProps) {
  const isDark = useColorScheme() === 'dark';
  const accent = isDark ? colors.primaryDark : colors.primary;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={description ? `${label}. ${description}` : label}
      className="flex-row items-center active:opacity-80"
      style={{
        minHeight: 60,
        paddingHorizontal: selected ? 14 : 15,
        paddingVertical: selected ? 12 : 13,
        borderRadius: 16,
        borderWidth: selected ? 2 : 1,
        gap: 14,
        backgroundColor: selected
          ? isDark
            ? colors.selectTintDark
            : colors.selectTint
          : isDark
            ? colors.surfaceDark
            : colors.white,
        borderColor: selected ? accent : isDark ? colors.borderDark : colors.selectBorder,
      }}
    >
      <View
        className="items-center justify-center"
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          borderWidth: 2,
          borderColor: selected ? accent : colors.selectRing,
        }}
      >
        {/* Always rendered, shown via opacity. */}
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: accent, opacity: selected ? 1 : 0 }} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="text-ink dark:text-white" style={{ fontSize: 17, fontWeight: '500' }}>
          {label}
        </Text>
        {description && (
          <Text className="text-inkSecondary dark:text-gray" style={{ fontSize: 14 }}>
            {description}
          </Text>
        )}
      </View>
    </Pressable>
  );
}
