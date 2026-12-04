import { areaLabel, FLARE_AREA_TILES, splitAreaSide, withAreaSide } from './flareUp';

const t = (key: string) => key;

describe('area sides', () => {
  it('adds and splits a side prefix', () => {
    expect(withAreaSide('Shoulders', 'left')).toBe('Left Shoulders');
    expect(withAreaSide('Shoulders', null)).toBe('Shoulders');
    expect(splitAreaSide('Right Arm')).toEqual({ base: 'Arm', side: 'right' });
    expect(splitAreaSide('Shoulders')).toEqual({ base: 'Shoulders', side: null });
  });

  it('never splits older values that already are a label', () => {
    expect(splitAreaSide('Left arm')).toEqual({ base: 'Left arm', side: null });
    expect(splitAreaSide('Shoulder (right)')).toEqual({ base: 'Shoulder (right)', side: null });
  });

  it('round-trips every tile', () => {
    for (const tile of FLARE_AREA_TILES) {
      expect(splitAreaSide(withAreaSide(tile.value, 'right'))).toEqual({ base: tile.value, side: 'right' });
    }
  });
});

describe('areaLabel', () => {
  it('labels tiles, sides, old values and typed text', () => {
    expect(areaLabel('Neck', t)).toBe('flareUp.areas.neck');
    expect(areaLabel('Left Shoulders', t)).toBe('flareUp.areas.shoulders (flareup.sideleft)');
    expect(areaLabel('Upper back', t)).toBe('flareUp.areas.upperBack');
    expect(areaLabel('Something custom', t)).toBe('Something custom');
  });
});
