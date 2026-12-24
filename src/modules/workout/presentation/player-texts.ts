import type { DurationEstimate } from '@modules/routines';
import { distanceDisplayUnit, type UnitPreferences } from '@modules/settings';
import { distanceIn, type Distance } from '@shared/domain/distance';
import { toSeconds } from '@shared/domain/duration';
import { weightIn, type Weight } from '@shared/domain/weight';
import { countText, formatClock, formatDecimal, formatDurationProse } from '@shared/ui';

import type { StepTiming } from '../domain/engine-state';
import type { StepPosition } from '../domain/position';
import type { SessionDurations } from '../domain/session-record';
import type { SetLog, SetLogValues } from '../domain/set-log';
import type { PlayedStep, RoundPosition, SetPosition, TimelineStep } from '../domain/timeline';
import type { SessionSaveState } from '../application/session/session-save-state';
import type { SetLogEntry, WorkoutSnapshot } from '../application/session/workout-snapshot';

import type { StepDisplayProps } from './step-display';
import type { SummarySave, SummaryTotal } from './workout-summary-view';

/**
 * UI-only texts of the player (A8): every number comes from the session snapshot; these functions
 * only put it into words and the preferred units. No time math beyond rounding for display.
 */

const COUNTDOWN_TITLE = 'Get ready';
const REST_TITLE = 'Rest';
const LAST_STEP = 'Last step';
const UNTIL_DONE = 'Until done';
const NEXT_PREFIX = 'Next: ';
const DETAIL_SEPARATOR = ' · ';
const NO_VALUES = 'Done';
const SKIPPED = 'Skipped';
const PROGRESS_LABEL = 'Workout progress';
const PERCENT = 100;
const SECONDS_PER_MINUTE = 60;
const ABOUT = 'about';

export function stepTitle(step: TimelineStep): string {
  switch (step.kind) {
    case 'countdown':
      return COUNTDOWN_TITLE;
    case 'rest':
      return REST_TITLE;
    case 'work-timed':
    case 'work-reps':
      return step.exercise.name;
  }
}

/** Remaining time rounds up (0:00 only when really over), elapsed time rounds down. */
export function clockText(timing: StepTiming): { readonly text: string; readonly caption: string } {
  switch (timing.mode) {
    case 'countdown':
      return { text: formatClock(Math.ceil(toSeconds(timing.remaining))), caption: 'remaining' };
    case 'elapsed':
      return { text: formatClock(Math.floor(toSeconds(timing.elapsed))), caption: 'elapsed' };
    case 'none':
      return { text: formatClock(0), caption: 'remaining' };
  }
}

const setText = (set: SetPosition | null): readonly string[] =>
  set === null ? [] : [`Set ${set.number}/${set.of}`];

const roundText = ({ number, of }: RoundPosition): string => `Round ${number}/${of}`;

/** "Set 2/4", "Round 2/3" per repeating block, "Step 7 of 11"; none for the lead-in. */
export function counterTexts(position: StepPosition | null): readonly string[] {
  if (position === null) return [];
  return [
    ...setText(position.set),
    ...position.rounds.map(roundText),
    `Step ${position.number} of ${position.of}`,
  ];
}

const weightText = (weight: Weight, units: UnitPreferences): string =>
  `${formatDecimal(weightIn(weight, units.weight))} ${units.weight}`;

const distanceText = (distance: Distance, units: UnitPreferences): string => {
  const unit = distanceDisplayUnit(distance, units.distance);
  return `${formatDecimal(distanceIn(distance, unit))} ${unit}`;
};

const repsText = (reps: number | null): string =>
  reps === null ? UNTIL_DONE : `${reps} ${reps === 1 ? 'rep' : 'reps'}`;

/** Targets of a rep-based step; a timed step shows its countdown instead. */
export function targetTexts(step: TimelineStep, units: UnitPreferences): readonly string[] {
  if (step.kind !== 'work-reps') return [];
  const { weight, distance } = step.target;
  return [
    repsText(step.reps),
    ...(weight === undefined ? [] : [weightText(weight, units)]),
    ...(distance === undefined ? [] : [distanceText(distance, units)]),
  ];
}

function nextDetail(step: PlayedStep, units: UnitPreferences): string {
  switch (step.kind) {
    case 'rest':
      return `${REST_TITLE} ${formatDurationProse(toSeconds(step.duration))}`;
    case 'work-timed':
      return [step.exercise.name, formatDurationProse(toSeconds(step.duration))].join(
        DETAIL_SEPARATOR,
      );
    case 'work-reps':
      return [step.exercise.name, ...targetTexts(step, units)].join(DETAIL_SEPARATOR);
  }
}

/** "Next: Squats · 12 reps", "Next: Rest 90 s" or "Last step". */
export function nextText(next: PlayedStep | null, units: UnitPreferences): string {
  return next === null ? LAST_STEP : `${NEXT_PREFIX}${nextDetail(next, units)}`;
}

const displayKind = (step: TimelineStep): StepDisplayProps['kind'] =>
  step.kind === 'countdown' ? 'countdown' : step.kind === 'rest' ? 'rest' : 'work';

