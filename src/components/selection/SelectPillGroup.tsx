import { useState } from 'react';
import { TextInput, useColorScheme, View } from 'react-native';

import { colors } from '@/lib/theme';

import { SelectPill } from './SelectPill';

export interface SelectPillOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

// An "Other" option that reveals an inline text field while it's selected.
// The text is the caller's to keep (and store, if it wants to).
export interface SelectPillOther {
  value: string;
  text: string;
  onTextChange: (text: string) => void;
  placeholder?: string;
}

interface SelectPillGroupBase<T extends string> {
  options: readonly SelectPillOption<T>[];
  otherOption?: SelectPillOther;
  // One-line row of equal-width pills (time presets).
  compact?: boolean;
}

export interface SingleSelectPillGroupProps<T extends string> extends SelectPillGroupBase<T> {
  multiple?: false;
  value: T | null;
  // Fires on every tap, including a re-tap of the selected pill, so callers
  // can treat that as "clear".
  onChange: (value: T) => void;
}

export interface MultiSelectPillGroupProps<T extends string> extends SelectPillGroupBase<T> {
  multiple: true;
  value: readonly T[];
  onChange: (value: T[]) => void;
}

export type SelectPillGroupProps<T extends string = string> =
  | SingleSelectPillGroupProps<T>
  | MultiSelectPillGroupProps<T>;

// Wrapping row of SelectPills (gap 8). Single → radios, multiple → checkboxes.
export function SelectPillGroup<T extends string = string>(props: SelectPillGroupProps<T>) {
  const { options, otherOption, compact = false } = props;
  const isDark = useColorScheme() === 'dark';
  const [focused, setFocused] = useState(false);

  const isSelected = (value: T) => (props.multiple ? props.value.includes(value) : props.value === value);

  const press = (value: T) => {
    if (props.multiple) {
      props.onChange(props.value.includes(value) ? props.value.filter((v) => v !== value) : [...props.value, value]);
    } else {
      props.onChange(value);
    }
  };

  const otherSelected = otherOption ? isSelected(otherOption.value as T) : false;

  return (
    <View className="gap-3">
      <View
        accessibilityRole={props.multiple ? 'none' : 'radiogroup'}
        className={compact ? 'flex-row gap-2' : 'flex-row flex-wrap gap-2'}
      >
        {options.map((option) => (
          <SelectPill
            key={option.value}
            label={option.label}
            selected={isSelected(option.value)}
            disabled={option.disabled}
            multiple={props.multiple}
            compact={compact}
            onPress={() => press(option.value)}
          />
        ))}
      </View>

      {otherOption && otherSelected && (
        <TextInput
          autoFocus
          value={otherOption.text}
          onChangeText={otherOption.onTextChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={otherOption.placeholder}
          placeholderTextColor={colors.gray}
          returnKeyType="done"
          className="rounded-xl text-body text-ink dark:text-white"
          style={{
            height: 44,
            paddingHorizontal: 16,
            borderWidth: 1,
            borderRadius: 12,
            backgroundColor: isDark ? colors.surfaceDark : colors.white,
            borderColor: focused ? (isDark ? colors.primaryDark : colors.primary) : isDark ? colors.borderDark : colors.selectBorder,
          }}
        />
      )}
    </View>
  );
}
