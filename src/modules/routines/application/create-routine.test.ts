import { ZERO_DURATION } from '@shared/domain/duration';
import { sequentialNodeIds } from '@test/fakes/sequential-node-ids';

import { createRoutineNodeFactory } from '../domain/routine-node-factory';

import { createCreateRoutine } from './create-routine';

describe('createCreateRoutine (S2-11, decision Q6)', () => {
  it('returns a new unsaved routine: new id, empty name and notes, empty root', () => {
    const createRoutine = createCreateRoutine({
      nodeFactory: createRoutineNodeFactory(sequentialNodeIds('n')),
    });

    expect(createRoutine()).toEqual({
      id: 'n-1',
      name: '',
      notes: '',
      root: {
        kind: 'block',
        id: 'n-2',
        label: '',
        repeat: 1,
        restBetweenRounds: ZERO_DURATION,
        children: [],
      },
    });
    expect(createRoutine().id).toBe('n-3');
  });
});
