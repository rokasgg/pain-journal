import { filterExercises, groupExercisesByArea, recentExerciseIds } from './exerciseGroups';

const ex = (name: string, muscle_group: string | null = null, body_area: string | null = null) => ({
  name,
  muscle_group,
  body_area,
});

describe('groupExercisesByArea', () => {
  it('returns nothing for an empty library', () => {
    expect(groupExercisesByArea([])).toEqual([]);
  });

  it('orders areas top to bottom, sorts names, and puts unknown last', () => {
    const groups = groupExercisesByArea([
      ex('Zzz mystery'),
      ex('Wall squat', 'quads'),
      ex('Chin tuck', 'neck'),
      ex('Aaa neck roll', 'neck'),
    ]);
    expect(groups.map((g) => g.area)).toEqual(['neck', 'quads', null]);
    expect(groups[0].exercises.map((e) => e.name)).toEqual(['Aaa neck roll', 'Chin tuck']);
  });

  it('prefers the stored body_area over the keyword guess', () => {
    const groups = groupExercisesByArea([ex('Thing', 'neck', 'knee')]);
    expect(groups[0].area).toBe('knee');
  });
});

describe('filterExercises', () => {
  const list = [ex('Žingsniai', 'kelis'), ex('Bird dog', 'lower back')];
  it('returns all for an empty query', () => {
    expect(filterExercises(list, '  ')).toHaveLength(2);
  });
  it('ignores case and Lithuanian diacritics', () => {
    expect(filterExercises(list, 'zing').map((e) => e.name)).toEqual(['Žingsniai']);
    expect(filterExercises(list, 'BIRD')).toHaveLength(1);
  });
  it('matches the muscle group too', () => {
    expect(filterExercises(list, 'lower')).toHaveLength(1);
  });
  it('returns nothing when there is no match', () => {
    expect(filterExercises(list, 'xyz')).toEqual([]);
  });
});

describe('recentExerciseIds', () => {
  const entry = (id: string, completed = true) => ({
    exercise_id: id,
    name: null,
    completed,
    pain_discomfort_level: 0,
    flagged_pain: false,
    note: null,
  });
  it('keeps distinct ticked ids, newest first, up to the limit', () => {
    const logs = [
      { completed_exercises: [entry('a'), entry('b')] },
      { completed_exercises: [entry('a'), entry('c'), entry('d')] },
    ];
    expect(recentExerciseIds(logs, 3)).toEqual(['a', 'b', 'c']);
  });
  it('skips unticked entries and handles no logs', () => {
    expect(recentExerciseIds([{ completed_exercises: [entry('a', false)] }], 5)).toEqual([]);
    expect(recentExerciseIds([], 5)).toEqual([]);
  });
});
