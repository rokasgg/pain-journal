import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { ACORN_CAP_CENTER, AcornGlyph, AcornShape } from '@/components/oak/AcornGlyph';
import { AnimatedG, gMatrixProps, pivotMatrix, useOakAnimValues } from '@/components/oak/oakAnim';
import { acornLanding, NEW_ACORN_SPOTS, OAK_STAGES, type OakPoint, type OakWateringLayout } from '@/components/oak/oakConfig';
import { settle, startIdle, startReaction, startSettledLoops, timing } from '@/components/oak/oakTimeline';
import { OAK_STAGE_COMPONENTS } from '@/components/oak/stages';
import { DROP_COLOR, DROP_PATH, WeeklyDrops } from '@/components/oak/WeeklyDrops';
import { useTranslation } from '@/lib/i18n/useTranslation';
import type { OakStage } from '@/lib/oak';
import { haptics } from '@/utils/haptics';

// The only new colours: the soft-blue watering can, and the acorn's glow.
const CAN_BODY = '#8AB0C4';
const CAN_RIM = '#5E8AA0';
const ACORN_GLOW = '#F6D98B';

const CANVAS_WIDTH = 150;
const CANVAS_HEIGHT = 160;
const WET_PEAK = 0.85;
const WET_REST = 0.45;

// Timeline, ms from start. The watering part is unchanged (the can is gone at
// 2100). Then, after a short pause, the newest weekly drop bursts in on its
// own and the rest of the row fills in. A goal-reaching workout then gives
// the tree a breath and an acorn appears on it and falls to the ground, before
// the text; any other one goes straight to the text.
const T = {
  canIn: 100,
  canInDuration: 360,
  tilt: 460,
  tiltDuration: 280,
  drops: [750, 920, 1080, 1240, 1400],
  dropDuration: 550,
  splashes: [1250, 1600, 1900],
  splashDuration: 450,
  wet: 1200,
  reaction: 1750,
  squash: 1850,
  canOut: 1850,
  canOutDuration: 250,
  // After a little pause the row fills in (the earlier drops), then the newest
  // drop bursts in last.
  rest: 2500,
  fill: 2950,
  restDuration: 350,
  burstDuration: 800,
  breathDuration: 600,
  acornAppearDuration: 300,
  fallDuration: 450,
  glowDuration: 900,
  textStagger: 150,
  textPlain: 3500,
  continuePlain: 3950,
  // Goal reached: the acorn comes first (breath, appears, hangs, falls, lands),
  // then the drops fill in and the newest bursts, then the text.
  goal: {
    breath: 2500,
    acorn: 3000,
    fall: 3450,
    land: 3900,
    rest: 4300,
    fill: 4750,
    text: 5150,
    end: 5950,
  },
} as const;

const EASE_OUT = Easing.out(Easing.cubic);

function WateringCan({
  layout,
  slide,
  tilt,
}: {
  layout: OakWateringLayout;
  slide: SharedValue<number>;
  tilt: SharedValue<number>;
}) {
  // slide: 0 = off to the upper right (+40, −24) and invisible, 1 = in place.
  const props = useAnimatedProps(() => {
    const s = slide.get();
    return gMatrixProps(
      pivotMatrix(0, 0, tilt.get(), 1, 1, layout.can.x + 40 * (1 - s), layout.can.y - 24 * (1 - s)),
      s,
    );
  });

  // Drawn around its own centre (0,0), which is also the tilt pivot. Tilted
  // −35°, the spout's tip lands near layout.dropFrom.
  return (
    <AnimatedG animatedProps={props}>
      <Path d="M11 -6 C19.5 -6 19.5 6 11 6" stroke={CAN_RIM} strokeWidth={2.6} fill="none" strokeLinecap="round" />
      <Path d="M-10 1 L-23 -8.5 L-21.5 -11 L-8 -4 Z" fill={CAN_RIM} />
      <Ellipse cx={-23} cy={-10} rx={2.4} ry={1.5} fill={CAN_RIM} transform="rotate(-35 -23 -10)" />
      <Rect x={-12} y={-9} width={24} height={18} rx={5} fill={CAN_BODY} />
      <Rect x={-13} y={-11} width={26} height={4} rx={2} fill={CAN_RIM} />
    </AnimatedG>
  );
}

