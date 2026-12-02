import { useColorScheme } from 'react-native';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';

// Native picker locale per app locale, so month names match the UI language.
const PICKER_LOCALES = { en: 'en-GB', lt: 'lt-LT' } as const;

export interface AppDatePickerProps {
  isVisible: boolean;
  mode?: 'date' | 'time' | 'datetime';
  // iOS display style. 'inline' is the calendar; 'default'/'spinner' for time.
  display?: 'default' | 'spinner' | 'inline' | 'compact';
  date: Date;
  minimumDate?: Date;
  maximumDate?: Date;
  onConfirm: (date: Date) => void;
  onCancel: () => void;
}

// The one date/time picker for the whole app: a modal sheet (iOS: calendar
// with Confirm/Cancel; Android: the native dialog), themed and localised in
// one place. Never render an inline @react-native-community/datetimepicker
// spinner in a form: inline pickers ended up below the fold or behind pinned
// footers (the onboarding "treatment start" bug), hiding their buttons.
export function AppDatePicker({
  isVisible,
  mode = 'date',
  display = 'inline',
  date,
  minimumDate,
  maximumDate,
  onConfirm,
  onCancel,
}: AppDatePickerProps) {
  const { t, locale } = useTranslation();
  const isDark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();

  return (
    <DateTimePickerModal
      isVisible={isVisible}
      mode={mode}
      display={display}
      date={date}
      minimumDate={minimumDate}
      maximumDate={maximumDate}
      locale={PICKER_LOCALES[locale]}
      confirmTextIOS={t('injuryInfo.confirmDate')}
      cancelTextIOS={t('common.cancel')}
      accentColor={colors.accent}
      buttonTextColorIOS={colors.accent}
      isDarkModeEnabled={isDark}
      themeVariant={isDark ? 'dark' : 'light'}
      // iOS draws the inline calendar at its own fixed width and pins it to the
      // left of the sheet (≈57px gap left vs ≈112px right on an iPhone 17 Pro).
      // Centring it evens out the side margins.
      pickerStyleIOS={PICKER_STYLE_IOS}
      // The library only lifts the sheet above the home indicator for a
      // hard-coded list of screen heights (utils.js isIphoneX), which misses
      // newer phones (iPhone 17 Pro, 874pt), so Cancel sat on the home bar.
      // Use the real safe-area inset instead.
      modalStyleIOS={{ marginBottom: Math.max(insets.bottom, 10) }}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

// The library's style prop, not a View, so NativeWind's className can't reach it.
const PICKER_STYLE_IOS = { alignItems: 'center' } as const;