/** The step display's props; `null` while no step runs (idle, finished). */
export function playerDisplay(
  snapshot: WorkoutSnapshot,
  units: UnitPreferences,
): StepDisplayProps | null {
  const { current } = snapshot;
  if (current === null) return null;
  return {
    kind: displayKind(current),
    title: stepTitle(current),
    clock: clockText(snapshot.timing),
    counters: counterTexts(snapshot.position),
    targets: targetTexts(current, units),
    nextText: nextText(snapshot.next, units),
    progress: { value: snapshot.progress * PERCENT, max: PERCENT, label: PROGRESS_LABEL },
    paused: snapshot.phase === 'paused',
  };
}

/** "Squats, Round 1/3, Set 2/4" (set only when the exercise has several). */
export function setTitle({ step }: SetLogEntry): string {
  return [
    step.exercise.name,
    ...step.rounds.map(roundText),
    ...setText(step.set.of > 1 ? step.set : null),
  ].join(', ');
}

function valueTexts(values: SetLogValues, units: UnitPreferences): readonly string[] {
  return [
    ...(values.reps === null ? [] : [repsText(values.reps)]),
    ...(values.weight === null ? [] : [weightText(values.weight, units)]),
    ...(values.distance === null ? [] : [distanceText(values.distance, units)]),
    ...(values.rpe === null ? [] : [`RPE ${formatDecimal(values.rpe)}`]),
  ];
}

/** "12 reps · 60 kg · RPE 8", "Done" without values, or "Skipped" (also used by History). */
export function setDetail({ log }: { readonly log: SetLog }, units: UnitPreferences): string {
  if (log.status === 'skipped') return SKIPPED;
  const texts = valueTexts(log.values, units);
  return texts.length === 0 ? NO_VALUES : texts.join(DETAIL_SEPARATOR);
}

/** Total, work, rest (when timed) and paused (total − active) time in prose. */
export function summaryTotals(durations: SessionDurations): readonly SummaryTotal[] {
  const prose = (duration: SessionDurations['total']) => formatDurationProse(toSeconds(duration));
  const optional = (label: string, duration: SessionDurations['work']): SummaryTotal[] =>
    duration === null ? [] : [{ label, value: prose(duration) }];
  return [
    { label: 'Total time', value: prose(durations.total) },
    ...optional('Work time', durations.work),
    ...optional('Rest time', durations.rest),
    {
      label: 'Paused time',
      value: formatDurationProse(toSeconds(durations.total) - toSeconds(durations.active)),
    },
  ];
}

/** "about 8 min" (whole minutes from one minute; "about" when rep-based sets are estimated). */
export function estimateText(estimate: DurationEstimate): string {
  const seconds = toSeconds(estimate.total);
  const shown =
    seconds < SECONDS_PER_MINUTE
      ? seconds
      : Math.round(seconds / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE;
  const prose = formatDurationProse(shown);
  return estimate.repBasedStepCount > 0 ? `${ABOUT} ${prose}` : prose;
}

/** "Set 2/4 · Round 1/3" under the exercise name of the log sheet (set only when several). */
export function setSubtitle({ step }: SetLogEntry): string {
  return [...setText(step.set.of > 1 ? step.set : null), ...step.rounds.map(roundText)].join(
    DETAIL_SEPARATOR,
  );
}

const SECONDS_PER_MINUTE_SPOKEN = 60;

/** "20 seconds", "1 minute 30 seconds": words for a screen reader. */
function spokenDuration(seconds: number): string {
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE_SPOKEN);
  const rest = seconds % SECONDS_PER_MINUTE_SPOKEN;
  return [
    ...(minutes > 0 ? [countText(minutes, 'minute')] : []),
    ...(rest > 0 || minutes === 0 ? [countText(rest, 'second')] : []),
  ].join(' ');
}

function stepAnnouncement(step: TimelineStep): string {
  const title = stepTitle(step);
  if (step.kind === 'work-reps') return `${title}, ${repsText(step.reps)}`;
  return `${title}, ${spokenDuration(toSeconds(step.duration))}`;
}

/**
 * What a screen reader says when the step changes or the workout pauses (S3-17): once per change,
 * never per second. "Rest, 20 seconds. Next: Squats · 12 reps".
 */
export function announcementText(snapshot: WorkoutSnapshot, units: UnitPreferences): string | null {
  const { current } = snapshot;
  if (current === null) return null;
  if (snapshot.phase === 'paused') return 'Paused';
  return `${stepAnnouncement(current)}. ${nextText(snapshot.next, units)}`;
}

/** What to tell about saving the finished workout; no save state yet reads as being saved. */
export function summarySave(save: SessionSaveState | null): SummarySave {
  switch (save?.status) {
    case 'saved':
      return { status: 'saved', text: 'Saved to your history', sessionId: save.sessionId };
    case 'failed':
      return { status: 'failed', text: 'This workout could not be saved.' };
    default:
      return { status: 'saving', text: 'Saving to your history' };
  }
}
