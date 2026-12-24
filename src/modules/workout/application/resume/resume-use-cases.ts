import type { Clock } from '@shared/application/clock';
import type { Logger } from '@shared/application/logger';
import type { NotificationScheduler } from '@shared/application/notification-scheduler';
import { createOutcomeLogger } from '@shared/application/outcome-logging';
import { domainError } from '@shared/domain/domain-error';
import { toMilliseconds } from '@shared/domain/duration';
import type { Instant } from '@shared/domain/instant';
import { err, map, ok } from '@shared/domain/result';

import { millisecondsOf, timeBetween } from '../../domain/engine-support';
import { RESUME_LIMIT } from '../../domain/workout-constants';
import type { Journal, JournalEntry, JournalStore } from '../ports/journal-store';
import { prepareCueOutputs } from '../cues/prepare-cue-outputs';
import { readBackgroundCues } from '../session/background-cues';
import { createQuickWorkoutSession } from '../quick/create-quick-workout-session';
import { createWorkoutSession } from '../session/create-workout-session';
import { loadLastSession } from '../session/load-last-session';
import type { LastSessionLookup } from '../ports/last-session-lookup';
import type { WorkoutSessionDependencies } from '../session/workout-session';
import type { WorkoutSlot } from '../workout-slot';

import { replayQuickJournal } from './replay-quick-journal';
import { replayTimedJournal } from './replay-timed-journal';
import type {
  DiscardWorkout,
  FindResumableWorkout,
  NoJournalError,
  ResumableWorkout,
  ResumeWorkout,
  StaleJournalError,
} from './resume-workout';

/** Logs failed resume outcomes at `warn` (a missing journal is expected: `info`). */
export const logged = createOutcomeLogger({ infoCodes: ['workout.noJournal'] });

export const noJournal = (): NoJournalError =>
  domainError('workout.noJournal', 'There is no workout in progress to resume.');

export const journalStale = (): StaleJournalError =>
  domainError('workout.journalStale', 'The workout in progress is too old to resume.');

/** The last instant the journal recorded something at (a command, a set, a quick entry). */
export function lastJournaledInstant(journal: Journal): Instant {
  const instantOf = (entry: JournalEntry): Instant => {
    switch (entry.type) {
      case 'command':
        return entry.command.at;
      case 'setLog':
        return entry.log.completedAt;
      default:
        return entry.at;
    }
  };
  return journal.entries
    .map(instantOf)
    .reduce((latest, at) => (at > latest ? at : latest), journal.header.startedAt);
}

const isStale = (journal: Journal, now: Instant): boolean =>
  toMilliseconds(timeBetween(journal.header.startedAt, now)) > toMilliseconds(RESUME_LIMIT);

export interface FindResumableWorkoutDependencies {
  readonly journal: JournalStore;
  readonly clock: Clock;
  readonly notificationScheduler: NotificationScheduler;
  readonly logger: Logger;
}

/** Lock-screen cues of a workout that no longer runs (crash leftovers, Discard): all cancelled. */
async function cancelNotifications(
  scheduler: NotificationScheduler,
  logger: Logger,
): Promise<void> {
  const cancelled = await scheduler.cancelAll();
  if (!cancelled.ok) {
    logger.warn('The lock-screen cues could not be cancelled.', { code: cancelled.error.code });
  }
}

/** Use case (S4-09, Q6): what the "Resume workout?" prompt shows, read at app start. */
export function createFindResumableWorkout(
  deps: FindResumableWorkoutDependencies,
): FindResumableWorkout {
  const describe = (journal: Journal, now: Instant): ResumableWorkout =>
    Object.freeze({
      kind: journal.header.kind,
      routineName: journal.header.kind === 'timed' ? journal.header.routine.name : null,
      startedAt: journal.header.startedAt,
      elapsed: millisecondsOf(now - journal.header.startedAt),
      stale: isStale(journal, now),
    });
  return async () => {
    const now = deps.clock.now();
    const loaded = deps.journal.load();
    const found = map(loaded, (journal) => (journal === null ? null : describe(journal, now)));
    // App start without a journal: notifications of a crashed workout may still be pending.
    if (loaded.ok && loaded.value === null) {
      await cancelNotifications(deps.notificationScheduler, deps.logger);
    }
    return logged(deps.logger, 'The workout in progress could not be read.', found);
  };
}

export interface ResumeWorkoutDependencies extends WorkoutSessionDependencies {
  readonly slot: WorkoutSlot;
  readonly lastSessionLookup: LastSessionLookup;
}

/** Use case (S4-09): replays a fresh journal into a running session, in the one-workout slot. */
export function createResumeWorkout(deps: ResumeWorkoutDependencies): ResumeWorkout {
  const resume: ResumeWorkout = () =>
    deps.slot.take(async ({ previousDisposal, onDispose }): ReturnType<ResumeWorkout> => {
      const loaded = deps.journal.load();
      if (!loaded.ok) return loaded;
      if (loaded.value === null) return err(noJournal());
      if (isStale(loaded.value, deps.clock.now())) return err(journalStale());
      const { header, entries } = loaded.value;
      if (header.kind === 'quick') {
        await previousDisposal;
        const session = createQuickWorkoutSession(deps, {
          restored: replayQuickJournal(header, entries),
          onDispose,
        });
        return ok(Object.freeze({ kind: 'quick' as const, session }));
      }
      const lastSession = await loadLastSession(
        deps.lastSessionLookup,
        deps.logger,
        header.routine.id,
        header.timeline,
      );
      const replayed = replayTimedJournal({ ...deps, lastSession }, header, entries);
      if (!replayed.ok) return replayed;
      await previousDisposal;
      const notices = await prepareCueOutputs(
        deps.audioCuePlayer,
        deps.speechSynthesizer,
        deps.logger,
      );
      const session = createWorkoutSession(deps, {
        routine: header.routine,
        timeline: header.timeline,
        notices,
        backgroundCues: await readBackgroundCues(deps.getLockScreenCues),
        lastSession,
        restored: replayed.value,
        onDispose,
      });
      return ok(Object.freeze({ kind: 'timed' as const, session }));
    });
  return async () => logged(deps.logger, 'The workout could not be resumed.', await resume());
}

export interface DiscardWorkoutDependencies {
  readonly journal: JournalStore;
  readonly notificationScheduler: NotificationScheduler;
  readonly logger: Logger;
}

/** Use case (S4-09): drops the workout in progress (Discard on the prompt). */
export function createDiscardWorkout(deps: DiscardWorkoutDependencies): DiscardWorkout {
  return async () => {
    await cancelNotifications(deps.notificationScheduler, deps.logger);
    return logged(
      deps.logger,
      'The workout in progress could not be discarded.',
      deps.journal.clear(),
    );
  };
}
