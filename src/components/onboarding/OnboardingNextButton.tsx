import { Pressable, Text, useColorScheme, View } from 'react-native';

import { colors } from '@/lib/theme';

export interface OnboardingNextButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

// Full-width primary button pinned under a question (56 high, radius 18).
// Disabled is grey with muted text. Colours via `style`, not className swaps.
export function OnboardingNextButton({ label, onPress, disabled = false }: OnboardingNextButtonProps) {
  const isDark = useColorScheme() === 'dark';
  const enabledFill = isDark ? colors.primaryDark : colors.primary;
  const disabledFill = isDark ? colors.selectDisabledDark : colors.selectDisabled;

  return (
    <View className="px-5 pb-4 pt-3">
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        className="items-center justify-center active:opacity-90"
        style={{ height: 56, borderRadius: 18, backgroundColor: disabled ? disabledFill : enabledFill }}
      >
        <Text
          style={{ fontSize: 17, fontWeight: '600', color: disabled ? colors.inkSecondary : colors.white }}
        >
          {label}
        </Text>
      </Pressable>
    </View>
  );
}
