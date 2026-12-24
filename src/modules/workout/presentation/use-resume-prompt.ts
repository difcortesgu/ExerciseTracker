import { useCallback } from 'react';

import { useDependency } from '@core/presentation';
import { toSeconds } from '@shared/domain/duration';
import {
  formatDurationProse,
  useRefreshOnReturn,
  useResultLoader,
  type LoadState,
} from '@shared/ui';

import {
  DiscardWorkoutToken,
  FindResumableWorkoutToken,
  SaveInterruptedWorkoutToken,
  type ResumableWorkout,
} from '../application/resume/resume-workout';

const QUICK_WORKOUT = 'Quick workout';

/** What the prompt asks about, or nothing. */
export type ResumeOffer =
  | { readonly kind: 'none' }
  /** A journal within the resume limit: Resume or Discard. */
  | { readonly kind: 'resume'; readonly description: string }
  /** Too old to resume: save it as ended early, or discard (Q6). */
  | { readonly kind: 'stale'; readonly description: string }
  /** The journal cannot be read: it can only be discarded. */
  | { readonly kind: 'corrupt' };

export interface ResumePromptView {
  readonly offer: ResumeOffer;
  /** Discards the journal. */
  readonly discard: () => Promise<void>;
  /** Saves a stale journal as an ended-early session. */
  readonly saveAsEnded: () => Promise<void>;
}

const NONE: ResumeOffer = Object.freeze({ kind: 'none' });

/** "Demo circuit, 12 min so far". */
export function describeResumable(workout: ResumableWorkout): string {
  const name = workout.routineName ?? QUICK_WORKOUT;
  return `${name}, ${formatDurationProse(toSeconds(workout.elapsed))} so far`;
}

/**
 * View model (MVVM) of the resume prompt (S4-19): asks `FindResumableWorkout` when the Workout
 * tab is shown (the app's first screen, and again on return), discards through `DiscardWorkout`
 * and saves a stale one through `SaveInterruptedWorkout`. Whether a journal is resumable, stale or
 * corrupt is the use cases' decision.
 */
export function useResumePrompt(): ResumePromptView {
  const find = useDependency(FindResumableWorkoutToken);
  const discardWorkout = useDependency(DiscardWorkoutToken);
  const saveInterrupted = useDependency(SaveInterruptedWorkoutToken);
  const { state, reload } = useResultLoader(find);
  useRefreshOnReturn(reload);

  const discard = useCallback(async () => {
    if ((await discardWorkout()).ok) reload();
  }, [discardWorkout, reload]);
  const saveAsEnded = useCallback(async () => {
    if ((await saveInterrupted()).ok) reload();
  }, [saveInterrupted, reload]);

  return { offer: offerOf(state), discard, saveAsEnded };
}

function offerOf(
  state: LoadState<ResumableWorkout | null, { readonly code: string }>,
): ResumeOffer {
  if (state.status === 'failed') {
    return state.error.code === 'workout.journalCorrupt' ? { kind: 'corrupt' } : NONE;
  }
  if (state.status !== 'loaded' || state.value === null) return NONE;
  const description = describeResumable(state.value);
  return state.value.stale ? { kind: 'stale', description } : { kind: 'resume', description };
}
