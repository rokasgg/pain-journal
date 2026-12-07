import { Ionicons } from '@expo/vector-icons';
import { Link, useIsFocused, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, useColorScheme, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { GlowPulse } from '@/components/ui/GlowPulse';

import { useTodayTrainingLog } from '@/hooks/useExerciseLogs';
import { useJourney } from '@/hooks/useJourney';
import { useWeeklyTraining } from '@/hooks/useWeeklyTraining';
import { useTodayStatus } from '@/hooks/useTodayStatus';
import { EVENING_UNLOCK_HOUR, getNowAction, isMorningOptionalToday, type CheckinAction } from '@/lib/checkinTiming';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';
import { hourToTime } from '@/lib/time';
import { useTodayStore } from '@/store/useTodayStore';

const LOCKED_OPACITY = 0.65; // 0.6 put the title just under 4.5:1 on white

type RowState = 'done' | 'locked' | 'ready';

type RowKind = CheckinAction | 'training';

const ROW_META: Record<
  RowKind,
  { icon: keyof typeof Ionicons.glyphMap; tile: string; iconColor: string; titleKey: string; href: Href }
> = {
  morning: {
    icon: 'sunny-outline',
    tile: 'bg-amber-100 dark:bg-amber-950',
    iconColor: '#d97706',
    titleKey: 'home.morningCheckin',
    href: '/checkin/morning',
  },
  evening: {
    icon: 'moon-outline',
    tile: 'bg-indigo-100 dark:bg-indigo-950',
    iconColor: '#4f46e5',
    titleKey: 'home.eveningCheckin',
    href: '/checkin/evening',
  },
  // Not a check-in: the third row sends people to "My exercises", where the
  // workout is logged (that flow may change later).
  training: {
    icon: 'barbell-outline',
    // Green family only: orange and indigo stay reserved for morning and
    // evening, where they carry meaning.
    tile: 'bg-accentMuted dark:bg-primaryDark/20',
    iconColor: colors.accent,
    titleKey: 'training.title',
    href: '/training/exercises' as Href,
  },
};

const SHIMMER_WIDTH = 28;
const SHIMMER_SWEEP_MS = 900;
const SHIMMER_PAUSE_MS = 2200;

// A soft white band that sweeps across the pill every few seconds — the
// "glitter" on the check-in that's due right now. Off with reduced motion.
function Shimmer({ width }: { width: number }) {
  const reduceMotion = useReducedMotion();
  // Pause while another tab is showing (tab screens stay mounted).
  const focused = useIsFocused();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion || width === 0 || !focused) return;
    progress.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: SHIMMER_SWEEP_MS, easing: Easing.inOut(Easing.quad) }),
          withDelay(SHIMMER_PAUSE_MS, withTiming(0, { duration: 0 })),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(progress);
  }, [reduceMotion, width, focused, progress]);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: -SHIMMER_WIDTH + progress.value * (width + SHIMMER_WIDTH * 2) },
      { skewX: '-20deg' },
    ],
  }));

  if (reduceMotion) return null;
  return (
    <Animated.View
      pointerEvents="none"
      className="absolute bottom-0 top-0 bg-white/35"
      style={[{ width: SHIMMER_WIDTH }, style]}
    />
  );
}

// "Start" pill. The check-in due right now glows and shimmers, so the eye
// lands on it without tinting the whole row.
// Only the due-now one is solid green: the single primary action on Home.
// A ready-but-not-now check-in (e.g. a missed morning in the evening) is a
// quiet tonal pill. Both states are always-rendered layers shown via opacity,
// with text colour through `style`, so the className never changes on a
// mounted element (NativeWind upgrade gotcha).
function StartButton({ glowing, label }: { glowing: boolean; label?: string }) {
  const { t } = useTranslation();
  const scheme = useColorScheme();
  const [width, setWidth] = useState(0);
  const filledText = colors.white;
  const quietText = scheme === 'dark' ? colors.primaryDark : colors.accent;

  return (
    <GlowPulse active={glowing} radiusClassName="rounded-full">
      <View
        className="overflow-hidden rounded-full px-5 py-2.5"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        <View
          className="absolute inset-0 bg-accentMuted dark:bg-primaryDark/20"
          style={{ opacity: glowing ? 0 : 1 }}
        />
        <View className="absolute inset-0 bg-primary dark:bg-primaryDark" style={{ opacity: glowing ? 1 : 0 }} />
        <Text className="text-sm font-semibold" style={{ color: glowing ? filledText : quietText }}>
          {label ?? t('home.start')}
        </Text>
        {glowing && <Shimmer width={width} />}
      </View>
    </GlowPulse>
  );
}

interface CheckinRowProps {
  kind: RowKind;
  state: RowState;
  subtitle: string;
  accessory: ReactNode;
  isLast?: boolean;
}

