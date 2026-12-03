// Which body part an exercise works, derived from its free-text
// `muscle_group` (or its name) so the library can show a body icon. The text is
// typed by the user or written by the AI import, in any language, so this is a
// best-effort keyword match (English + Lithuanian) and never stored. The areas
// are exactly the icons in `assets/body/`. This is the *suggestion* engine and
// the fallback for rows with no stored `body_area`; the user's own choice wins
// (`exerciseArea`). Unknown text gives null, shown as a generic icon rather
// than a wrong guess (arms and head have no icon yet).

export const BODY_AREAS = [
  'neck',
  'trapezius',
  'shoulders',
  'chest',
  'shoulder_blades',
  'lower_back',
  'hip',
  'glutes',
  'quads',
  'knee',
  'shin',
  'foot',
] as const;

export type BodyArea = (typeof BODY_AREAS)[number];

// First match wins, so specific areas come before general ones (a
// "levator scapulae" is neck, not shoulder blades; "rhomboids / mid trapezius"
// is shoulder blades, not trapezius; thoracic "krūtininė" is not chest
// "krūtinė"). Each pattern matches at the start of a word, so "pet" doesn't
// hit "carpet".
const AREA_PATTERNS: [BodyArea, string[]][] = [
  ['neck', ['neck', 'cervical', 'scalene', 'levator', 'kakl', 'keliam']],
  [
    'shoulder_blades',
    [
      'rhomboid',
      'rombin',
      'mid\\w* trap',
      'lower trap',
      'vidurin\\w* trapec',
      'apatin\\w* trapec',
      'scapul',
      'shoulder blade',
      'ment',
      'thoracic',
      'krutinin',
      'upper back',
      'latissimus',
    ],
  ],
  ['trapezius', ['trapez', 'trapec']],
  ['shoulders', ['shoulder', 'deltoid', 'rotator', 'pet', 'peci', 'deltin']],
  ['chest', ['chest', 'pectoral', 'pecs?\\b', 'krutin']],
  ['lower_back', ['lumbar', 'lower back', 'juosmen', 'nugar', 'back']],
  ['hip', ['hip', 'klub']],
  ['glutes', ['glute', 'buttock', 'sedmen']],
  ['quads', ['quad', 'thigh', 'hamstring', 'slaun']],
  ['knee', ['knee', 'kelio', 'kelis', 'keliai', 'kelen']],
  ['shin', ['shin', 'calf', 'calves', 'tibial', 'blauzd']],
  ['foot', ['foot', 'feet', 'ankle', 'plantar', 'ciurn', 'ped[aouų]']],
];

const COMPILED = AREA_PATTERNS.map(([area, stems]) => [area, new RegExp(`\\b(?:${stems.join('|')})`)] as const);

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function match(text: string | null | undefined): BodyArea | null {
  if (!text) return null;
  const normalized = normalize(text);
  for (const [area, pattern] of COMPILED) {
    if (pattern.test(normalized)) return area;
  }
  return null;
}

export function bodyAreaOf(exercise: { muscle_group?: string | null; name?: string | null }): BodyArea | null {
  return match(exercise.muscle_group) ?? match(exercise.name);
}

/** A stored value → a known area, or null for anything unrecognised. */
export function parseBodyArea(value: string | null | undefined): BodyArea | null {
  return (BODY_AREAS as readonly string[]).includes(value ?? '') ? (value as BodyArea) : null;
}

/** What to show for an exercise: the stored choice, else the keyword guess. */
export function exerciseArea(exercise: {
  body_area?: string | null;
  muscle_group?: string | null;
  name?: string | null;
}): BodyArea | null {
  return parseBodyArea(exercise.body_area) ?? bodyAreaOf(exercise);
}
