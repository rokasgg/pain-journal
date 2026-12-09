import { endOfDay, parseISO } from 'date-fns';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { CheckinForm, type CheckinFormData } from '@/components/checkin/CheckinForm';
import { SelectPillGroup } from '@/components/selection';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { useCheckinsForDate, useUpsertCheckin } from '@/hooks/useCheckins';
import { useCheckinCelebration } from '@/hooks/useCheckinCelebration';
import { useTodayStatus } from '@/hooks/useTodayStatus';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { useToday } from '@/store/useTodayStore';
import type { CheckinType } from '@/types/database.types';
import { toast } from '@/utils/toast';

export default function BackfillModal() {
  const router = useRouter();
  const { t } = useTranslation();
  const upsertCheckin = useUpsertCheckin();
  const celebration = useCheckinCelebration();
  const { eveningUnlocked } = useTodayStatus();
  const today = useToday();
  const [checkinDate, setCheckinDate] = useState<string>(today);
  const [chosenType, setChosenType] = useState<CheckinType>('morning');
  const [showAlreadyLoggedModal, setShowAlreadyLoggedModal] = useState(false);

  // Evening check-in for *today* is time-gated the same as on Home — but
  // backfilling a past day's evening is always fine, since the evening has
  // clearly already happened by the time it's being backfilled.
  const isEveningLockedForDate = checkinDate === today && !eveningUnlocked;
  // Derived, not synced in an effect: a locked evening falls back to morning.
  const checkinType: CheckinType = isEveningLockedForDate && chosenType === 'evening' ? 'morning' : chosenType;

  const { checkins: checkinsForDate } = useCheckinsForDate(checkinDate);
  const existingCheckin = checkinsForDate.find((checkin) => checkin.type === checkinType);

  const handleSubmit = async (data: CheckinFormData) => {
    if (checkinType === 'evening' && isEveningLockedForDate) {
      toast.error(t('checkin.eveningLockedMessage'));
      return undefined;
    }

    if (existingCheckin) {
      setShowAlreadyLoggedModal(true);
      return undefined;
    }

    celebration.capture();
    const { error } = await upsertCheckin.mutateAsync({
      type: checkinType,
      checkin_date: checkinDate,
      ...data,
    });

    return { error };
  };

  // Runs right after a successful save: the "check-in complete" screen
  // (WateringCelebrationHost, a root overlay) goes up first, then this
  // screen pops underneath it. It replaces the success toast.
  const handleSaved = () => {
    celebration.celebrate(checkinType, checkinDate);
    router.back();
  };

  return (
    <>
      <CheckinForm
        key={checkinType}
        type={checkinType}
        checkinDate={checkinDate}
        submitLabel={t('checkin.saveCheckin')}
        onSubmit={handleSubmit}
        onSaved={handleSaved}
        header={
          <View className="gap-6">
            <DatePickerField
              label={t('checkin.dateLabel')}
              value={checkinDate}
              onChange={setCheckinDate}
              maximumDate={endOfDay(parseISO(today))}
            />

            <View className="gap-2">
              <Text className="text-sm font-medium text-primary dark:text-white">{t('checkin.typeLabel')}</Text>
              <SelectPillGroup
                compact
                options={(['morning', 'evening'] as const).map((option) => ({
                  value: option,
                  label: t(option === 'morning' ? 'home.morning' : 'home.evening'),
                  disabled: option === 'evening' && isEveningLockedForDate,
                }))}
                value={checkinType}
                onChange={setChosenType}
              />
              {isEveningLockedForDate && (
                <Text className="text-sm text-gray dark:text-gray">
                  {t('checkin.eveningLockedMessage')}
                </Text>
              )}
            </View>

            {existingCheckin && (
              <View className="rounded-lg bg-primaryMuted px-4 py-3 dark:bg-primaryMutedDark">
                <Text className="text-sm text-strongGray dark:text-white">{t('checkin.alreadyLoggedWarning')}</Text>
              </View>
            )}
          </View>
        }
      />

      <ConfirmModal
        visible={showAlreadyLoggedModal}
        title={t('checkin.alreadyLoggedTitle')}
        message={t('checkin.alreadyLoggedMessage')}
        onConfirm={() => setShowAlreadyLoggedModal(false)}
      />
    </>
  );
}
