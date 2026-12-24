import type { Clock } from '@shared/application/clock';
import type { IdGenerator } from '@shared/application/id-generator';
import type { Logger } from '@shared/application/logger';
import type { Unsubscribe } from '@shared/application/subscription';
import { toMilliseconds, type Duration } from '@shared/domain/duration';
import type { ExerciseId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';
import { err, ok, type Result } from '@shared/domain/result';

import type { FinishReason } from '../../domain/engine-state';
import { millisecondsOf, timeBetween } from '../../domain/engine-support';
import { EMPTY_LAST_SESSION, type LastSessionLogs } from '../../domain/last-session-logs';
import { buildQuickSessionRecord, type SessionRecord } from '../../domain/session-record';
import {
  adHocSetLog,
  loggedFieldsOf,
  validateSetLogValues,
  type SetLog,
  type SetLogValues,
} from '../../domain/set-log';
import { unknownSetLog } from '../../domain/set-log-book';
import { adHocWorkStep, prefillSetLog, type PrefillStrategy } from '../../domain/set-log-prefill';
import type { TimelineExercise } from '../../domain/timeline';
import type { JournalStore } from '../ports/journal-store';
import type { LastSessionLookup } from '../ports/last-session-lookup';
import type { SessionRecorder } from '../ports/session-recorder';
import type { Ticker } from '../ports/ticker';
import type { ReplayedQuickWorkout } from '../resume/replay-quick-journal';
import { createSessionJournal } from '../session/session-journal';
import { createSessionSaver } from '../session/session-saver';
import { newSessionId } from '../session/session-id';
import type { LogSetError } from '../workout-errors';

import {
  quickWorkoutFinished,
  unknownQuickExercise,
  type QuickExerciseEntry,
  type QuickWorkoutError,
  type QuickWorkoutSession,
  type QuickWorkoutSnapshot,
} from './quick-workout-session';

/** Everything a quick workout needs; injected by the composition root (S4-15). */
export interface QuickWorkoutSessionDependencies {
  readonly clock: Clock;
  readonly ticker: Ticker;
  readonly logger: Logger;
  readonly prefillChain: readonly PrefillStrategy[];
  readonly idGenerator: IdGenerator;
  readonly sessionRecorder: SessionRecorder;
  readonly journal: JournalStore;
  readonly lastSessionLookup: LastSessionLookup;
}

export interface QuickWorkoutSessionInput {
  /** `null`: a new quick workout (journal begun); else its replayed journal (S4-09). */
  readonly restored: ReplayedQuickWorkout | null;
  /** Called once when the session is disposed (frees the one-workout slot, A2). */
  readonly onDispose: (settled: Promise<void>) => void;
}

/** Whole seconds of wall time: the screen shows seconds, so a tick changes it once a second. */
const MILLISECONDS_PER_SECOND = 1000;
const wholeSeconds = (from: Instant, to: Instant): Duration => {
  const elapsed = toMilliseconds(timeBetween(from, to));
  return millisecondsOf(elapsed - (elapsed % MILLISECONDS_PER_SECOND));
};

/**
 * **Factory** of a quick workout (S4-15, Q2, ADR-007 §7): no engine and no timer plan; exercises
 * added ad hoc, sets logged one after another with the S3-10 validation and the same prefill
 * chain (`adHocWorkStep`), the elapsed wall time on the display ticker. Every change is journaled
 * before it returns; Finish / End builds the same `SessionRecord` shape and saves it through
 * `SessionRecorder` (`SessionSaver`, S4-08), and the journal is removed once saved.
 */
export function createQuickWorkoutSession(
  deps: QuickWorkoutSessionDependencies,
  input: QuickWorkoutSessionInput,
): QuickWorkoutSession {
  const { clock, logger } = deps;
  const listeners = new Set<() => void>();
  const sessionId = input.restored?.sessionId ?? newSessionId(deps.idGenerator.next());
  const startedAt = input.restored?.startedAt ?? clock.now();
  let exercises: readonly TimelineExercise[] = input.restored?.exercises ?? [];
  let logs: readonly SetLog[] = input.restored?.logs ?? [];
  let lastSession: LastSessionLogs = EMPTY_LAST_SESSION;
  let record: SessionRecord | null = null;
  let tickedAt = clock.now();
  let stopTicker: Unsubscribe | null = null;
  let disposed = false;

  const journal = createSessionJournal(deps.journal, logger, () => undefined);
  const saver = createSessionSaver({
    recorder: deps.sessionRecorder,
    logger,
    onChange: () => refresh(),
    onSaved: () => journal.clear(),
  });

  const entryOf = (exercise: TimelineExercise): QuickExerciseEntry => {
    const sets = logs.filter((log) => log.exerciseId === exercise.id);
    const fields = loggedFieldsOf(exercise.trackedMetrics);
    const nextValues = prefillSetLog(deps.prefillChain, {
      step: adHocWorkStep(exercise, sets.length + 1),
      fields,
      earlierLogs: logs,
      lastSession,
    });
    return Object.freeze({ exercise, fields, sets: Object.freeze(sets), nextValues });
  };

  const snapshotNow = (): QuickWorkoutSnapshot =>
    Object.freeze({
      phase: record === null ? 'running' : 'finished',
      startedAt,
      elapsed: record === null ? wholeSeconds(startedAt, tickedAt) : record.durations.total,
      exercises: Object.freeze(exercises.map(entryOf)),
      record,
      save: saver.state(),
    });
  let current = snapshotNow();

  function refresh(): void {
    current = snapshotNow();
    [...listeners].forEach((listener) => listener());
  }

  const stopTicking = (): void => {
    stopTicker?.();
    stopTicker = null;
  };

  const tick = (): void => {
    tickedAt = clock.now();
    const elapsed = wholeSeconds(startedAt, tickedAt);
    if (toMilliseconds(elapsed) !== toMilliseconds(current.elapsed)) refresh();
  };

  const finishAt = (reason: FinishReason, at: Instant): void => {
    stopTicking();
    record = buildQuickSessionRecord({
      id: sessionId,
      startedAt,
      endedAt: at,
      endReason: reason,
      setLogs: logs,
    });
    saver.save(record);
  };

  /** The last session's logs of `exercise`, loaded once it is added (Q7); never blocks. */
  const loadLastSession = (exercise: TimelineExercise): void => {
    void deps.lastSessionLookup({ routineId: null, exerciseIds: [exercise.id] }).then((found) => {
      if (!found.ok) {
        logger.warn('The last session could not be read; sets are not prefilled from it.', {
          code: found.error.code,
        });
        return;
      }
      lastSession = Object.freeze({
        sameRoutine: lastSession.sameRoutine,
        sameExercise: Object.freeze([...lastSession.sameExercise, ...found.value.sameExercise]),
      });
      refresh();
    });
  };

  const changed = (): Result<QuickWorkoutSnapshot, never> => {
    refresh();
    return ok(current);
  };

  const session: QuickWorkoutSession = {
    snapshot: () => current,
    subscribe(listener) {
      const registration = () => listener();
      listeners.add(registration);
      return () => {
        listeners.delete(registration);
      };
    },
    addExercise(exercise: TimelineExercise) {
      if (record !== null) return err(quickWorkoutFinished());
      if (exercises.some(({ id }) => id === exercise.id)) return ok(current);
      exercises = Object.freeze([...exercises, exercise]);
      journal.append({ type: 'exerciseAdded', exercise, at: clock.now() });
      loadLastSession(exercise);
      return changed();
    },
    logSet(exerciseId: ExerciseId, values: SetLogValues) {
      if (record !== null) return err(quickWorkoutFinished());
      const exercise = exercises.find(({ id }) => id === exerciseId);
      if (exercise === undefined) return err(unknownQuickExercise(exerciseId));
      const logged = adHocSetLog({
        stepIndex: logs.reduce((next, log) => Math.max(next, log.origin.stepIndex + 1), 0),
        setNumber: logs.filter((log) => log.exerciseId === exerciseId).length + 1,
        exercise,
        values,
        completedAt: clock.now(),
      });
      if (!logged.ok) return logged;
      logs = Object.freeze([...logs, logged.value]);
      journal.append({ type: 'setLog', log: logged.value });
      return changed();
    },
    editSet(stepIndex: number, values: SetLogValues): Result<QuickWorkoutSnapshot, LogSetError> {
      const log = logs.find((each) => each.origin.stepIndex === stepIndex);
      if (log?.status !== 'completed') return err(unknownSetLog(stepIndex));
      // Sets are only logged for added exercises, so exactly one matches.
      const fields = loggedFieldsOf(
        exercises.filter(({ id }) => id === log.exerciseId).flatMap((each) => each.trackedMetrics),
      );
      const validated = validateSetLogValues(values, fields);
      if (!validated.ok) return validated;
      const edited = Object.freeze({ ...log, values: validated.value });
      logs = Object.freeze(logs.map((each) => (each === log ? edited : each)));
      journal.append({ type: 'setLog', log: edited });
      if (record !== null) record = Object.freeze({ ...record, setLogs: logs });
      return changed();
    },
    finish(reason: FinishReason): Result<QuickWorkoutSnapshot, QuickWorkoutError> {
      if (record !== null) return err(quickWorkoutFinished());
      const at = clock.now();
      journal.append({ type: 'quickFinished', reason, at });
      finishAt(reason, at);
      return changed();
    },
    retrySave() {
      saver.retry();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopTicking();
      input.onDispose(Promise.resolve());
    },
  };

  if (input.restored === null) {
    journal.begin({ kind: 'quick', sessionId, startedAt });
  } else {
    input.restored.exercises.forEach(loadLastSession);
  }
  const finished = input.restored?.finished ?? null;
  if (finished === null) stopTicker = deps.ticker.start(tick);
  else finishAt(finished.reason, finished.at);
  current = snapshotNow();
  return Object.freeze(session);
}
