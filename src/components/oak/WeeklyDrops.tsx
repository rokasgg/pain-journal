import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Burst } from '@/components/oak/Burst';

import { useTranslation } from '@/lib/i18n/useTranslation';

// The watering drop's colour, shared with the watering can's falling drops.
export const DROP_COLOR = '#6FA8C8';
export const DROP_PATH = 'M0 -4 C1.8 -1.6 3 0.4 3 2 A3 3 0 0 1 -3 2 C-3 0.4 -1.8 -1.6 0 -4 Z';

const DROP_HEIGHT = 28;
const DROP_GAP = 14;
// The path spans x -3…3, y -4…5; the viewBox adds a little room for the stroke.
const VIEW_BOX = { x: -3.5, y: -4.5, w: 7, h: 10 };
const DROP_WIDTH = (DROP_HEIGHT * VIEW_BOX.w) / VIEW_BOX.h;
const STROKE_PX = 1.5;
const STROKE_UNITS = (STROKE_PX * VIEW_BOX.h) / DROP_HEIGHT;
const OUTLINE_OPACITY = 0.3;
const SPARK_COLORS = [DROP_COLOR, '#BFE0EE', '#F6D98B'] as const;

function DropShape({ filled }: { filled: boolean }) {
  return (
    <Svg
      width={DROP_WIDTH}
      height={DROP_HEIGHT}
      viewBox={`${VIEW_BOX.x} ${VIEW_BOX.y} ${VIEW_BOX.w} ${VIEW_BOX.h}`}
    >
      {filled ? (
        <Path d={DROP_PATH} fill={DROP_COLOR} />
      ) : (
        <Path
          d={DROP_PATH}
          fill="none"
          stroke={DROP_COLOR}
          strokeWidth={STROKE_UNITS}
          strokeLinejoin="round"
          opacity={OUTLINE_OPACITY}
        />
      )}
    </Svg>
  );
}

// The newest drop appears on its own, already filled: `reveal` is a scale
// driven by the parent (0.6 → 1.15 → 1) and its opacity follows the scale, so
// it pops in with the halo and sparks around it. The rest of the row stays
// hidden until `rest` fades it in.
function NewestDrop({ reveal, burst }: { reveal: SharedValue<number>; burst?: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const scale = reveal.get();
    return { opacity: Math.min(1, Math.max(0, (scale - 0.6) / 0.4)), transform: [{ scale }] };
  });
  // A soft halo swells and fades behind the drop while sparks fly off it.
  const haloStyle = useAnimatedStyle(() => {
    const g = burst ? burst.get() : 0;
    return { opacity: 0.55 * (1 - g) * (g > 0 ? 1 : 0), transform: [{ scale: 0.6 + 2.4 * g }] };
  });
  return (
    <View style={{ width: DROP_WIDTH, height: DROP_HEIGHT }}>
      {burst && (
        <Animated.View
          pointerEvents="none"
          className="absolute rounded-full"
          style={[
            { backgroundColor: DROP_COLOR, width: DROP_HEIGHT * 0.7, height: DROP_HEIGHT * 0.7 },
            { left: (DROP_WIDTH - DROP_HEIGHT * 0.7) / 2, top: (DROP_HEIGHT - DROP_HEIGHT * 0.7) / 2 },
            haloStyle,
          ]}
        />
      )}
      <Animated.View className="absolute inset-0" style={style}>
        <DropShape filled />
      </Animated.View>
      {burst && <Burst progress={burst} count={8} radius={28} size={4} colors={SPARK_COLORS} />}
    </View>
  );
}

export interface WeeklyDropsProps {
  /** Training days this week. */
  done: number;
  /** The weekly goal: one drop per step. */
  goal: number;
  /**
   * When given, the newest done drop (index done − 1) starts as an outline
   * and fills as this scale value runs 0.6 → 1.15 → 1. Omit it for a static row.
   */
  reveal?: SharedValue<number>;
  /** 0 → 1 drives the halo and sparks around the newest drop (needs `reveal`). */
  burst?: SharedValue<number>;
  /** With `reveal`: opacity of every other drop (and the "+N"), 0 → 1. */
  rest?: SharedValue<number>;
}

// Wraps the non-newest drops so they can fade in after the newest one.
function RestItem({ rest, children }: { rest: SharedValue<number>; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: rest.get() }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

// This week's training against the goal: one drop per step, filled when done,
// an outline when not. Beyond the goal the row stays full and a small "+N"
// shows the extra days. Reusable on Home.
export function WeeklyDrops({ done, goal, reveal, burst, rest }: WeeklyDropsProps) {
  const { t } = useTranslation();
  const steps = Math.max(1, goal);
  const extra = Math.max(0, done - steps);
  const newest = reveal && done > 0 ? Math.min(done, steps) - 1 : -1;

  return (
    <View
      accessible
      accessibilityLabel={t('oakCelebration.dropsA11y', { done, goal })}
      className="flex-row flex-wrap items-center justify-center"
      style={{ gap: DROP_GAP }}
    >
      {Array.from({ length: steps }, (_, index) =>
        index === newest && reveal ? (
          <NewestDrop key={index} reveal={reveal} burst={burst} />
        ) : rest ? (
          <RestItem key={index} rest={rest}>
            <DropShape filled={index < done} />
          </RestItem>
        ) : (
          <DropShape key={index} filled={index < done} />
        ),
      )}
      {extra > 0 &&
        (() => {
          const label = <Text className="text-label font-semibold text-inkSecondary dark:text-gray">+{extra}</Text>;
          return rest ? <RestItem rest={rest}>{label}</RestItem> : label;
        })()}
    </View>
  );
}
