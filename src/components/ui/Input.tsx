import { Ionicons } from '@expo/vector-icons';
import { forwardRef, useState } from 'react';
import { Pressable, Text, TextInput, View, useColorScheme, type TextInputProps } from 'react-native';

import { InfoButton } from '@/components/ui/InfoButton';
import { KEYBOARD_DONE_BAR_ID } from '@/components/ui/KeyboardDoneBar';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';

const AUTH_ERROR = '#DC2626';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  isPassword?: boolean;
  className?: string;
  labelClassName?: string;
  inputClassName?: string;
  info?: string;
  // 'auth': login's field look (52pt, 14pt radius, white, 2pt primary border
  // while focused, red only when `error` is set).
  variant?: 'default' | 'auth';
}

export const Input = forwardRef<TextInput, InputProps>(function Input(
  { label, error, isPassword, className, labelClassName, inputClassName, info, secureTextEntry, variant = 'default', onFocus, onBlur, ...props },
  ref,
) {
  const { t } = useTranslation();
  const [isVisible, setIsVisible] = useState(false);
  const hideText = isPassword ? !isVisible : secureTextEntry;
  const isAuth = variant === 'auth';
  const dark = useColorScheme() === 'dark';
  const [isFocused, setIsFocused] = useState(false);
  // Border state goes through `style`, never a class swap (remount gotcha).
  const authStyle = isAuth
    ? {
        borderWidth: isFocused ? 2 : 1,
        borderColor: error ? AUTH_ERROR : isFocused ? (dark ? colors.primaryDark : colors.primary) : dark ? colors.borderDark : colors.selectBorder,
      }
    : undefined;

  return (
    <View className={`gap-1.5 ${className ?? ''}`}>
      {label && (
        <View className="flex-row items-center gap-1.5">
          <Text className={`text-sm font-medium ${isAuth ? 'text-ink' : 'text-strongGray'} dark:text-white ${labelClassName ?? ''}`}>
            {label}
          </Text>
          {info && <InfoButton title={label} message={info} />}
        </View>
      )}

      <View className="relative justify-center">
        <TextInput
          ref={ref}
          placeholderTextColor={colors.gray}
          secureTextEntry={hideText}
          // Multiline: Return inserts a newline, so attach the shared "Done"
          // bar (iOS) as the way to close the keyboard. Props can override.
          inputAccessoryViewID={props.multiline ? KEYBOARD_DONE_BAR_ID : undefined}
          className={`${
            isAuth
              ? 'h-[52px] rounded-[14px] bg-white px-4 text-body text-ink dark:bg-surfaceDark dark:text-white'
              : `rounded-lg border bg-surface px-4 py-3 text-strongGray dark:bg-surfaceDark dark:text-white ${error ? 'border-red dark:border-red-500' : 'border-gray dark:border-gray'}`
          } ${isPassword ? 'pr-12' : ''} ${inputClassName ?? ''}`}
          style={authStyle}
          onFocus={(event) => {
            setIsFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setIsFocused(false);
            onBlur?.(event);
          }}
          {...props}
        />

        {isPassword && (
          <Pressable
            onPress={() => setIsVisible((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={isVisible ? t('input.hidePassword') : t('input.showPassword')}
            hitSlop={12}
            className="absolute right-4"
          >
            <Ionicons
              name={isVisible ? 'eye-off' : 'eye'}
              size={20}
              color={colors.gray}
            />
          </Pressable>
        )}
      </View>

      {error && <Text className={`${isAuth ? 'text-[13px]' : 'text-sm'} text-red-600 dark:text-red-400`}>{error}</Text>}
    </View>
  );
});
