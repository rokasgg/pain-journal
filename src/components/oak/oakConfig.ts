import { OAK_STAGE_NAME_KEYS, type OakStage } from '@/lib/oak';

// Per-stage geometry for the animated oak (stages/Oak*.tsx). There is ONE
// oak: its stage comes from logged check-in days (getOakStage in lib/oak.ts).
// The check-in moment (CheckinSkyScene) and the training moment
// (WateringCelebration) both draw that same stage; training never changes it.

export type OakStageKey = 'seed' | 'sprout' | 'sapling' | 'young' | 'mighty';
export type OakReaction = 'wiggle' | 'perk' | 'sway' | 'swayAcorns';

export interface OakSoil {
  cx: number;
  cy: number;
  rx: number;
}

export interface OakPoint {
  x: number;
  y: number;
}

/** Where the watering can sits and where its drops fall, in the 150×160 watering canvas. */
export interface OakWateringLayout {
  can: OakPoint;
  dropFrom: OakPoint;
  dropTo: OakPoint;
}

export interface OakStageConfig {
  stage: OakStage;
  key: OakStageKey;
  nameKey: string;
  soil: OakSoil;
  /** The visual centre of the leaves/canopy: where the sun's glow and the fireflies aim. */
  crown: OakPoint;
  reaction: OakReaction;
  water: OakWateringLayout;
}

// Small stages: the can sits up and to the right; drops fall straight down
// onto the soil. Young/Mighty: the canopy is wide, so the can sits lower and
// further right and the drops land on the right edge of the soil.
const WATER_SMALL: OakWateringLayout = {
  can: { x: 100, y: 58 },
  dropFrom: { x: 77, y: 62 },
  dropTo: { x: 77, y: 143 },
};
const WATER_YOUNG: OakWateringLayout = {
  can: { x: 122, y: 96 },
  dropFrom: { x: 98, y: 101 },
  dropTo: { x: 86, y: 145 },
};
const WATER_MIGHTY: OakWateringLayout = {
  can: { x: 122, y: 96 },
  dropFrom: { x: 98, y: 101 },
  dropTo: { x: 90, y: 146.5 },
};

export const OAK_STAGES: Record<OakStage, OakStageConfig> = {
  1: {
    stage: 1,
    key: 'seed',
    nameKey: OAK_STAGE_NAME_KEYS[1],
    soil: { cx: 60, cy: 145, rx: 24 },
    crown: { x: 60, y: 136 },
    reaction: 'wiggle',
    water: WATER_SMALL,
  },
  2: {
    stage: 2,
    key: 'sprout',
    nameKey: OAK_STAGE_NAME_KEYS[2],
    soil: { cx: 60, cy: 145, rx: 24 },
    crown: { x: 60, y: 112 },
    reaction: 'perk',
    water: WATER_SMALL,
  },
  3: {
    stage: 3,
    key: 'sapling',
    nameKey: OAK_STAGE_NAME_KEYS[3],
    soil: { cx: 60, cy: 145, rx: 24 },
    crown: { x: 62, y: 98 },
    reaction: 'perk',
    water: WATER_SMALL,
  },
  4: {
    stage: 4,
    key: 'young',
    nameKey: OAK_STAGE_NAME_KEYS[4],
    soil: { cx: 60, cy: 146, rx: 28 },
    crown: { x: 60, y: 64 },
    reaction: 'sway',
    water: WATER_YOUNG,
  },
  5: {
    stage: 5,
    key: 'mighty',
    nameKey: OAK_STAGE_NAME_KEYS[5],
    soil: { cx: 60, cy: 147.5, rx: 38 },
    crown: { x: 60, y: 56 },
    reaction: 'swayAcorns',
    water: WATER_MIGHTY,
  },
};

export const OAK_STAGE_LIST: readonly OakStage[] = [1, 2, 3, 4, 5];

/** Shown while the real stage is still loading; it only affects the art. */
export const FALLBACK_OAK_STAGE: OakStage = 3;

export interface TrainingCelebration {
  /** The one oak's current stage (from check-in days), or null while loading. */
  stage: OakStage | null;
  /** Training days this week after this workout; null hides the weekly card. */
  sessions: number | null;
  goal: number;
  /** True when this workout added a training day (its drop pops in). */
  counted: boolean;
  /** True when this very workout is the one that reached the weekly goal (grows a new acorn). */
  goalReached: boolean;
  /** Acorns collected after this workout (one per week that met the goal); null while loading. */
  acorns: number | null;
  /** Pain before/after, only when it went down (never shown for equal or higher). */
  painDrop: { before: number; after: number } | null;
}

/**
 * What the watering moment shows after a workout. `weekCountBefore` is this
 * week's training days captured before the save (null if not loaded). A
 * second workout on the same day adds no new day.
 */
export function buildTrainingCelebration(input: {
  stage: OakStage | null;
  weekCountBefore: number | null;
  goal: number;
  wateredToday: boolean;
  painBefore?: number | null;
  painAfter?: number | null;
  /** Acorns collected before this workout (null if not loaded). */
  acornsBefore?: number | null;
}): TrainingCelebration {
  const counted = !input.wateredToday;
  const sessions = input.weekCountBefore === null ? null : input.weekCountBefore + (counted ? 1 : 0);
  const goal = Math.max(1, input.goal);
  // Only the workout that crosses the line grows the acorn (one per week);
  // later ones that week are plain waterings.
  const goalReached = sessions !== null && input.weekCountBefore !== null && input.weekCountBefore < goal && sessions >= goal;
  const { painBefore, painAfter } = input;
  const painDrop =
    painBefore != null && painAfter != null && painAfter < painBefore ? { before: painBefore, after: painAfter } : null;
  const acorns = input.acornsBefore == null ? null : input.acornsBefore + (goalReached ? 1 : 0);
  return { stage: input.stage, sessions, goal, counted, goalReached, acorns, painDrop };
}

/**
 * Where the new weekly acorn appears on the tree before it falls, as a
 * percentage of the watering canvas (the tree image box). Tweak freely: x/y
 * are the acorn's nut centre. It then drops to the ground beside the trunk
 * (see `acornLanding`). Mighty's spot is on a free part of its canopy; the
 * other stages are read off their art and not yet checked on a device.
 */
export const NEW_ACORN_SPOTS: Record<OakStage, { x: number; y: number }> = {
  1: { x: 52, y: 85 },
  2: { x: 47, y: 74 },
  3: { x: 47, y: 62 },
  4: { x: 47, y: 36 },
  5: { x: 62, y: 34 },
};

/** Where the fallen acorn rests, in watering-canvas units: on the ground, right of the trunk. */
export function acornLanding(stage: OakStage): OakPoint {
  const { cx, cy, rx } = OAK_STAGES[stage].soil;
  return { x: cx + rx * 0.72, y: cy + 3 };
}
