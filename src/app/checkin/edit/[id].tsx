import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { CheckinForm, type CheckinFormData } from '@/components/checkin/CheckinForm';
import { useCheckinHistory, useUpsertCheckin } from '@/hooks/useCheckins';
import { formatCheckinDate } from '@/lib/dates';
import { useTranslation } from '@/lib/i18n/useTranslation';
import type { Checkin } from '@/types/database.types';
import { toast } from '@/utils/toast';

function toFormData(checkin: Checkin): CheckinFormData {
  const shared = {
    pain_level: checkin.pain_level,
    stiffness_level: checkin.stiffness_level,
    range_of_motion: checkin.range_of_motion,
    symptoms: checkin.symptoms,
    triggers: checkin.triggers,
    notes: checkin.notes,
  };

  if (checkin.type === 'morning') {
    return {
      ...shared,
      sleep_quality: checkin.sleep_quality,
      sleep_hours: checkin.sleep_hours,
      woke_up_with_pain: checkin.woke_up_with_pain,
      sleep_position: checkin.sleep_position,
      // Rows from before sleep_positions only have the single position.
      sleep_positions: checkin.sleep_positions?.length
        ? checkin.sleep_positions
        : checkin.sleep_position
          ? [checkin.sleep_position]
          : [],
    };
  }

  return {
    ...shared,
    activity_level: checkin.activity_level,
    screen_time_hours: checkin.screen_time_hours,
    stress_level: checkin.stress_level ?? null,
    did_exercises: checkin.did_exercises,
    exercise_types: checkin.exercise_types ?? [],
    exercise_notes: checkin.exercise_notes,
    exercise_hours: checkin.exercise_hours,
    exercise_intensity: checkin.exercise_intensity,
  };
}

export default function EditCheckinModal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const { checkins, isLoading } = useCheckinHistory(90);
  const upsertCheckin = useUpsertCheckin();

  const checkin = checkins.find((c) => c.id === id);

  // Blank while history loads: an empty cache isn't "entry not found".
  if (!checkin && isLoading) {
    return <View className="flex-1 bg-background dark:bg-backgroundDark" />;
  }

  if (!checkin) {
    return (
      <View className="flex-1 items-center justify-center bg-background px-6 dark:bg-backgroundDark">
        <Text className="text-gray-500 dark:text-gray">{t('common.entryNotFound')}</Text>
      </View>
    );
  }

  const handleSubmit = async (data: CheckinFormData) => {
    const { error } = await upsertCheckin.mutateAsync({
      type: checkin.type,
      checkin_date: checkin.checkin_date,
      ...data,
    });

    return { error };
  };

  // Runs right after a successful save. Toast before router.back() — not
  // after — so the toast's checkmark animation starts painting while this
  // screen is still frontmost, instead of racing the outgoing
  // screen-transition animation.
  const handleSaved = () => {
    toast.success(t('checkin.checkinUpdatedToast'));
    router.back();
  };

  return (
    <CheckinForm
      type={checkin.type}
      checkinDate={checkin.checkin_date}
      defaultValues={toFormData(checkin)}
      submitLabel={t('checkin.saveChanges')}
      onSubmit={handleSubmit}
      onSaved={handleSaved}
      header={
        <Text className="text-sm text-gray dark:text-gray">
          {formatCheckinDate(checkin.checkin_date)} · {t(checkin.type === 'morning' ? 'home.morning' : 'home.evening')}
        </Text>
      }
    />
  );
}
