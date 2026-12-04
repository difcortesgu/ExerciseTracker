import {
  aRepsPreviewStep,
  aRestPreviewStep,
  aTimedPreviewStep,
  anExerciseReference,
} from '@test/builders/routine-dtos.builder';
import { blockIdOf } from '@test/builders/routine-ids';
import { createDistance } from '@shared/domain/distance';
import { createWeight } from '@shared/domain/weight';
import { unwrap } from '@test/support/unwrap';

import type { PreviewStep } from '../application/routine-dtos';
import type { SetPosition } from '../domain/step-list';
import type { SetTarget } from '../domain/routine';

import { previewStepText } from './preview-texts';

/** The same work step with other targets or set position (rests have neither). */
function withWork(
  step: PreviewStep,
  changes: { target?: SetTarget; set?: SetPosition },
): PreviewStep {
  if (step.kind === 'rest') throw new Error('Expected a work step.');
  return { ...step, ...changes };
}

const METRIC = { weight: 'kg', distance: 'metric' } as const;
const IMPERIAL = { weight: 'lb', distance: 'imperial' } as const;
const round = (number: number, of: number, id = 'circuit') => ({
  blockId: blockIdOf(id),
  number,
  of,
});

describe('previewStepText — one numbered preview row (S2-23)', () => {
  it('a timed step: name and duration, with the round of each repeating block', () => {
    const step = aTimedPreviewStep({
      number: 1,
      seconds: 40,
      rounds: [round(2, 3), round(1, 2, 'inner')],
    });

    expect(previewStepText(step, METRIC)).toBe('1. Pushups · 40 s · Round 2/3 · 1/2');
  });

  it('a reps step: its reps target, or "until done"', () => {
    expect(previewStepText(aRepsPreviewStep({ number: 3, reps: 12 }), METRIC)).toBe(
      '3. Pushups · 12 reps',
    );
    expect(previewStepText(aRepsPreviewStep({ number: 3, reps: null }), METRIC)).toBe(
      '3. Pushups · until done',
    );
  });

  it('shows "Set s/S" only when an exercise has several sets', () => {
    const step = withWork(aRepsPreviewStep({ number: 2, reps: 10 }), { set: { number: 2, of: 4 } });

    expect(previewStepText(step, METRIC)).toBe('2. Pushups · 10 reps · Set 2/4');
  });

  it('shows weight and distance targets in the preferred units, with at most 2 decimals', () => {
    const target = {
      reps: 5,
      weight: unwrap(createWeight(60, 'kg')),
      distance: unwrap(createDistance(1500, 'm')),
    };
    const step = withWork(aRepsPreviewStep({ number: 1, reps: 5 }), { target });

    expect(previewStepText(step, METRIC)).toBe('1. Pushups · 5 reps · 60 kg · 1.5 km');
    expect(previewStepText(step, IMPERIAL)).toBe('1. Pushups · 5 reps · 132.28 lb · 0.93 mi');
  });

  it('a timed EMOM step shows its reps target too (A9)', () => {
    const base = aTimedPreviewStep({ number: 1, seconds: 60 });
    const step = withWork(base, {
      target: { ...(base.kind === 'rest' ? {} : base.target), reps: 10 },
    });

    expect(previewStepText(step, METRIC)).toBe('1. Pushups · 1 min · 10 reps');
  });

  it('marks an archived exercise "(deleted)" (decision Q2)', () => {
    const step = aRepsPreviewStep({
      number: 1,
      reps: 8,
      exercise: anExerciseReference().archived(),
    });

    expect(previewStepText(step, METRIC)).toBe('1. Pushups (deleted) · 8 reps');
  });

  it('labels rests by why they are there', () => {
    expect(
      previewStepText(
        aRestPreviewStep({ number: 2, seconds: 20, restOrigin: 'standalone' }),
        METRIC,
      ),
    ).toBe('2. Rest 20 s');
    expect(
      previewStepText(
        aRestPreviewStep({
          number: 4,
          seconds: 90,
          restOrigin: 'betweenRounds',
          rounds: [round(1, 3)],
        }),
        METRIC,
      ),
    ).toBe('4. Rest 1 min 30 s · between rounds · Round 1/3');
    expect(
      previewStepText(aRestPreviewStep({ number: 5, seconds: 60, restOrigin: 'afterSet' }), METRIC),
    ).toBe('5. Rest 1 min · after set');
  });
});
