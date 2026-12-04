import { blockIdOf, exerciseStepIdOf, restStepIdOf, routineIdOf } from './routine-ids';

describe('routine id helpers', () => {
  it('creates each branded id from its raw string', () => {
    expect([routineIdOf('r'), blockIdOf('b'), exerciseStepIdOf('e'), restStepIdOf('s')]).toEqual([
      'r',
      'b',
      'e',
      's',
    ]);
  });

  it('fails loudly for a blank id', () => {
    expect(() => blockIdOf(' ')).toThrow('shared.invalidId');
  });
});
