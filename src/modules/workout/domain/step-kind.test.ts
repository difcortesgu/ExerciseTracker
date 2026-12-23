import { AMRAP_KIND } from '@test/builders/amrap-step.builder';

import { BUILT_IN_STEP_KINDS, createStepKindRegistry, type StepKindStrategy } from './step-kind';
import type { StepKind } from './timeline';

const registry = createStepKindRegistry(BUILT_IN_STEP_KINDS);

describe('BUILT_IN_STEP_KINDS (S3-04, ADR-006 §T3)', () => {
  it.each<[StepKind, Omit<StepKindStrategy, 'kind'>]>([
    [
      'countdown',
      {
        runningPhase: 'countdown',
        completesOnDone: false,
        emitsCountdownTicks: true,
        needsSetLog: false,
        isPlayedStep: false,
      },
    ],
    [
      'work-timed',
      {
        runningPhase: 'work',
        completesOnDone: false,
        emitsCountdownTicks: true,
        needsSetLog: true,
        isPlayedStep: true,
      },
    ],
    [
      'work-reps',
      {
        runningPhase: 'work',
        completesOnDone: true,
        emitsCountdownTicks: false,
        needsSetLog: true,
        isPlayedStep: true,
      },
    ],
    [
      'rest',
      {
        runningPhase: 'rest',
        completesOnDone: false,
        emitsCountdownTicks: true,
        needsSetLog: false,
        isPlayedStep: true,
      },
    ],
  ])('describes how a %s step behaves', (kind, behaviour) => {
    expect(registry.strategyFor(kind)).toEqual({ kind, ...behaviour });
  });
});

describe('createStepKindRegistry (S3-04)', () => {
  it('looks up an extra kind registered alongside the built-in ones', () => {
    const extended = createStepKindRegistry([...BUILT_IN_STEP_KINDS, AMRAP_KIND]);

    expect(extended.strategyFor('amrap')).toBe(AMRAP_KIND);
    expect(extended.strategyFor('rest').runningPhase).toBe('rest');
  });

  it('refuses a kind registered twice (programmer error)', () => {
    expect(() => createStepKindRegistry([AMRAP_KIND, AMRAP_KIND])).toThrow(/amrap/);
  });

  it('refuses to describe an unregistered kind (programmer error)', () => {
    expect(() => registry.strategyFor('amrap')).toThrow(/amrap/);
  });

  it('is frozen, and so are the built-in strategies', () => {
    expect(Object.isFrozen(registry)).toBe(true);
    expect(BUILT_IN_STEP_KINDS.every((strategy) => Object.isFrozen(strategy))).toBe(true);
  });
});
