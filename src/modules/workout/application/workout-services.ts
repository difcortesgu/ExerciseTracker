import { createToken } from '@shared/application/di/token';

import type { PrefillStrategy } from '../domain/set-log-prefill';
import type { StepKindRegistry } from '../domain/step-kind';
import type { TimerEngine } from '../domain/timer-engine';

/**
 * Domain services built once by the composition root and injected into the use cases
 * (ADR-006 §T3/§T7): the step-kind registry (`BUILT_IN_STEP_KINDS`), the engine built with it, and
 * the prefill chain (`DEFAULT_PREFILL_CHAIN`; Sprint 4 appends `LastSessionPrefill` here).
 */
export const StepKindRegistryToken = createToken<StepKindRegistry>('workout.StepKindRegistry');

export const TimerEngineToken = createToken<TimerEngine>('workout.TimerEngine');

export const PrefillChainToken = createToken<readonly PrefillStrategy[]>('workout.PrefillChain');
