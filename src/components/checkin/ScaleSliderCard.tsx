import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, useColorScheme, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { InfoButton } from '@/components/ui/InfoButton';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { haptics } from '@/utils/haptics';

// The one rating slider (design: assets/possible-app-design/change of slider):
// Log Flare-up (pain) and the check-ins (pain, stiffness, range of motion,
// activity, sleep quality). A row of tiles 0–10 (pain starts at 1: "no pain" is
// the Yes/No question before it). Tiles up to the chosen one are filled with a
// gradient of one of two tones, the chosen tile gets a ring, and the rest stay
// grey. `pain` = more is worse (warm), `positive` = more is better (green).
// Title row: the question on the left, the readout (dot + "6 · moderate") on
// the right. Touch is handled by react-native-gesture-handler (not RN's JS
// responder): a pan that activates on horizontal movement and fails on vertical
// movement, so dragging never scrolls the form or drags a modal sheet, while a
// mostly-vertical swipe over it still scrolls. A tap gesture handles a plain
// press. `x` is relative to the row the detector wraps.

export type ScalePreset = 'pain' | 'stiffness' | 'rangeOfMotion' | 'activity' | 'sleep';

const MAX = 10;
const TILE_GAP = 4;
const TILE_HEIGHT = 44;
const EMPTY_LIGHT = '#EEF0ED';
const EMPTY_DARK = '#2C332F';
const EMPTY_TEXT_LIGHT = '#7C847E';
const EMPTY_TEXT_DARK = '#9AA39D';
const INK = '#1C211E';

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// `count` colours evenly spread between two stops.
function gradient(from: string, to: string, count: number): string[] {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return Array.from({ length: count }, (_, i) => {
    const channels = a.map((c, k) => Math.round(c + ((b[k] - c) * i) / (count - 1)));
    return `#${channels.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
  });
}

// WCAG-ish: pick white text on dark tiles, ink on light ones.
function textOn(hex: string): string {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? INK : '#FFFFFF';
}

// 11 colours, one per tile 0–10, so a tile keeps its colour whatever `min` is.
const TONES = {
  pain: gradient('#F7E3D3', '#D8784E', MAX + 1),
  positive: gradient('#E3EEE6', '#467F5B', MAX + 1),
};

interface PresetConfig {
  tone: keyof typeof TONES;
  // Lowest selectable tile. Pain starts at 1: "no pain" is the Yes/No gate.
  min: number;
  // Highest level of each of the five word buckets.
  wordLimits: [number, number, number, number, number];
  namespace: string;
}

const PRESETS: Record<ScalePreset, PresetConfig> = {
  pain: { tone: 'pain', min: 1, wordLimits: [2, 4, 6, 8, 10], namespace: 'checkin.scale.pain' },
  stiffness: { tone: 'pain', min: 0, wordLimits: [2, 5, 7, 9, 10], namespace: 'checkin.scale.stiffness' },
  // Higher range of motion, sleep and activity are better.
  rangeOfMotion: { tone: 'positive', min: 0, wordLimits: [2, 4, 6, 9, 10], namespace: 'checkin.scale.rangeOfMotion' },
  sleep: { tone: 'positive', min: 0, wordLimits: [2, 4, 6, 8, 10], namespace: 'checkin.scale.sleep' },
  activity: { tone: 'positive', min: 0, wordLimits: [2, 4, 6, 8, 10], namespace: 'checkin.scale.activity' },
};

export interface ScaleSliderCardProps {
  preset: ScalePreset;
  // The question, shown in the title row ("How strong is the pain?").
  title: string;
  // Optional (i) popover next to the title.
  info?: string;
  // null = not answered yet: the title row shows "Choose" and every tile is
  // grey until the first touch. It is never saved as a default.
  value: number | null;
  onChange: (value: number) => void;
  // Previous answer: a small dot under that tile.
  previous?: number | null;
  // "Last time: 6" under the value (already localised by the caller). Hidden
  // when there is no previous answer.
  hint?: string;
  // Overrides the preset's lowest tile (e.g. 0 for pain before/after a workout,
  // where "no pain" is a real answer).
  min?: number;
}

// Pan = drag (activates on horizontal movement, fails on vertical so scrolling and
// sheet-dismiss still work); Tap = a plain press. The latest handler is read through
// a ref inside the callbacks, so the gesture objects stay stable across renders.
function createSliderGesture(handlerRef: { current: (x: number) => void }) {
  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onUpdate((event) => handlerRef.current(event.x));
  const tap = Gesture.Tap()
    .runOnJS(true)
    .maxDistance(10)
    .onEnd((event, success) => {
      if (success) handlerRef.current(event.x);
    });
  return Gesture.Race(pan, tap);
}

function useSliderGesture(onX: (x: number) => void) {
  const handlerRef = useRef(onX);
  useEffect(() => {
    handlerRef.current = onX;
  });
  // The ref is only read inside the gesture callbacks (touch events), never during render.
  // eslint-disable-next-line react-hooks/refs
  return useMemo(() => createSliderGesture(handlerRef), []);
}

export function ScaleSliderCard({ preset, title, info, value, onChange, previous = null, hint, min: minOverride }: ScaleSliderCardProps) {
  const { t } = useTranslation();
  const dark = useColorScheme() === 'dark';
  const config = PRESETS[preset];
  const min = minOverride ?? config.min;
  const tiles = Array.from({ length: MAX - min + 1 }, (_, i) => min + i);
  const tone = TONES[config.tone];
  const [width, setWidth] = useState(0);
  const shown = value === null ? null : Math.min(MAX, Math.max(min, value));
  const word =
    shown === null ? '' : t(`${config.namespace}.w${config.wordLimits.findIndex((limit) => shown <= limit) + 1}`);
  const previousLevel = previous == null ? null : Math.min(MAX, Math.max(min, previous));
  const ringGap = dark ? '#1C2420' : '#FFFFFF';

  // Several move events can arrive before React re-renders, so the last value
  // that was committed lives in a ref: haptics fire only when the tile changes.
  const lastRef = useRef<number | null>(value);
  useEffect(() => {
    lastRef.current = value;
  }, [value]);

  const commit = (next: number) => {
    if (next === lastRef.current) return;
    lastRef.current = next;
    haptics.tick();
    onChange(next);
  };

  const setFromX = (x: number) => {
    if (width <= 0) return;
    const cell = (width + TILE_GAP) / tiles.length;
    const index = Math.min(tiles.length - 1, Math.max(0, Math.floor(x / cell)));
    commit(tiles[index]);
  };

  const gesture = useSliderGesture(setFromX);

  const step = (delta: number) => commit(Math.min(MAX, Math.max(min, (value ?? min - delta) + delta)));

  return (
    <View className="gap-2">
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <View className="flex-shrink flex-row items-baseline gap-2">
          <Text className="flex-shrink text-section text-ink dark:text-white">{title}</Text>
          {info && <InfoButton title={title} message={info} />}
        </View>
        <View className="ml-auto items-end">
          {shown === null ? (
            <Text className="text-label font-semibold text-inkSecondary dark:text-gray">{t('checkin.choose')}</Text>
          ) : (
            <View className="flex-row items-center gap-1.5">
              <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tone[shown] }} />
              <Text
                className="text-label font-semibold text-ink dark:text-white"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {`${shown} · ${word}`}
              </Text>
            </View>
          )}
          {hint && previousLevel !== null && (
            <Text className="text-caption text-inkSecondary dark:text-gray">{hint}</Text>
          )}
        </View>
      </View>

      <View className="gap-2 rounded-[20px] bg-surface px-3 pb-2.5 pt-3.5 dark:bg-surfaceDark">
        <GestureDetector gesture={gesture}>
          <View
            onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={title}
            accessibilityValue={
              shown === null
                ? { min, max: MAX, text: t('common.notAnswered') }
                : { min, max: MAX, now: shown, text: `${shown}, ${word}` }
            }
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(event) => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
            className="flex-row"
            style={{ gap: TILE_GAP, paddingVertical: 4 }}
          >
            {tiles.map((level) => {
              const filled = shown !== null && level <= shown;
              const selected = level === shown;
              const fill = filled ? tone[level] : dark ? EMPTY_DARK : EMPTY_LIGHT;
              return (
                // State is applied through `style` only (NativeWind remount gotcha).
                <View
                  key={level}
                  pointerEvents="none"
                  className="flex-1 items-center justify-center rounded-[10px]"
                  style={{
                    height: TILE_HEIGHT,
                    backgroundColor: fill,
                    transform: [{ scale: selected ? 1.06 : 1 }],
                    boxShadow: selected ? `0 0 0 2px ${ringGap}, 0 0 0 4px ${tone[level]}` : undefined,
                    zIndex: selected ? 1 : 0,
                  }}
                >
                  <Text
                    className="text-label"
                    style={{
                      color: filled ? textOn(tone[level]) : dark ? EMPTY_TEXT_DARK : EMPTY_TEXT_LIGHT,
                      fontWeight: selected ? '700' : '500',
                    }}
                  >
                    {level}
                  </Text>
                  {previousLevel === level && !selected && (
                    <View
                      className="absolute bottom-1 h-1.5 w-1.5 rounded-full bg-inkSecondary"
                      style={{ opacity: 0.8 }}
                    />
                  )}
                </View>
              );
            })}
          </View>
        </GestureDetector>

        <View className="flex-row justify-between px-0.5">
          <Text className="text-caption text-inkSecondary dark:text-gray">{t(`${config.namespace}.min`)}</Text>
          <Text className="text-caption text-inkSecondary dark:text-gray">{t(`${config.namespace}.max`)}</Text>
        </View>
      </View>
    </View>
  );
}
