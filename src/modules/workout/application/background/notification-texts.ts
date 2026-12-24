import { toSeconds, type Duration } from '@shared/domain/duration';

import type { PlayedStep, StepKind, TimelineStep } from '../../domain/timeline';

/** What one lock-screen notification says. */
export interface NotificationText {
  readonly title: string;
  readonly body: string;
}

/**
 * The lock-screen notification wording (S4-11, Q4, ADR-007 §5): the **only** place with these
 * texts, a **Strategy table** keyed by step kind like `cue-texts.ts` (a new kind adds one entry).
 */
export const NOTIFICATION_TEXTS = Object.freeze({
  workoutComplete: Object.freeze({ title: 'Workout complete', body: 'Well done!' }),
  restIsLast: 'Last rest',
});

const DONE_HINT = 'then tap Done when finished';

type StepOfKind = { readonly [K in StepKind]: Extract<TimelineStep, { readonly kind: K }> };

type StepText<K extends StepKind> = (
  step: StepOfKind[K],
  next: PlayedStep | null,
) => NotificationText;

const secondsText = (duration: Duration): string => `${Math.round(toSeconds(duration))} s`;

const nameOf = (step: PlayedStep): string => ('exercise' in step ? step.exercise.name : 'Rest');

const repsText = (reps: number | null): string => {
  if (reps === null) return 'Until done';
  return reps === 1 ? '1 rep' : `${reps} reps`;
};

const STEP_TEXTS: { readonly [K in StepKind]: StepText<K> } = Object.freeze({
  countdown: (_step, next) => ({
    title: 'Get ready',
    body: next === null ? '' : `First: ${nameOf(next)}`,
  }),
  'work-timed': (step) => ({
    title: `Go: ${step.exercise.name}`,
    body: secondsText(step.duration),
  }),
  // A rep-based step ends when the user taps Done: nothing is planned after it.
  'work-reps': (step) => ({
    title: `Go: ${step.exercise.name}`,
    body: `${repsText(step.reps)}, ${DONE_HINT}`,
  }),
  rest: (step, next) => ({
    title: `Rest · ${secondsText(step.duration)}`,
    body: next === null ? NOTIFICATION_TEXTS.restIsLast : `Next: ${nameOf(next)}`,
  }),
});

const textOf = <K extends StepKind>(
  kind: K,
  step: StepOfKind[K],
  next: PlayedStep | null,
): NotificationText => STEP_TEXTS[kind](step, next);

/** "Go: Squats" / "12 reps, then tap Done…", "Rest · 60 s" / "Next: Squats", … */
export function notificationOf(step: TimelineStep, next: PlayedStep | null): NotificationText {
  return Object.freeze(textOf(step.kind, step, next));
}
