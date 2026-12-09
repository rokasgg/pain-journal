import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, useColorScheme, View } from 'react-native';

import { colors } from '@/lib/theme';
import { haptics } from '@/utils/haptics';

export interface SelectPillProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  // Part of a multi-select group: role "checkbox" (else "radio") and, by
  // default, a leading ✓ while selected.
  multiple?: boolean;
  showCheck?: boolean;
  // Equal-width pill for a one-line row of short options (time presets).
  compact?: boolean;
}

const PRESSED_SCALE = 0.97;

// The one pill for every chip-style choice. Colours come from `style`, never
// className swaps: a pill that gains `bg-primary` (a CSS variable) on select
// would be "upgraded" by NativeWind and remounted. Light/dark pairs use
// useColorScheme for the same reason.
export function SelectPill({
  label,
  selected,
  onPress,
  icon,
  disabled = false,
  multiple = false,
  showCheck = multiple,
  compact = false,
}: SelectPillProps) {
  const isDark = useColorScheme() === 'dark';
  const [pressed, setPressed] = useState(false);

  const fill = isDark ? colors.primaryDark : colors.primary;
  const backgroundColor = selected ? fill : isDark ? colors.surfaceDark : colors.white;
  const borderColor = selected ? fill : isDark ? colors.borderDark : colors.selectBorder;
  const textColor = selected || isDark ? colors.white : colors.ink;

  return (
    <Pressable
      onPress={() => {
        haptics.tick();
        onPress();
      }}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      disabled={disabled}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityState={multiple ? { checked: selected, disabled } : { selected, disabled }}
      accessibilityLabel={label}
      // max-w-full: a long label wraps inside the pill instead of pushing it
      // past the screen edge.
      className={compact ? 'flex-1' : 'max-w-full'}
    >
      <View
        className="flex-row items-center justify-center rounded-full border"
        style={{
            transform: [{ scale: pressed ? PRESSED_SCALE : 1 }],
            minHeight: 44,
            paddingHorizontal: compact ? 8 : 16,
            paddingVertical: 8,
            borderRadius: 999,
            borderWidth: 1,
            backgroundColor,
            borderColor,
            opacity: disabled ? 0.5 : 1,
        }}
      >
        {showCheck && selected && (
          <Ionicons name="checkmark" size={14} color={colors.white} style={{ marginRight: 6 }} />
        )}
        {icon && (
          <Ionicons
            name={icon}
            size={16}
            color={selected ? colors.white : fill}
            style={{ marginRight: 6 }}
          />
        )}
        <Text
          className="shrink"
          style={{ color: textColor, fontSize: 15, fontWeight: '500' }}
          numberOfLines={compact ? 1 : undefined}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}
