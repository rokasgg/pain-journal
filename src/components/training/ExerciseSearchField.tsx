import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { Input } from '@/components/ui/Input';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';

export interface ExerciseSearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
}

// One search box for a long exercise list, with a clear button.
export function ExerciseSearchField({ value, onChangeText }: ExerciseSearchFieldProps) {
  const { t } = useTranslation();
  return (
    <View className="justify-center">
      <Input
        placeholder={t('training.searchPlaceholder')}
        value={value}
        onChangeText={onChangeText}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        inputClassName="pr-10"
      />
      {value.length > 0 && (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel={t('common.clear')}
          hitSlop={8}
          className="absolute right-3"
        >
          <Ionicons name="close-circle" size={20} color={colors.gray} />
        </Pressable>
      )}
    </View>
  );
}
