import type { StartRefusedError } from '../application/workout-errors';

/** A start that was refused: either hand over to the resume prompt, or say why in one sentence. */
export type StartRefusal =
  { readonly status: 'unfinished' } | { readonly status: 'failed'; readonly message: string };

const ALREADY_RUNNING = 'Another workout is already running.';
const JOURNAL_UNREADABLE = 'The workout could not be checked. Try again.';

const UNFINISHED: StartRefusal = Object.freeze({ status: 'unfinished' });

/**
 * Maps why no workout may start (R2, B4-2) to what the route does: an unfinished workout is not an
 * error, the Workout tab's "Resume workout?" prompt deals with it; the rest is a readable message.
 */
export function startRefusal(error: StartRefusedError): StartRefusal {
  switch (error.code) {
    case 'workout.unfinishedWorkout':
      return UNFINISHED;
    case 'workout.alreadyRunning':
      return { status: 'failed', message: ALREADY_RUNNING };
    case 'workout.journalStorage':
      return { status: 'failed', message: JOURNAL_UNREADABLE };
  }
}
