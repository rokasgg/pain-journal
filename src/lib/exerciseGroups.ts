import { BODY_AREAS, exerciseArea, type BodyArea } from '@/lib/exerciseBodyArea';
import type { CompletedExercise, Exercise } from '@/types/database.types';

// Pure helpers for finding exercises in a long library: group by body area,
// text search, and "recently done" shortcuts. Used by the library screen and
// the workout log.

/** Below this many exercises the list stays flat: search/recents/headers would be clutter. */
export const GROUPING_MIN_EXERCISES = 8;

export interface ExerciseGroup<T> {
  /** null = no recognised body area ("Other"), always last. */
  area: BodyArea | null;
  exercises: T[];
}

type Groupable = Pick<Exercise, 'name' | 'body_area' | 'muscle_group'>;

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Body top to bottom (BODY_AREAS order), "Other" last; names sorted inside a group. */
export function groupExercisesByArea<T extends Groupable>(exercises: T[]): ExerciseGroup<T>[] {
  const byArea = new Map<BodyArea | null, T[]>();
  for (const exercise of exercises) {
    const area = exerciseArea(exercise);
    byArea.set(area, [...(byArea.get(area) ?? []), exercise]);
  }
  const order: (BodyArea | null)[] = [...BODY_AREAS, null];
  return order
    .filter((area) => byArea.has(area))
    .map((area) => ({
      area,
      exercises: [...(byArea.get(area) ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    }));
}

/** Case- and diacritic-insensitive match on name and muscle group ("z" finds "ž"). */
export function filterExercises<T extends Pick<Exercise, 'name' | 'muscle_group'>>(exercises: T[], query: string): T[] {
  const needle = normalize(query.trim());
  if (!needle) return exercises;
  return exercises.filter((exercise) => normalize(`${exercise.name} ${exercise.muscle_group ?? ''}`).includes(needle));
}

/** The last `limit` distinct ticked exercise ids, newest first. `logs` must be newest first. */
export function recentExerciseIds(logs: { completed_exercises: CompletedExercise[] }[], limit: number): string[] {
  const seen = new Set<string>();
  for (const log of logs) {
    for (const entry of log.completed_exercises) {
      if (entry.completed && entry.exercise_id) seen.add(entry.exercise_id);
      if (seen.size >= limit) return [...seen];
    }
  }
  return [...seen];
}
