import { bodyAreaOf, exerciseArea, parseBodyArea } from '@/lib/exerciseBodyArea';

const area = (muscle_group: string | null, name = '') => bodyAreaOf({ muscle_group, name });

describe('bodyAreaOf', () => {
  it('maps English muscle groups', () => {
    expect(area('Deep neck flexors')).toBe('neck');
    expect(area('Levator scapulae')).toBe('neck');
    expect(area('Rhomboids / mid trapezius')).toBe('shoulder_blades');
    expect(area('Lower trapezius')).toBe('shoulder_blades');
    expect(area('Thoracic spine')).toBe('shoulder_blades');
    expect(area('Upper trapezius')).toBe('trapezius');
    expect(area('Rear deltoids')).toBe('shoulders');
    expect(area('Pectorals')).toBe('chest');
    expect(area('Lumbar spine')).toBe('lower_back');
    expect(area('Hip flexors')).toBe('hip');
    expect(area('Glutes')).toBe('glutes');
    expect(area('Hamstrings')).toBe('quads');
    expect(area('Knee')).toBe('knee');
    expect(area('Calves')).toBe('shin');
    expect(area('Ankle')).toBe('foot');
  });

  it('maps Lithuanian muscle groups, ignoring diacritics', () => {
    expect(area('Giliųjų kaklo lenkiamieji raumenys')).toBe('neck');
    expect(area('Mentės keliamasis raumuo')).toBe('neck');
    expect(area('Rombiniai / vidurinė trapecinio dalis')).toBe('shoulder_blades');
    expect(area('Krūtininė stuburo dalis')).toBe('shoulder_blades');
    expect(area('Apatinis trapecinis raumuo')).toBe('shoulder_blades');
    expect(area('Viršutinis trapecinis raumuo')).toBe('trapezius');
    expect(area('Užpakaliniai deltiniai raumenys')).toBe('shoulders');
    expect(area('Krūtinė')).toBe('chest');
    expect(area('Juosmens raumenys')).toBe('lower_back');
    expect(area('Sėdmenys')).toBe('glutes');
    expect(area('Šlaunų raumenys')).toBe('quads');
    expect(area('Kelio sąnarys')).toBe('knee');
    expect(area('Blauzdos')).toBe('shin');
    expect(area('Pėda')).toBe('foot');
  });

  it('falls back to the name when there is no muscle group', () => {
    expect(area(null, 'Neck rotations')).toBe('neck');
    expect(area('', 'Smakro įtraukimas, kaklas')).toBe('neck');
  });

  it('only matches at the start of a word', () => {
    expect(area('carpet')).toBeNull();
    expect(area('feedback loop')).toBeNull();
  });

  it('returns null for text with no icon (e.g. arms) or empty text', () => {
    expect(area('Biceps')).toBeNull();
    expect(area('Whole body')).toBeNull();
    expect(area(null)).toBeNull();
    expect(area('   ')).toBeNull();
  });
});

describe('parseBodyArea', () => {
  it('accepts known ids and rejects everything else', () => {
    expect(parseBodyArea('neck')).toBe('neck');
    expect(parseBodyArea('shoulder_blades')).toBe('shoulder_blades');
    expect(parseBodyArea('arm')).toBeNull();
    expect(parseBodyArea('')).toBeNull();
    expect(parseBodyArea(null)).toBeNull();
  });
});

describe('exerciseArea', () => {
  it('prefers the stored choice over the keyword guess', () => {
    expect(exerciseArea({ body_area: 'knee', muscle_group: 'Neck', name: 'x' })).toBe('knee');
  });

  it('falls back to the guess when nothing (or something unknown) is stored', () => {
    expect(exerciseArea({ body_area: null, muscle_group: 'Neck', name: 'x' })).toBe('neck');
    expect(exerciseArea({ body_area: 'future-area', muscle_group: 'Neck', name: 'x' })).toBe('neck');
  });

  it('is null when neither matches', () => {
    expect(exerciseArea({ body_area: null, muscle_group: 'Biceps', name: 'Curl' })).toBeNull();
  });
});
