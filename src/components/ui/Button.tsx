import { ActivityIndicator, Pressable, Text, type PressableProps } from 'react-native';

import { colors } from '@/lib/theme';

type ButtonVariant = 'primary' | 'secondary' | 'outline';

const variantStyles: Record<ButtonVariant, { container: string; text: string }> = {
  primary: {
    container: 'bg-primary dark:bg-primaryDark active:opacity-90',
    text: 'text-white',
  },
  secondary: {
    container: 'bg-gray-200 active:bg-gray-300',
    text: 'text-gray-900',
  },
  outline: {
    container: 'border border-blue-600 bg-transparent active:bg-blue-50',
    text: 'text-blue-600',
  },
};

export interface ButtonProps extends PressableProps {
  title: string;
  variant?: ButtonVariant;
  className?: string;
  textClassName?: string;
  // Shows a spinner instead of the title and blocks presses (async submit).
  loading?: boolean;
}

export function Button({
  title,
  variant = 'primary',
  className,
  textClassName,
  disabled,
  loading = false,
  ...props
}: ButtonProps) {
  const isDisabled = !!disabled || loading;
  const styles = variantStyles[variant];

  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      // Dimmed via style, not a className swap (NativeWind remount gotcha).
      style={{ opacity: disabled ? 0.5 : 1 }}
      className={`min-h-12 items-center justify-center rounded-lg px-4 py-3 ${styles.container} ${className ?? ''}`}
      {...props}>
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? colors.white : colors.primary} />
      ) : (
        <Text className={`text-base font-semibold ${styles.text} ${textClassName ?? ''}`}>{title}</Text>
      )}
    </Pressable>
  );
}
