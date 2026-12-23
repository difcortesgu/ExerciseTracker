import type { StepKindStrategy } from '@modules/workout/domain/step-kind';
import type { EngineStep } from '@modules/workout/domain/timeline';

import { seconds } from './builder-support';

/**
 * A fake extra step kind, registered the way a real AMRAP kind would be (S3-04, ADR-006 §T3): it
 * proves the engine, position and progress work for a kind they were not written for. An AMRAP
 * step runs for a fixed time and also completes on Done.
 */
export const AMRAP_KIND: StepKindStrategy = Object.freeze({
  kind: 'amrap',
  runningPhase: 'work',
  completesOnDone: true,
  emitsCountdownTicks: true,
  needsSetLog: true,
  isPlayedStep: true,
});

export interface AmrapStep extends EngineStep {
  readonly kind: 'amrap';
}

export const anAmrapStep = (length = 60): AmrapStep =>
  Object.freeze({ kind: 'amrap', duration: seconds(length) });
