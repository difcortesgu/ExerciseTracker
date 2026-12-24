import { seconds } from '@test/builders/builder-support';
import {
  aRepsWorkStep,
  aRestTimelineStep,
  aTimedWorkStep,
  aTimeline,
  aTimelineExercise,
} from '@test/builders/timeline.builder';
import { unwrap } from '@test/support/unwrap';
import { at } from '@test/support/workout-engine';

import type { StepOutcome } from './engine-state';
import { EMPTY_LAST_SESSION } from './last-session-logs';
import { EMPTY_SET_LOG_VALUES } from './set-log';
import {
  closeSheet,
  EMPTY_SET_LOG_BOOK,
  recordEvent,
  replaceSetLogValues,
  sheetEntryOf,
  type SetLogBook,
  type SetLogRules,
} from './set-log-book';
import { DEFAULT_PREFILL_CHAIN, type PrefillStrategy } from './set-log-prefill';
import { BUILT_IN_STEP_KINDS, createStepKindRegistry } from './step-kind';
import type { WorkoutEvent } from './workout-events';

const pushups = aTimedWorkStep({
  exercise: aTimelineExercise('pushups', 'Pushups', ['reps', 'weight']),
  target: { reps: 15 },
});
const rest = aRestTimelineStep({ seconds: 20 });
const squats = aRepsWorkStep({ reps: 12 });
// 0 countdown · 1 Pushups · 2 Rest · 3 Squats
const timeline = aTimeline(pushups, rest, squats);
const rules: SetLogRules = {
  timeline,
  registry: createStepKindRegistry(BUILT_IN_STEP_KINDS),
  prefillChain: DEFAULT_PREFILL_CHAIN,
  lastSession: EMPTY_LAST_SESSION,
};

const completed = (
  stepIndex: number,
  options: { outcome?: StepOutcome; activeSeconds?: number; at?: number } = {},
): WorkoutEvent => ({
  type: 'StepCompleted',
  at: at(options.at ?? 10),
  stepIndex,
  outcome: options.outcome ?? 'completed',
  activeDuration: seconds(options.activeSeconds ?? 40),
});

const apply = (
  events: readonly WorkoutEvent[],
  book: SetLogBook = EMPTY_SET_LOG_BOOK,
  fresh = true,
  bookRules: SetLogRules = rules,
): SetLogBook =>
  events.reduce((current, event) => recordEvent(current, event, bookRules, fresh), book);

