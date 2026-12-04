import * as fc from 'fast-check';

import { durationConstant, toSeconds, ZERO_DURATION } from '@shared/domain/duration';
import { TRACKED_METRICS, type TrackedMetric } from '@shared/domain/tracked-metric';
import { aValidRoutine } from '@test/builders/routine.arbitrary';
import { exerciseIdOf } from '@test/builders/exercise.builder';
import { aRestStep } from '@test/builders/routine.builder';
import { sequentialNodeIds } from '@test/fakes/sequential-node-ids';

import type { Routine, RoutineNode } from './routine';
import {
  createRoutineNodeFactory,
  DEFAULT_BLOCK_ROUNDS,
  DEFAULT_REST_AFTER_SET,
  DEFAULT_REST_BETWEEN_ROUNDS,
  DEFAULT_REST_DURATION,
  DEFAULT_WORK_DURATION,
  defaultExerciseMode,
  defaultExerciseSet,
} from './routine-node-factory';
import { validateRoutine } from './validate-routine';

const SQUAT = exerciseIdOf('squat');

const newFactory = () => createRoutineNodeFactory(sequentialNodeIds('node'));

const withTopLevel = (routine: Routine, node: RoutineNode): Routine => ({
  ...routine,
  root: { ...routine.root, children: [...routine.root.children, node] },
});

const issueCodes = (routine: Routine): readonly string[] => {
  const result = validateRoutine(routine);
  return result.ok ? [] : result.error.issues.map(({ code }) => code);
};

describe('node defaults (S2-04, A5)', () => {
  it('names every default as a constant', () => {
    expect(DEFAULT_BLOCK_ROUNDS).toBe(3);
    expect(toSeconds(DEFAULT_REST_BETWEEN_ROUNDS)).toBe(0);
    expect(toSeconds(DEFAULT_REST_DURATION)).toBe(60);
    expect(toSeconds(DEFAULT_WORK_DURATION)).toBe(30);
    expect(toSeconds(DEFAULT_REST_AFTER_SET)).toBe(0);
  });
});

describe('defaultExerciseMode', () => {
  it.each<[readonly TrackedMetric[], string]>([
    [['time'], 'timed'],
    [['time', 'distance'], 'timed'],
    [['weight', 'time', 'rpe'], 'timed'],
    [['reps', 'time'], 'reps'],
    [['weight', 'reps'], 'reps'],
    [['distance'], 'reps'],
    [[], 'reps'],
  ])('tracking %p gives %p', (metrics, mode) => {
    expect(defaultExerciseMode(metrics)).toBe(mode);
  });
});

describe('defaultExerciseSet', () => {
  it('is 30 s of work with 0 s rest after for a timed step', () => {
    expect(defaultExerciseSet('timed')).toEqual({
      target: { duration: DEFAULT_WORK_DURATION },
      restAfter: DEFAULT_REST_AFTER_SET,
    });
  });

  it('is "until done" with 0 s rest after for a reps step', () => {
    expect(defaultExerciseSet('reps')).toEqual({ target: {}, restAfter: DEFAULT_REST_AFTER_SET });
  });
});