function Drop({ progress, from, to }: { progress: SharedValue<number>; from: OakPoint; to: OakPoint }) {
  const props = useAnimatedProps(() => {
    const p = progress.get();
    return gMatrixProps(
      [1, 0, 0, 1, from.x + (to.x - from.x) * p, from.y + (to.y - from.y) * p],
      p > 0 && p < 1 ? 1 : 0,
    );
  });
  return (
    <AnimatedG animatedProps={props}>
      <Path d={DROP_PATH} fill={DROP_COLOR} />
    </AnimatedG>
  );
}

function SplashRing({ progress, at }: { progress: SharedValue<number>; at: OakPoint }) {
  const props = useAnimatedProps(() => {
    const p = progress.get();
    const scale = 0.2 + 1.4 * p;
    return gMatrixProps(pivotMatrix(0, 0, 0, scale, scale, at.x, at.y), p > 0 ? 1 - p : 0);
  });
  return (
    <AnimatedG animatedProps={props}>
      <Ellipse cx={0} cy={0} rx={6} ry={2} stroke={DROP_COLOR} strokeWidth={1.2} fill="none" />
    </AnimatedG>
  );
}

function useRiseStyle(value: SharedValue<number>) {
  return useAnimatedStyle(() => ({
    opacity: value.get(),
    transform: [{ translateY: 14 * (1 - value.get()) }],
  }));
}

// The new weekly acorn. It appears on the tree at NEW_ACORN_SPOTS (percent of
// the tree image), hangs a moment, then falls to the ground beside the trunk
// (a small arc, a bounce, a warm glow where it lands) and stays there. It is
// drawn inside the tree's own <Svg>, with the same mechanism as the can and the
// oak's acorns: an AnimatedG driven by a matrix. It only moves while the tree
// is still (the idle sway starts after the moment ends), and once it has
// landed it rests on the ground, which never moves.
function NewAcorn({
  stage,
  scale,
  opacity,
  fallX,
  fallY,
  bounce,
  glow,
}: {
  stage: OakStage;
  scale: SharedValue<number>;
  opacity: SharedValue<number>;
  fallX: SharedValue<number>;
  fallY: SharedValue<number>;
  /** Extra lift in canvas units (negative = up) for the bounce on landing. */
  bounce: SharedValue<number>;
  glow: SharedValue<number>;
}) {
  const spot = NEW_ACORN_SPOTS[stage];
  const sx = (spot.x / 100) * CANVAS_WIDTH;
  const sy = (spot.y / 100) * CANVAS_HEIGHT;
  const land = acornLanding(stage);

  const acornProps = useAnimatedProps(() => {
    const size = scale.get();
    const x = sx + (land.x - sx) * fallX.get();
    const y = sy + (land.y - sy) * fallY.get() + bounce.get();
    // It tips over a little as it falls and rests on its side.
    return gMatrixProps(
      pivotMatrix(ACORN_CAP_CENTER.x, ACORN_CAP_CENTER.y, -50 * fallX.get(), size, size, x, y),
      opacity.get(),
    );
  });
  // Where it lands: 0 → 0.8 → 0 while it swells from 0.3 to 1.6.
  const glowProps = useAnimatedProps(() => {
    const g = glow.get();
    const alpha = g <= 0 ? 0 : g < 0.3 ? (g / 0.3) * 0.8 : 0.8 * (1 - (g - 0.3) / 0.7);
    const size = 0.3 + 1.3 * g;
    return gMatrixProps(pivotMatrix(0, 0, 0, size, size, land.x, land.y), alpha);
  });

  return (
    <>
      <AnimatedG animatedProps={glowProps}>
        <Circle cx={0} cy={0} r={9} fill={ACORN_GLOW} />
      </AnimatedG>
      <AnimatedG animatedProps={acornProps}>
        <AcornShape />
      </AnimatedG>
    </>
  );
}

export interface WateringCelebrationProps {
  /** The one oak's stage (from check-in days). Watering never changes it. */
  stage: OakStage;
  /** Training days this week after this workout; null hides the drops. */
  sessions: number | null;
  /** The weekly training goal (profiles.weekly_training_goal). */
  goal: number;
  /** True when this workout added a training day (its drop fills in). */
  counted: boolean;
  /** This workout reached the weekly goal: grows the new acorn. */
  goalReached?: boolean;
  /** Acorns collected after this workout, for the pill; null hides the pill. */
  acorns?: number | null;
  /** Pain before/after, only when it dropped: one warm line under the title. */
  painDrop?: { before: number; after: number } | null;
  onDone: () => void;
}