describe('the set-log book (S3-10, S4-03)', () => {
  it('starts empty with no sheet', () => {
    expect(EMPTY_SET_LOG_BOOK.entries).toEqual([]);
    expect(EMPTY_SET_LOG_BOOK.completionOrder).toEqual([]);
    expect(sheetEntryOf(EMPTY_SET_LOG_BOOK)).toBeNull();
  });

  describe('a completed work step', () => {
    it('adds a log prefilled by the chain with the measured duration', () => {
      const book = apply([completed(1, { activeSeconds: 38 })]);

      const [entry] = book.entries;
      expect(entry?.stepIndex).toBe(1);
      expect(entry?.fields).toEqual(['weight', 'reps', 'rpe']);
      expect(entry?.log).toMatchObject({
        status: 'completed',
        values: { reps: 15, weight: null },
        duration: seconds(38),
        restTaken: null,
        completedAt: at(10),
      });
    });

    it('opens the log sheet when the event is fresh', () => {
      const book = apply([completed(1)]);

      expect(book.sheet).toBe(1);
      expect(sheetEntryOf(book)?.stepIndex).toBe(1);
    });

    it('opens no sheet when the event is not fresh (catch-up)', () => {
      const book = apply([completed(1)], EMPTY_SET_LOG_BOOK, false);

      expect(book.sheet).toBeNull();
      expect(book.entries).toHaveLength(1);
    });

    it('falls back to empty values when the prefill is not valid for the exercise', () => {
      const invalid: PrefillStrategy = {
        name: 'InvalidPrefill',
        fill: (values) => ({ ...values, reps: 1.5 }),
      };

      const book = apply([completed(1)], EMPTY_SET_LOG_BOOK, true, {
        ...rules,
        prefillChain: [invalid],
      });

      expect(book.entries[0]?.log).toMatchObject({ values: EMPTY_SET_LOG_VALUES });
    });
  });

  it('adds a skipped log without values and without a sheet', () => {
    const book = apply([completed(1, { outcome: 'skipped' })]);

    expect(book.entries[0]?.log).toEqual(
      expect.objectContaining({ status: 'skipped', exerciseId: pushups.exercise.id }),
    );
    expect(book.sheet).toBeNull();
  });

  it('keeps one log per step: the latest completion wins after Back', () => {
    const book = apply([
      completed(1, { activeSeconds: 10, at: 10 }),
      completed(1, { activeSeconds: 30, at: 50 }),
    ]);

    expect(book.entries).toHaveLength(1);
    expect(book.entries[0]?.log).toMatchObject({ duration: seconds(30), completedAt: at(50) });
  });

  it('lists entries in timeline order and keeps the completion order', () => {
    const book = apply([completed(3), completed(1)]);

    expect(book.entries.map((entry) => entry.stepIndex)).toEqual([1, 3]);
    expect(book.completionOrder.map((entry) => entry.stepIndex)).toEqual([3, 1]);
  });

  describe('a completed rest', () => {
    it('fills restTaken of the completed set right before it', () => {
      const book = apply([completed(1), completed(2, { activeSeconds: 22 })]);

      expect(book.entries[0]?.log).toMatchObject({ restTaken: seconds(22) });
      expect(book.sheet).toBe(1);
    });

    it('leaves a skipped set before it without rest', () => {
      const book = apply([completed(1, { outcome: 'skipped' }), completed(2)]);

      expect(book.entries[0]?.log).not.toHaveProperty('restTaken');
    });
  });

  it('ignores the completed lead-in countdown', () => {
    expect(apply([completed(0)])).toBe(EMPTY_SET_LOG_BOOK);
  });

  describe('closing the sheet', () => {
    const open = apply([completed(1)]);

    it('closes when the next set starts', () => {
      const book = recordEvent(
        open,
        { type: 'StepStarted', at: at(11), stepIndex: 3, step: squats, next: null },
        rules,
        true,
      );

      expect(book.sheet).toBeNull();
    });

    it('stays open when a rest starts', () => {
      const book = recordEvent(
        open,
        { type: 'StepStarted', at: at(11), stepIndex: 2, step: rest, next: squats },
        rules,
        true,
      );

      expect(book).toBe(open);
    });

    it('closes when the workout finishes', () => {
      const book = recordEvent(
        open,
        { type: 'WorkoutFinished', at: at(11), reason: 'ended' },
        rules,
        true,
      );

      expect(book.sheet).toBeNull();
    });

    it('ignores other events', () => {
      expect(
        recordEvent(open, { type: 'WorkoutPaused', at: at(11), stepIndex: 1 }, rules, true),
      ).toBe(open);
    });

    it('closeSheet keeps the logs and returns the same book when nothing is open', () => {
      const closed = closeSheet(open);

      expect(closed.entries).toEqual(open.entries);
      expect(closeSheet(closed)).toBe(closed);
    });
  });

  describe('replacing the values of a set', () => {
    const book = apply([completed(1), completed(3, { outcome: 'skipped' })]);

    it('stores validated values for a completed set', () => {
      const replaced = unwrap(
        replaceSetLogValues(book, 1, { ...EMPTY_SET_LOG_VALUES, reps: 20, rpe: 8 }),
      );

      expect(replaced.entries[0]?.log).toMatchObject({ values: { reps: 20, rpe: 8 } });
      expect(replaced.entries[1]).toBe(book.entries[1]);
      expect(replaced.sheet).toBe(book.sheet);
    });

    it('rejects invalid values listing each field and keeps the old log', () => {
      const result = replaceSetLogValues(book, 1, { ...EMPTY_SET_LOG_VALUES, reps: -1, rpe: 11 });

      expect(result).toEqual({
        ok: false,
        error: expect.objectContaining({
          code: 'workout.invalidSetLog',
          issues: [
            { field: 'reps', reason: 'outOfRange' },
            { field: 'rpe', reason: 'outOfRange' },
          ],
        }),
      });
    });

    it.each([
      ['a skipped set', 3],
      ['a step without a log', 2],
    ])('rejects %s as workout.unknownSetLog', (_case, stepIndex) => {
      const result = replaceSetLogValues(book, stepIndex, EMPTY_SET_LOG_VALUES);

      expect(result).toEqual({
        ok: false,
        error: expect.objectContaining({ code: 'workout.unknownSetLog', details: { stepIndex } }),
      });
    });
  });
});
