import { buildTrainingCelebration, OAK_STAGE_LIST, OAK_STAGES } from './oakConfig';

describe('OAK_STAGES', () => {
  it('has a config for every oak stage', () => {
    OAK_STAGE_LIST.forEach((stage) => expect(OAK_STAGES[stage].stage).toBe(stage));
  });
});

describe('buildTrainingCelebration', () => {
  it('counts the first workout of the day', () => {
    expect(buildTrainingCelebration({ stage: 3, weekCountBefore: 1, goal: 3, wateredToday: false })).toEqual({
      stage: 3,
      sessions: 2,
      goal: 3,
      counted: true,
      goalReached: false,
      acorns: null,
      painDrop: null,
    });
  });

  it('awards the goal only to the workout that reaches it', () => {
    const base = { stage: 3 as const, goal: 3, wateredToday: false };
    expect(buildTrainingCelebration({ ...base, weekCountBefore: 2 }).goalReached).toBe(true);
    expect(buildTrainingCelebration({ ...base, weekCountBefore: 1 }).goalReached).toBe(false);
    expect(buildTrainingCelebration({ ...base, weekCountBefore: 3 }).goalReached).toBe(false);
    // A second workout on a day that already counted adds no day, so no medal.
    expect(buildTrainingCelebration({ ...base, weekCountBefore: 2, wateredToday: true }).goalReached).toBe(false);
    expect(buildTrainingCelebration({ ...base, weekCountBefore: null }).goalReached).toBe(false);
  });

  it('adds one acorn only on the workout that reaches the goal', () => {
    const base = { stage: 3 as const, goal: 3, wateredToday: false, acornsBefore: 11 };
    expect(buildTrainingCelebration({ ...base, weekCountBefore: 2 }).acorns).toBe(12);
    expect(buildTrainingCelebration({ ...base, weekCountBefore: 1 }).acorns).toBe(11);
    expect(buildTrainingCelebration({ ...base, weekCountBefore: 3 }).acorns).toBe(11);
    expect(buildTrainingCelebration({ ...base, weekCountBefore: 2, acornsBefore: null }).acorns).toBeNull();
  });

  it('reports a pain drop only when pain went down', () => {
    const base = { stage: 3 as const, weekCountBefore: 0, goal: 3, wateredToday: false };
    expect(buildTrainingCelebration({ ...base, painBefore: 5, painAfter: 3 }).painDrop).toEqual({ before: 5, after: 3 });
    expect(buildTrainingCelebration({ ...base, painBefore: 3, painAfter: 3 }).painDrop).toBeNull();
    expect(buildTrainingCelebration({ ...base, painBefore: 3, painAfter: 5 }).painDrop).toBeNull();
    expect(buildTrainingCelebration({ ...base, painBefore: 5, painAfter: null }).painDrop).toBeNull();
  });

  it('adds nothing for a second workout on the same day', () => {
    expect(buildTrainingCelebration({ stage: 3, weekCountBefore: 2, goal: 3, wateredToday: true })).toMatchObject({
      sessions: 2,
      counted: false,
    });
  });

  it('hides the weekly card when the week was not loaded', () => {
    expect(
      buildTrainingCelebration({ stage: null, weekCountBefore: null, goal: 3, wateredToday: false }),
    ).toMatchObject({ sessions: null });
  });

  it('never uses a goal below one', () => {
    expect(buildTrainingCelebration({ stage: 1, weekCountBefore: 0, goal: 0, wateredToday: false }).goal).toBe(1);
  });
});
