import * as fc from 'fast-check';

import { PLAYER_COMMAND_TYPES } from '@modules/workout/domain/player-commands';

import type { ScriptAction, ScriptEntry } from '../support/workout-engine';

/**
 * fast-check arbitraries that drive the timer engine (S3-06 to S3-09 property tests): increasing
 * instants and random scripts of player commands mixed with plain time passing. Instants are whole
 * milliseconds expressed as seconds after T0 (`at()` of `test/support/workout-engine.ts`). Gaps are
 * a mix of short ones (inside the 3 s Back threshold and the 3-2-1 window) and long ones (catch-up
 * over several steps of `aWorkoutTimeline()`).
 */

const LIMITS = Object.freeze({
  maxShortGapMilliseconds: 4_000,
  maxLongGapMilliseconds: 90_000,
  maxInstants: 12,
  maxScriptEntries: 25,
});

const MILLISECONDS_PER_SECOND = 1000;

/** A gap between two instants in milliseconds, mostly short; 0 allowed (same instant). */
export const aGapMilliseconds = (): fc.Arbitrary<number> =>
  fc.oneof(
    { arbitrary: fc.integer({ min: 0, max: LIMITS.maxShortGapMilliseconds }), weight: 3 },
    { arbitrary: fc.integer({ min: 0, max: LIMITS.maxLongGapMilliseconds }), weight: 1 },
  );

/** Running sums of `gaps` (milliseconds) from T0, in seconds. */
const accumulate = (gaps: readonly number[]): readonly number[] =>
  gaps.reduce<readonly number[]>(
    (instants, gap) => [...instants, (instants.at(-1) ?? 0) + gap / MILLISECONDS_PER_SECOND],
    [],
  );

/** Non-decreasing instants (seconds after T0), the first one at or after T0. */
export const anIncreasingInstantSequence = (): fc.Arbitrary<readonly number[]> =>
  fc
    .array(aGapMilliseconds(), { minLength: 1, maxLength: LIMITS.maxInstants })
    .map((gaps) => accumulate(gaps));

/** Any player command, or `advance` (time passes without a command). */
export const aScriptAction = (): fc.Arbitrary<ScriptAction> =>
  fc.constantFrom<ScriptAction>('advance', ...PLAYER_COMMAND_TYPES);

/**
 * A script played after `start` at T0: actions at non-decreasing instants. Every command type
 * appears, legal or not for the phase it meets (`runScript` keeps going after a rejection).
 */
export const aCommandScript = (
  action: fc.Arbitrary<ScriptAction> = aScriptAction(),
): fc.Arbitrary<readonly ScriptEntry[]> =>
  fc
    .array(fc.record({ action, gap: aGapMilliseconds() }), {
      maxLength: LIMITS.maxScriptEntries,
    })
    .map((entries) => {
      const instants = accumulate(entries.map(({ gap }) => gap));
      return entries.map(({ action: entryAction }, index) => ({
        action: entryAction,
        at: instants[index] ?? 0,
      }));
    });

/** A script where time only passes (no command after `start`). */
export const anAdvanceOnlyScript = (): fc.Arbitrary<readonly ScriptEntry[]> =>
  aCommandScript(fc.constant<ScriptAction>('advance'));