describe('createRoutineNodeFactory (Factory)', () => {
  it('creates a new unsaved routine: empty name and notes, root of 1 round, 0 s, no children', () => {
    const routine = newFactory().routine();

    expect(routine).toMatchObject({ id: 'node-1', name: '', notes: '' });
    expect(routine.root).toEqual({
      kind: 'block',
      id: 'node-2',
      label: '',
      repeat: 1,
      restBetweenRounds: ZERO_DURATION,
      children: [],
    });
  });

  it('creates a block with an empty label, 3 rounds, 0 s rest between rounds and no children', () => {
    expect(newFactory().block()).toEqual({
      kind: 'block',
      id: 'node-1',
      label: '',
      repeat: DEFAULT_BLOCK_ROUNDS,
      restBetweenRounds: DEFAULT_REST_BETWEEN_ROUNDS,
      children: [],
    });
  });

  it('creates a block with the given contents', () => {
    const factory = newFactory();
    const rest = factory.rest();

    const block = factory.block({
      label: 'Tabata',
      repeat: 8,
      restBetweenRounds: durationConstant(10),
      children: [rest],
    });

    expect(block).toMatchObject({ id: 'node-2', label: 'Tabata', repeat: 8 });
    expect(toSeconds(block.restBetweenRounds)).toBe(10);
    expect(block.children).toEqual([rest]);
  });

  it('creates a rest of 60 s, or of the given duration', () => {
    const factory = newFactory();

    expect(factory.rest()).toEqual({ kind: 'rest', id: 'node-1', duration: DEFAULT_REST_DURATION });
    expect(toSeconds(factory.rest(durationConstant(20)).duration)).toBe(20);
  });

  it('creates a timed step with one 30 s set for an exercise that tracks time but not reps', () => {
    expect(newFactory().exerciseStep(SQUAT, ['time'])).toEqual({
      kind: 'exercise',
      id: 'node-1',
      exerciseId: SQUAT,
      mode: 'timed',
      sets: [{ target: { duration: DEFAULT_WORK_DURATION }, restAfter: DEFAULT_REST_AFTER_SET }],
    });
  });

  it('creates a reps step with one "until done" set for any other exercise', () => {
    expect(newFactory().exerciseStep(SQUAT, ['weight', 'reps'])).toMatchObject({
      mode: 'reps',
      sets: [{ target: {}, restAfter: DEFAULT_REST_AFTER_SET }],
    });
  });

  it('creates a step with an explicit mode and sets', () => {
    const sets = [{ target: { reps: 12 }, restAfter: durationConstant(60) }];

    expect(newFactory().exerciseStepWith(SQUAT, 'reps', sets)).toEqual({
      kind: 'exercise',
      id: 'node-1',
      exerciseId: SQUAT,
      mode: 'reps',
      sets,
    });
  });

  it('gives every created routine and node a fresh id from the id source', () => {
    const factory = newFactory();

    const ids = [factory.block().id, factory.rest().id, factory.exerciseStep(SQUAT, []).id];

    expect(ids).toEqual(['node-1', 'node-2', 'node-3']);
  });

  it('returns frozen routines and nodes', () => {
    const factory = newFactory();
    const routine = factory.routine();
    const step = factory.exerciseStep(SQUAT, ['time']);

    expect(Object.isFrozen(routine)).toBe(true);
    expect(Object.isFrozen(routine.root.children)).toBe(true);
    expect(Object.isFrozen(factory.block())).toBe(true);
    expect(Object.isFrozen(step.sets)).toBe(true);
    expect(Object.isFrozen(step.sets[0])).toBe(true);
  });

  it('throws a programmer error when the id source returns a blank id', () => {
    expect(() => createRoutineNodeFactory(() => '  ').rest()).toThrow(/id/);
  });

  it('never adds a validation issue with a new rest or exercise step (property)', () => {
    const anyMetrics = fc.subarray([...TRACKED_METRICS]);
    fc.assert(
      fc.property(aValidRoutine(), anyMetrics, fc.boolean(), (routine, metrics, addRest) => {
        const factory = createRoutineNodeFactory(sequentialNodeIds('new'));
        const node = addRest ? factory.rest() : factory.exerciseStep(SQUAT, metrics);

        expect(issueCodes(withTopLevel(routine, node))).toEqual([]);
      }),
    );
  });

  it('adds only routines.emptyBlock with a new block (property)', () => {
    fc.assert(
      fc.property(aValidRoutine(), (routine) => {
        const factory = createRoutineNodeFactory(sequentialNodeIds('new'));

        expect(issueCodes(withTopLevel(routine, factory.block()))).toEqual(['routines.emptyBlock']);
      }),
    );
  });

  it('keeps nodes valid next to builder-made nodes', () => {
    const routine = withTopLevel({ ...newFactory().routine(), name: 'Demo' }, aRestStep().build());

    expect(issueCodes(routine)).toEqual([]);
  });
});