// After a logged workout: the can tips in, five drops water the soil, the
// oak reacts. Then, once the can has gone, this week's newest drop fills; a
// workout that reaches the weekly goal also gives the tree a breath and grows
// a new acorn, before the text fades in. The oak's stage comes from check-in
// days, so watering never grows it. Everything animates on the UI thread; the
// only JS work is the haptic timers and one `done` flag. Tap anywhere to skip.
export function WateringCelebration({
  stage: oakStage,
  sessions,
  goal,
  counted,
  goalReached = false,
  acorns = null,
  painDrop = null,
  onDone,
}: WateringCelebrationProps) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const stage = OAK_STAGES[oakStage];
  const Stage = OAK_STAGE_COMPONENTS[oakStage];
  const layout = stage.water;

  const anim = useOakAnimValues();
  const canSlide = useSharedValue(0);
  const canTilt = useSharedValue(0);
  const drop0 = useSharedValue(0);
  const drop1 = useSharedValue(0);
  const drop2 = useSharedValue(0);
  const drop3 = useSharedValue(0);
  const drop4 = useSharedValue(0);
  const splash0 = useSharedValue(0);
  const splash1 = useSharedValue(0);
  const splash2 = useSharedValue(0);
  const titleIn = useSharedValue(0);
  const subtitleIn = useSharedValue(0);
  const pillIn = useSharedValue(0);
  const continueIn = useSharedValue(0);
  const restIn = useSharedValue(0);
  const reveal = useSharedValue(0.6);
  const burst = useSharedValue(0);
  const breath = useSharedValue(1);
  const acornScale = useSharedValue(0);
  const acornOpacity = useSharedValue(1);
  const acornGlow = useSharedValue(0);
  const fallX = useSharedValue(0);
  const fallY = useSharedValue(0);
  const acornBounce = useSharedValue(0);
  const drops = [drop0, drop1, drop2, drop3, drop4];
  const splashes = [splash0, splash1, splash2];

  const [done, setDone] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const finishedRef = useRef(false);

  const titleStyle = useRiseStyle(titleIn);
  const subtitleStyle = useRiseStyle(subtitleIn);
  const pillStyle = useRiseStyle(pillIn);
  const continueStyle = useAnimatedStyle(() => ({ opacity: continueIn.get() }));
  const breathStyle = useAnimatedStyle(() => ({ transform: [{ scale: breath.get() }] }));

  // The newest drop only animates when this workout added a day.
  const animateNewest = counted && sessions !== null && sessions > 0;
  // When each post-watering step starts. The acorn comes before the drops.
  const at = goalReached
    ? T.goal
    : { rest: T.rest, fill: T.fill, breath: 0, acorn: 0, fall: 0, land: 0, text: T.textPlain, end: T.continuePlain };
  const textAt = at.text;

  // Jump every value to its end state. Used by tap-to-skip, and straight away
  // under Reduce Motion.
  const finish = (withLoops: boolean) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    settle(anim, WET_REST);
    canSlide.set(0);
    canTilt.set(0);
    [...drops, ...splashes].forEach((value) => value.set(1));
    [titleIn, subtitleIn, pillIn, continueIn].forEach((value) => value.set(1));
    restIn.set(1);
    reveal.set(1);
    burst.set(1);
    breath.set(1);
    acornScale.set(1);
    acornOpacity.set(1);
    acornGlow.set(0);
    fallX.set(1);
    fallY.set(1);
    acornBounce.set(0);
    if (withLoops) startSettledLoops(anim, stage.reaction);
    setDone(true);
  };

  useEffect(() => {
    if (reduceMotion) {
      // No breath, glow or spring: the end state, with the acorn and the text
      // fading in.
      finish(false);
      restIn.set(0);
      restIn.set(timing(1, 300));
      [titleIn, subtitleIn, pillIn].forEach((value, index) => {
        value.set(0);
        value.set(withDelay(150 * index, timing(1, 300)));
      });
      acornOpacity.set(0);
      acornOpacity.set(timing(1, 300));
      return;
    }

    canSlide.set(
      withDelay(
        T.canIn,
        withSequence(
          timing(1, T.canInDuration, EASE_OUT),
          withDelay(T.canOut - T.canIn - T.canInDuration, timing(0, T.canOutDuration)),
        ),
      ),
    );
    canTilt.set(
      withDelay(
        T.tilt,
        withSequence(
          timing(-35, T.tiltDuration),
          withDelay(T.canOut - T.tilt - T.tiltDuration, timing(0, T.canOutDuration)),
        ),
      ),
    );
    drops.forEach((value, index) =>
      value.set(withDelay(T.drops[index], timing(1, T.dropDuration, Easing.in(Easing.quad)))),
    );
    splashes.forEach((value, index) => value.set(withDelay(T.splashes[index], timing(1, T.splashDuration, EASE_OUT))));
    anim.soilWet.set(
      withDelay(T.wet, withSequence(timing(WET_PEAK, 500), timing(WET_PEAK, 300), timing(WET_REST, 1600))),
    );
    startReaction(anim, stage.reaction, T.reaction);
    anim.bodyScaleX.set(withDelay(T.squash, withSequence(timing(1.05, 150), timing(0.97, 200), timing(1, 250))));
    anim.bodyScaleY.set(withDelay(T.squash, withSequence(timing(0.95, 150), timing(1.05, 200), timing(1, 250))));

    // After a short pause the row fills in (earlier drops and outlines); then
    // the newest drop pops in last (scale 0.6 → 1.15 → 1) with a halo and sparks.
    restIn.set(withDelay(at.rest, timing(1, T.restDuration, EASE_OUT)));
    if (animateNewest) {
      reveal.set(
        withDelay(at.fill, withSequence(timing(1.15, 150, EASE_OUT), withSpring(1, { damping: 10, stiffness: 260 }))),
      );
      burst.set(withDelay(at.fill, timing(1, T.burstDuration, EASE_OUT)));
    } else {
      reveal.set(1);
      restIn.set(withDelay(at.rest, timing(1, T.restDuration, EASE_OUT)));
    }

    if (goalReached) {
      // A gentle breath, then the acorn appears on the tree (scale 0 → 1.2 → 1
      // from its cap), hangs a moment and falls to the ground in an arc, bounces
      // once and glows where it lands.
      breath.set(
        withDelay(at.breath, withSequence(timing(1.03, T.breathDuration / 2), timing(1, T.breathDuration / 2))),
      );
      acornScale.set(
        withDelay(
          at.acorn,
          withSequence(timing(1.2, T.acornAppearDuration, EASE_OUT), withSpring(1, { damping: 8, stiffness: 220 })),
        ),
      );
      fallX.set(withDelay(at.fall, timing(1, T.fallDuration, Easing.out(Easing.quad))));
      fallY.set(withDelay(at.fall, timing(1, T.fallDuration, Easing.in(Easing.quad))));
      acornBounce.set(withDelay(at.land, withSequence(timing(-3, 110, EASE_OUT), timing(0, 110, Easing.in(Easing.quad)))));
      acornGlow.set(withDelay(at.land, timing(1, T.glowDuration, EASE_OUT)));
    }

    titleIn.set(withDelay(textAt, timing(1, 400, EASE_OUT)));
    subtitleIn.set(withDelay(textAt + T.textStagger, timing(1, 400, EASE_OUT)));
    pillIn.set(withDelay(textAt + 2 * T.textStagger, timing(1, 400, EASE_OUT)));
    const end = at.end;
    continueIn.set(withDelay(end, timing(1, 250)));
    startIdle(anim, end);

    timers.current = [
      ...T.drops.map((at) => setTimeout(() => haptics.waterDrop(), at + T.dropDuration)),
      ...(animateNewest ? [setTimeout(() => haptics.waterDrop(), at.fill)] : []),
      ...(goalReached ? [setTimeout(() => haptics.success(), at.land)] : []),
      setTimeout(() => {
        finishedRef.current = true;
        setDone(true);
      }, end),
    ];
    return () => timers.current.forEach(clearTimeout);
    // Mounted fresh per celebration; the sequence runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePress = () => (done ? onDone() : finish(true));

  const svgWidth = Math.min(width - 48, goalReached ? 230 : 300);
  const svgHeight = (svgWidth * CANVAS_HEIGHT) / CANVAS_WIDTH;
  const stageName = t(stage.nameKey);

  let title = t('oakCelebration.watered');
  let subtitle: string;
  if (goalReached && sessions !== null) {
    title = t('oakCelebration.goalReachedTitle');
    subtitle = t('oakCelebration.goalReachedBody', { count: sessions, total: goal });
  } else if (sessions !== null && sessions > goal) {
    subtitle = t('oakCelebration.aboveGoal', { count: sessions, total: goal });
  } else if (!counted) {
    subtitle = t('oakCelebration.alreadyWatered');
  } else if (sessions === null) {
    subtitle = t('oakCelebration.wateredBody', { stage: stageName });
  } else {
    subtitle = t('oakCelebration.moreToGoal', { count: Math.max(0, goal - sessions) });
  }
  const pillText =
    goalReached && acorns !== null
      ? t(acorns === 1 ? 'oakCelebration.acornsCollectedOne' : 'oakCelebration.acornsCollected', { count: acorns })
      : null;

  return (
    <Pressable
      onPress={handlePress}
      accessibilityLabel={title}
      accessibilityHint={done ? undefined : t('oakCelebration.tapToSkip')}
      className="flex-1 items-center justify-between px-6"
    >
      <View className="w-full flex-1 items-center justify-center">
        {/* The tree breathes as one piece with the acorn that grows on it. */}
        <Animated.View style={[{ width: svgWidth, height: svgHeight, transformOrigin: '50% 100%' }, breathStyle]}>
          <Svg width={svgWidth} height={svgHeight} viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}>
            <Stage anim={anim} />
            {goalReached && (
              <NewAcorn
                stage={oakStage}
                scale={acornScale}
                opacity={acornOpacity}
                fallX={fallX}
                fallY={fallY}
                bounce={acornBounce}
                glow={acornGlow}
              />
            )}
            {!reduceMotion && (
              <>
                {splashes.map((value, index) => (
                  <SplashRing key={index} progress={value} at={layout.dropTo} />
                ))}
                {drops.map((value, index) => (
                  <Drop key={index} progress={value} from={layout.dropFrom} to={layout.dropTo} />
                ))}
                <WateringCan layout={layout} slide={canSlide} tilt={canTilt} />
              </>
            )}
          </Svg>
        </Animated.View>

        {sessions !== null && (
          <View style={{ marginTop: 20 }}>
            <WeeklyDrops
              done={sessions}
              goal={goal}
              reveal={animateNewest ? reveal : undefined}
              burst={animateNewest ? burst : undefined}
              rest={restIn}
            />
          </View>
        )}

        <View className="mt-6 items-center gap-2">
          <Animated.View style={titleStyle}>
            <Text className="text-center text-[28px] font-bold text-black dark:text-white">{title}</Text>
          </Animated.View>
          <Animated.View style={subtitleStyle}>
            <Text className="text-center text-body text-inkSecondary dark:text-gray">{subtitle}</Text>
          </Animated.View>
          {painDrop && (
            <Animated.View style={subtitleStyle}>
              <Text className="text-center text-label text-accent dark:text-primaryDark">
                {t('oakCelebration.painDrop', { before: painDrop.before, after: painDrop.after })}
              </Text>
            </Animated.View>
          )}
          {pillText && (
            <Animated.View
              style={pillStyle}
              className="mt-1 flex-row items-center gap-2 rounded-full bg-[#F3EBDD] px-3.5 py-2 dark:bg-[#2A2117]"
            >
              <AcornGlyph height={16} />
              <Text className="text-label font-semibold text-[#6A4A33] dark:text-[#E3C7A6]">{pillText}</Text>
            </Animated.View>
          )}
        </View>
      </View>

      <Animated.View style={continueStyle} className="w-full" pointerEvents={done ? 'auto' : 'none'}>
        <Pressable
          onPress={onDone}
          accessibilityRole="button"
          className="h-14 items-center justify-center rounded-[18px] bg-primary active:opacity-90 dark:bg-primaryDark"
        >
          <Text className="text-nav text-white">{t('celebration.continue')}</Text>
        </Pressable>
      </Animated.View>
    </Pressable>
  );
}
