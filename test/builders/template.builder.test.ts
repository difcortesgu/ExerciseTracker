import { aBlock } from './routine.builder';
import { aRoutineWithOnly, aSlot } from './template.builder';

describe('template builders', () => {
  it('builds exercise slots with and without a reps target', () => {
    expect(aSlot('a')).toEqual({ exerciseId: 'a' });
    expect(aSlot('a', 12)).toEqual({ exerciseId: 'a', reps: 12 });
  });

  it('wraps a block as the only top-level node of a named routine', () => {
    const block = aBlock().build();

    const routine = aRoutineWithOnly(block);

    expect(routine.name).not.toBe('');
    expect(routine.root.children).toEqual([block]);
  });
});