function CheckinRow({ kind, state, subtitle, accessory, isLast }: CheckinRowProps) {
  const { t } = useTranslation();
  const meta = ROW_META[kind];
  // A row that isn't available yet (evening before 16:00) is dimmed so only
  // the morning reads as the thing to do. Not lower: it should look "not yet",
  // not broken. Applied via `style`, never a class swap.
  const dim = state === 'locked' ? LOCKED_OPACITY : 1;
  const scheme = useColorScheme();
  const iconColor = kind === 'training' && scheme === 'dark' ? colors.primaryDark : meta.iconColor;

  const content = (
    <View className="flex-row items-center gap-3.5 pl-4">
      <View className={`h-11 w-11 items-center justify-center rounded-xl ${meta.tile}`} style={{ opacity: dim }}>
        <Ionicons name={meta.icon} size={22} color={iconColor} />
      </View>
      <View
        // Classes stay fixed; the divider is switched through `style` so the
        // row isn't remounted when the training row appears (isLast flips).
        className="flex-1 flex-row items-center gap-3 border-b border-borderLight py-4 pr-4 dark:border-borderDark"
        style={{ borderBottomWidth: isLast ? 0 : 1 }}
      >
        <View className="flex-1 justify-center gap-0.5">
          <Text className="text-base font-semibold text-black dark:text-white" style={{ opacity: dim }}>
            {t(meta.titleKey)}
          </Text>
          <Text className="text-sm text-strongGray dark:text-gray">{subtitle}</Text>
        </View>
        {accessory}
      </View>
    </View>
  );

  // Only a ready check-in is tappable (done rows just show Done, by decision).
  if (state !== 'ready') return content;
  return (
    <Link href={meta.href} asChild>
      <Pressable accessibilityRole="button" className="active:opacity-70">
        {content}
      </Pressable>
    </Link>
  );
}

// Today's two check-ins in one card (design from assets/possible-app-design/home).
// Done → filled ✓; evening before it opens → "Opens at 16:00" + countdown chip;
// ready → "Start". Both rows share one background; the one that's due right
// now (getNowAction) has a glowing, shimmering Start pill. A brand-new user in the evening
// sees the morning one as "optional today" (still startable, never nudged).
export function CheckinStatusCard() {
  const { t } = useTranslation();
  const { morningDone, eveningDone, eveningUnlocked } = useTodayStatus();
  const { state: journey, trainingEnabled } = useJourney();
  const { log: trainingLog } = useTodayTrainingLog();
  const { progress: weekly } = useWeeklyTraining({ celebrate: trainingEnabled });
  // Changes on resume and at the evening unlock (16:00), which is all this
  // card's hour-based state needs: no per-minute timer.
  const clock = useTodayStore((s) => s.clock);
  const hour = new Date(clock).getHours();

  const nowAction = getNowAction({ hour, morningDone, eveningDone });
  const morningOptional = !morningDone && isMorningOptionalToday({ hour, loggedDays: journey.loggedDays });

  const doneBadge = (
    <View className="h-8 w-8 items-center justify-center rounded-full bg-primary dark:bg-primaryDark">
      <Ionicons name="checkmark" size={22} color={colors.white} />
    </View>
  );
  // Plain muted text, not a pill (a grey pill reads as a disabled button) and
  // not a live countdown (pressure for no gain). Short enough that the title
  // stays on one line.
  const unlockLabel = (
    <Text className="text-sm text-strongGray dark:text-gray">{t('home.fromTime', { time: hourToTime(EVENING_UNLOCK_HOUR) })}</Text>
  );

  const morningState: RowState = morningDone ? 'done' : 'ready';
  const eveningState: RowState = eveningDone ? 'done' : eveningUnlocked ? 'ready' : 'locked';

  return (
    <View className="overflow-hidden rounded-3xl bg-surface dark:bg-surfaceDark">
      <CheckinRow
        kind="morning"
        state={morningState}
        subtitle={
          morningDone ? t('home.done') : morningOptional ? t('home.morningOptionalToday') : t('home.takesAbout')
        }
        accessory={morningDone ? doneBadge : <StartButton glowing={nowAction === 'morning'} />}
      />
      <CheckinRow
        kind="evening"
        state={eveningState}
        subtitle={eveningDone ? t('home.done') : t('home.takesAbout')}
        accessory={
          eveningDone ? doneBadge : eveningUnlocked ? <StartButton glowing={nowAction === 'evening'} /> : unlockLabel
        }
        isLast={!trainingEnabled}
      />
      {trainingEnabled && (
        // Always tappable (state 'ready'), even once logged: it opens the
        // exercise area, and a second workout is allowed.
        <CheckinRow
          kind="training"
          state="ready"
          subtitle={
            trainingLog
              ? `${t('training.doneToday')} · ${weekly.count} / ${weekly.goal} ${t('training.thisWeek')}`
              : weekly.goalMet
                ? t('training.goalReached')
                : `${weekly.count} / ${weekly.goal} ${t('training.thisWeek')}`
          }
          // ✓ means the weekly goal is met, not "logged today": some people
          // train twice a day, so "Įrašyti" stays until the goal is reached.
          accessory={weekly.goalMet ? doneBadge : <StartButton glowing={false} label={t('training.logShort')} />}
          isLast
        />
      )}
    </View>
  );
}
