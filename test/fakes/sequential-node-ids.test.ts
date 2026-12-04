import { sequentialNodeIds } from './sequential-node-ids';

describe('sequentialNodeIds (deterministic NodeIdSource)', () => {
  it('returns prefix-1, prefix-2, … on successive calls', () => {
    const next = sequentialNodeIds('node');

    expect([next(), next(), next()]).toEqual(['node-1', 'node-2', 'node-3']);
  });

  it('defaults to the "id" prefix and keeps separate sources independent', () => {
    const first = sequentialNodeIds();
    const second = sequentialNodeIds();

    first();

    expect(first()).toBe('id-2');
    expect(second()).toBe('id-1');
  });
});
