import { toSeconds, type Duration } from '@shared/domain/duration';

import type { StepKind, TimelineStep } from '../../domain/timeline';

/**
 * The voice cue wording (S3-12, A6, ADR-006 §T3): the **only** place with cue texts. Step starts
 * are a text table keyed by step kind (a new kind adds one entry); the voice language is `en-US`
 * (Q12), set on the speech adapter by the composition root.
 */
export const CUE_TEXTS = Object.freeze({
  paused: 'Paused',
  resumed: 'Go',
  workoutComplete: 'Workout complete',
});

const REST = 'Rest';
const GET_READY = 'Get ready';

type StepOfKind = { readonly [K in StepKind]: Extract<TimelineStep, { readonly kind: K }> };

type StepStartedText<K extends StepKind> = (
  step: StepOfKind[K],
  next: TimelineStep | null,
) => string;

const secondsText = (duration: Duration): string => {
  const seconds = Math.round(toSeconds(duration));
  return seconds === 1 ? '1 second' : `${seconds} seconds`;
};

/** What the next step is called in "Next: …" / "First: …". */
const nameOf = (step: TimelineStep): string => ('exercise' in step ? step.exercise.name : REST);

const withNext = (prefix: string, label: string, next: TimelineStep | null): string =>
  next === null ? prefix : `${prefix}. ${label}: ${nameOf(next)}`;

/** Step-start wording per kind. */
const STEP_STARTED_TEXTS: { readonly [K in StepKind]: StepStartedText<K> } = Object.freeze({
  countdown: (_step, next) => withNext(GET_READY, 'First', next),
  'work-timed': (step) => `${step.exercise.name}, ${secondsText(step.duration)}`,
  'work-reps': (step) =>
    `${step.exercise.name}, ${step.reps === null ? 'until done' : `${step.reps} reps`}`,
  rest: (_step, next) => withNext(REST, 'Next', next),
});

const textOf = <K extends StepKind>(
  kind: K,
  step: StepOfKind[K],
  next: TimelineStep | null,
): string => STEP_STARTED_TEXTS[kind](step, next);

/** "Pushups, 40 seconds", "Squats, 12 reps", "Rest. Next: Squats", "Get ready. First: Pushups"… */
export function stepStartedText(step: TimelineStep, next: TimelineStep | null): string {
  return textOf(step.kind, step, next);
}
