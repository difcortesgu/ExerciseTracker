import { createDistance } from '@shared/domain/distance';
import { unwrap } from '@test/support/unwrap';

import {
  DEFAULT_UNITS,
  DISTANCE_UNITS_BY_SYSTEM,
  distanceDisplayUnit,
  distanceInputUnits,
} from './unit-preferences';

const metres = (value: number) => unwrap(createDistance(value, 'm'));

describe('units preference (S2-14, A6)', () => {
  it('defaults to kg and metric distances on a fresh install', () => {
    expect(DEFAULT_UNITS).toEqual({ weight: 'kg', distance: 'metric' });
    expect(Object.isFrozen(DEFAULT_UNITS)).toBe(true);
  });

  it('offers m and km for metric input and mi for imperial', () => {
    expect(DISTANCE_UNITS_BY_SYSTEM).toEqual({ metric: ['m', 'km'], imperial: ['mi'] });
    expect(distanceInputUnits('metric')).toEqual(['m', 'km']);
    expect(distanceInputUnits('imperial')).toEqual(['mi']);
  });

  it.each([
    [0, 'm'],
    [999.99, 'm'],
    [1_000, 'km'],
    [42_195, 'km'],
  ] as const)('shows %p m in %p with metric distances', (value, unit) => {
    expect(distanceDisplayUnit(metres(value), 'metric')).toBe(unit);
  });

  it('always shows miles with imperial distances', () => {
    expect(distanceDisplayUnit(metres(400), 'imperial')).toBe('mi');
    expect(distanceDisplayUnit(metres(10_000), 'imperial')).toBe('mi');
  });
});
