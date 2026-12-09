import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';

import { formatMonthDay } from '@/lib/dates';
import { t } from '@/lib/i18n/useTranslation';
import type { ReminderSettings } from '@/types/database.types';

// The times reminders start at when first turned on (Settings → Notifications,
// or the first check-in's "Remind me").
export const DEFAULT_MORNING_REMINDER = '08:00';
export const DEFAULT_EVENING_REMINDER = '21:00';

const MORNING_REMINDER_ID = 'morning-reminder';
const EVENING_REMINDER_ID = 'evening-reminder';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function requestNotificationPermission(): Promise<boolean> {
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync('reminders', {
    name: 'Check-in Reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

function parseTime(time: string): { hour: number; minute: number } {
  const [hour, minute] = time.split(':').map(Number);
  return { hour, minute };
}

export async function syncReminderNotifications(settings: ReminderSettings | null): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(MORNING_REMINDER_ID);
  await Notifications.cancelScheduledNotificationAsync(EVENING_REMINDER_ID);

  if (!settings?.push_enabled) return;

  await ensureAndroidChannel();

  const morning = parseTime(settings.morning_time);
  const evening = parseTime(settings.evening_time);

  await Notifications.scheduleNotificationAsync({
    identifier: MORNING_REMINDER_ID,
    content: {
      title: t('notifications.morningTitle'),
      body: t('notifications.morningBody'),
    },
    trigger: {
      type: SchedulableTriggerInputTypes.CALENDAR,
      hour: morning.hour,
      minute: morning.minute,
      repeats: true,
    },
  });

  await Notifications.scheduleNotificationAsync({
    identifier: EVENING_REMINDER_ID,
    content: {
      title: t('notifications.eveningTitle'),
      body: t('notifications.eveningBody'),
    },
    trigger: {
      type: SchedulableTriggerInputTypes.CALENDAR,
      hour: evening.hour,
      minute: evening.minute,
      repeats: true,
    },
  });
}

const TRIAL_ENDING_ID = 'trial-ending';
const TRIAL_REMINDER_LEAD_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * Best-effort heads-up: schedule a one-off notification 2 days before the
 * trial converts. The paywall doesn't promise it (the timeline only says the
 * trial ends soon), because it's skipped unless notification permission was
 * already granted (it never asks) or the moment has passed. Never throws.
 */
export async function scheduleTrialEndingReminder(expiresAt: string): Promise<void> {
  try {
    const end = new Date(expiresAt);
    const fireAt = new Date(end.getTime() - TRIAL_REMINDER_LEAD_MS);
    if (Number.isNaN(fireAt.getTime()) || fireAt.getTime() <= Date.now()) return;
    // Never prompt here: a permission dialog at the moment of purchase, with no
    // explanation, is what App Review flags. Only use permission already granted.
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    await ensureAndroidChannel();
    await Notifications.cancelScheduledNotificationAsync(TRIAL_ENDING_ID);
    await Notifications.scheduleNotificationAsync({
      identifier: TRIAL_ENDING_ID,
      content: {
        title: t('notifications.trialEndingTitle'),
        body: t('notifications.trialEndingBody', { date: formatMonthDay(end) }),
      },
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: fireAt },
    });
  } catch {
    // Best effort: a missing reminder never blocks the purchase.
  }
}
