import * as fc from 'fast-check';

import { createDistance } from '@shared/domain/distance';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { createWeight } from '@shared/domain/weight';
import { seconds } from '@test/builders/builder-support';
import { aTimedWorkStep, aTimelineExercise } from '@test/builders/timeline.builder';
import { unwrap } from '@test/support/unwrap';

import {
  completedSetLog,
  loggedFieldsOf,
  validateSetLogValues,
  type SetLogValues,
} from './set-log';

const FIELDS = loggedFieldsOf(['weight', 'reps', 'distance']);
const step = aTimedWorkStep({
  exercise: aTimelineExercise('row', 'Row', ['weight', 'reps', 'distance']),
});
const COMPLETED_AT = unwrap(instantFromEpochMilliseconds(5_000));

const anyValues: fc.Arbitrary<SetLogValues> = fc.record({
  reps: fc.option(fc.oneof(fc.integer({ min: -5, max: 1100 }), fc.double()), { nil: null }),
  weight: fc.option(
    fc.double({ min: 0, max: 500, noNaN: true }).map((kg) => unwrap(createWeight(kg, 'kg'))),
    { nil: null },
  ),
  distance: fc.option(
    fc.double({ min: 0, max: 50_000, noNaN: true }).map((m) => unwrap(createDistance(m, 'm'))),
    { nil: null },
  ),
  rpe: fc.option(
    fc.oneof(
      fc.integer({ min: 0, max: 22 }).map((half) => half / 2),
      fc.double(),
    ),
    { nil: null },
  ),
});

describe('set log validation properties (S3-10)', () => {
  it('round-trips a valid log through its factory unchanged', () => {
    fc.assert(
      fc.property(anyValues, (values) => {
        const validated = validateSetLogValues(values, FIELDS);
        fc.pre(validated.ok);
        const log = unwrap(
          completedSetLog({
            stepIndex: 1,
            step,
            values,
            duration: seconds(40),
            restTaken: null,
            completedAt: COMPLETED_AT,
          }),
        );

        expect(log.values).toEqual(values);
      }),
    );
  });

  it('names at least one field in every rejection', () => {
    fc.assert(
      fc.property(anyValues, (values) => {
        const validated = validateSetLogValues(values, FIELDS);
        fc.pre(!validated.ok);

        expect(!validated.ok && validated.error.issues.length).toBeGreaterThan(0);
      }),
    );
  });
});
