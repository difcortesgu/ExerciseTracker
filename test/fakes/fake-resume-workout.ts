import type {
  DiscardWorkout,
  FindResumableWorkout,
  ResumableWorkout,
  ResumedWorkout,
  ResumeJournalError,
  ResumeWorkout,
  SaveInterruptedWorkout,
} from '@modules/workout/application/resume/resume-workout';
import { domainError } from '@shared/domain/domain-error';
import { durationFromSeconds } from '@shared/domain/duration';
import { parseSessionId } from '@shared/domain/ids';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { err, ok } from '@shared/domain/result';

import { unwrap } from '../support/unwrap';

/** A journal of a routine workout started 12 minutes ago, still fresh enough to resume. */
export const aResumableWorkout = (overrides: Partial<ResumableWorkout> = {}): ResumableWorkout =>
  Object.freeze({
    kind: 'timed',
    routineName: 'Demo circuit',
    startedAt: unwrap(instantFromEpochMilliseconds(1_767_225_600_000)),
    elapsed: unwrap(durationFromSeconds(720)),
    stale: false,
    ...overrides,
  });

/**
 * Fake of the resume use cases (S4-09, S4-19) for screen tests: one journal that
 * `findResumableWorkout` describes, `resumeWorkout` turns into the arranged session,
 * `discardWorkout` / `saveInterruptedWorkout` remove. Calls are counted; a corrupt journal can be
 * arranged.
 */
export class FakeResumeWorkout {
  private current: ResumableWorkout | null;
  private corrupt = false;
  discards = 0;
  resumes = 0;
  interruptedSaves = 0;

  constructor(
    resumable: ResumableWorkout | null,
    private readonly resumed: ResumedWorkout | null = null,
  ) {
    this.current = resumable;
  }

  /** The journal cannot be read (`workout.journalCorrupt`) until it is discarded. */
  makeCorrupt(): void {
    this.corrupt = true;
  }

  readonly findResumableWorkout: FindResumableWorkout = () =>
    Promise.resolve(this.corrupt ? err(corruptJournal()) : ok(this.current));

  readonly resumeWorkout: ResumeWorkout = () => {
    this.resumes += 1;
    return Promise.resolve(
      this.resumed === null
        ? err(domainError('workout.noJournal', 'There is no workout in progress to resume.'))
        : ok(this.resumed),
    );
  };

  readonly discardWorkout: DiscardWorkout = () => {
    this.discards += 1;
    this.current = null;
    this.corrupt = false;
    return Promise.resolve(ok(undefined));
  };

  readonly saveInterruptedWorkout: SaveInterruptedWorkout = () => {
    this.interruptedSaves += 1;
    this.current = null;
    return Promise.resolve(ok(unwrap(parseSessionId('interrupted-1'))));
  };
}

function corruptJournal(): ResumeJournalError {
  return domainError('workout.journalCorrupt', 'The journal cannot be read.');
}
