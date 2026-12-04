import { PAIN_AREA_LABEL_KEYS } from '@/constants/symptoms';
import type { BodyArea } from '@/lib/exerciseBodyArea';
import type { FlareUpStatus } from '@/types/database.types';

export const FLARE_UP_STATUS_OPTIONS: {
  value: FlareUpStatus;
  labelKey: string;
  activeClassName: string;
  activeTextClassName: string;
}[] = [
  {
    value: 'resolved',
    labelKey: 'flareUp.statusResolved',
    activeClassName: 'bg-primary dark:bg-primaryDark',
    activeTextClassName: 'text-white',
  },
  {
    value: 'ongoing',
    labelKey: 'flareUp.statusOngoing',
    activeClassName: 'bg-amber-600 dark:bg-amber-500',
    activeTextClassName: 'text-white',
  },
];

// "Kur skauda?": the grid tiles, ordered by how often neck patients pick
// them. Values are stable English identifiers stored verbatim in
// flare_ups.pain_areas / checkins.symptoms.pain_areas. `bodyArea` picks the
// icon from assets/body; Arm and Head have no art yet, so they use an Ionicon.
export interface AreaTile {
  value: string;
  bodyArea: BodyArea | null;
  fallbackIcon?: 'hand-left-outline' | 'person-circle-outline';
}

export const FLARE_AREA_TILES: readonly AreaTile[] = [
  { value: 'Neck', bodyArea: 'neck' },
  { value: 'Between shoulder blades', bodyArea: 'shoulder_blades' },
  { value: 'Trapezius', bodyArea: 'trapezius' },
  { value: 'Shoulders', bodyArea: 'shoulders' },
  { value: 'Lower back', bodyArea: 'lower_back' },
  { value: 'Chest', bodyArea: 'chest' },
  { value: 'Hip', bodyArea: 'hip' },
  { value: 'Glutes', bodyArea: 'glutes' },
  { value: 'Quads', bodyArea: 'quads' },
  { value: 'Knee', bodyArea: 'knee' },
  { value: 'Shin', bodyArea: 'shin' },
  { value: 'Foot', bodyArea: 'foot' },
  { value: 'Arm', bodyArea: null, fallbackIcon: 'hand-left-outline' },
  { value: 'Head', bodyArea: null, fallbackIcon: 'person-circle-outline' },
];

export const FLARE_AREA_OPTIONS: readonly string[] = FLARE_AREA_TILES.map((tile) => tile.value);

// Labels for every value ever saved: the tiles above plus older ones ("Upper
// back", "Left arm", "Leg"…) so old entries still read properly.
export const FLARE_AREA_LABEL_KEYS: Record<string, string> = {
  Neck: 'flareUp.areas.neck',
  'Between shoulder blades': 'flareUp.areas.betweenBlades',
  Trapezius: 'training.bodyAreas.trapezius',
  Shoulders: 'flareUp.areas.shoulders',
  'Lower back': 'flareUp.areas.lowerBack',
  Chest: 'training.bodyAreas.chest',
  Hip: 'flareUp.areas.hip',
  Glutes: 'training.bodyAreas.glutes',
  Quads: 'training.bodyAreas.quads',
  Knee: 'training.bodyAreas.knee',
  Shin: 'training.bodyAreas.shin',
  Foot: 'training.bodyAreas.foot',
  Arm: 'painAreas.arm',
  Head: 'flareUp.areas.head',
  // Older values, no longer offered.
  'Upper back': 'flareUp.areas.upperBack',
  'Left arm': 'flareUp.areas.leftArm',
  'Right arm': 'flareUp.areas.rightArm',
  Leg: 'flareUp.areas.leg',
};

// Left/right is optional on any tile. A side is a prefix on the stored value
// ("Left Shoulders"); "both" is just the plain value. Values that are already
// a known label (including the old "Left arm") are never split.
export type AreaSide = 'left' | 'right';

export function splitAreaSide(value: string): { base: string; side: AreaSide | null } {
  if (FLARE_AREA_LABEL_KEYS[value] || PAIN_AREA_LABEL_KEYS[value]) return { base: value, side: null };
  if (value.startsWith('Left ')) return { base: value.slice(5), side: 'left' };
  if (value.startsWith('Right ')) return { base: value.slice(6), side: 'right' };
  return { base: value, side: null };
}

export function withAreaSide(base: string, side: AreaSide | null): string {
  if (!side) return base;
  return `${side === 'left' ? 'Left' : 'Right'} ${base}`;
}

// "Shoulders (left)"; unknown values (typed text) are shown as they are.
export function areaLabel(value: string, t: (key: string) => string): string {
  const { base, side } = splitAreaSide(value);
  const key = FLARE_AREA_LABEL_KEYS[base] ?? PAIN_AREA_LABEL_KEYS[base];
  const label = key ? t(key) : base;
  if (!side) return label;
  return `${label} (${t(side === 'left' ? 'flareUp.sideLeft' : 'flareUp.sideRight').toLowerCase()})`;
}

// "Kiti simptomai" — optional. The first two are the ones that need a
// clinician's eye (the form shows a warning banner when either is picked).
export const FLARE_SYMPTOM_OPTIONS = ['Hand numbness', 'Hand weakness', 'Dizziness', 'Headache'] as const;
export const FLARE_URGENT_SYMPTOMS: readonly string[] = ['Hand numbness', 'Hand weakness'];

export const FLARE_SYMPTOM_LABEL_KEYS: Record<string, string> = {
  'Hand numbness': 'flareUp.symptoms.handNumbness',
  'Hand weakness': 'flareUp.symptoms.handWeakness',
  Dizziness: 'flareUp.symptoms.dizziness',
  Headache: 'flareUp.symptoms.headache',
};

// "Kas galėjo išprovokuoti?" reuses TRIGGER_OPTIONS / TRIGGER_LABEL_KEYS
// (constants/symptoms.ts), in the design's order.
export const FLARE_TRIGGER_ORDER = [
  'Desk work',
  'Long drive',
  'Poor posture',
  'Poor sleep',
  'Cold weather',
  'Heavy lifting',
  'Stress',
  'Unknown',
] as const;

// "Kada tai prasidėjo?" quick choices, as hours before now (0 = now).
export const FLARE_TIME_PRESETS = [
  { id: 'now', hoursAgo: 0, labelKey: 'flareUp.timeNow' },
  { id: 'h1', hoursAgo: 1, labelKey: 'flareUp.time1h' },
  { id: 'h3', hoursAgo: 3, labelKey: 'flareUp.time3h' },
] as const;
