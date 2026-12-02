import { format, parseISO } from 'date-fns';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { AppDatePicker } from '@/components/ui/AppDatePicker';
import { capitalize, currentDateFnsLocale } from '@/lib/dates';
import { useTranslation } from '@/lib/i18n/useTranslation';

export interface DatePickerFieldProps {
  label?: string;
  value: string | null; // local "yyyy-MM-dd" or null when unset
  onChange: (date: string) => void;
  placeholder?: string;
  minimumDate?: Date;
  maximumDate?: Date;
  className?: string;
  labelClassName?: string;
}

// A form field that shows the chosen date and opens the shared AppDatePicker
// sheet. It used to render an inline iOS spinner under the field, which ended
// up hidden behind wizard footers (onboarding's "treatment start").
export function DatePickerField({
  label,
  value,
  onChange,
  placeholder,
  minimumDate,
  maximumDate,
  className,
  labelClassName,
}: DatePickerFieldProps) {
  const { t } = useTranslation();
  const resolvedPlaceholder = placeholder ?? t('datePicker.selectDate');
  const [isOpen, setIsOpen] = useState(false);

  return (
    <View className={`gap-1.5 ${className ?? ''}`}>
      {label && (
        <Text className={`text-sm font-medium text-strongGray dark:text-white ${labelClassName ?? ''}`}>
          {label}
        </Text>
      )}

      <Pressable
        onPress={() => setIsOpen(true)}
        accessibilityRole="button"
        className="rounded-lg border border-gray bg-white px-4 py-3 dark:border-gray dark:bg-surfaceDark"
      >
        <Text className={value ? 'text-strongGray dark:text-white' : 'text-gray'}>
          {value
            ? capitalize(format(parseISO(value), 'EEE, MMM d yyyy', { locale: currentDateFnsLocale() }))
            : resolvedPlaceholder}
        </Text>
      </Pressable>

      <AppDatePicker
        isVisible={isOpen}
        date={value ? parseISO(value) : (maximumDate ?? new Date())}
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        onConfirm={(picked) => {
          setIsOpen(false);
          // Local calendar day, never toISOString (see lib/dates.ts).
          onChange(format(picked, 'yyyy-MM-dd'));
        }}
        onCancel={() => setIsOpen(false)}
      />
    </View>
  );
}
