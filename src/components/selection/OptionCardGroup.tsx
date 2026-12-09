import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { haptics } from '@/utils/haptics';

import { OptionCard } from './OptionCard';

export const AUTO_ADVANCE_MS = 250;

export interface OptionCardOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
}

export interface OptionCardGroupProps<T extends string = string> {
  options: readonly OptionCardOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  // Single-choice wizard steps: move on shortly after a pick. `onAdvance`
  // gets the picked value, so a caller can decline (e.g. a follow-up shows).
  autoAdvance?: boolean;
  onAdvance?: (value: T) => void;
  accessibilityLabel?: string;
}

// Full-width radio cards (gap 10). With `autoAdvance`, a tap selects, gives a
// light haptic and calls `onAdvance` 250ms later.
export function OptionCardGroup<T extends string = string>({
  options,
  value,
  onChange,
  autoAdvance = false,
  onAdvance,
  accessibilityLabel,
}: OptionCardGroupProps<T>) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const choose = (next: T) => {
    onChange(next);
    if (!autoAdvance) {
      if (next !== value) haptics.tick();
      return;
    }
    haptics.tap();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => onAdvance?.(next), AUTO_ADVANCE_MS);
  };

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} className="gap-2.5">
      {options.map((option) => (
        <OptionCard
          key={option.value}
          label={option.label}
          description={option.description}
          selected={value === option.value}
          onPress={() => choose(option.value)}
        />
      ))}
    </View>
  );
}
