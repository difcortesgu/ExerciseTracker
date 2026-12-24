import { anEstimate } from '@test/builders/routine-dtos.builder';
import { createDistance } from '@shared/domain/distance';
import { createWeight } from '@shared/domain/weight';
import {
  aRepsWorkStep,
  aRestTimelineStep,
  aRound,
  aTimelineExercise,
  aTimedWorkStep,
} from '@test/builders/timeline.builder';
import { aCompletedSetLog, aSetLogEntry, aSkippedSetLog } from '@test/builders/set-log.builder';
import { parseSessionId } from '@shared/domain/ids';
import {
  aSessionSaveFailure,
  aWorkoutRecord,
  aWorkoutSnapshot,
} from '@test/builders/workout-snapshot.builder';
import { unwrap } from '@test/support/unwrap';

import {
  announcementText,
  clockText,
  estimateText,
  counterTexts,
  nextText,
  playerDisplay,
  setDetail,
  setSubtitle,
  setTitle,
  stepTitle,
  summarySave,
  summaryTotals,
  targetTexts,
} from './player-texts';

const METRIC = { weight: 'kg', distance: 'metric' } as const;
const IMPERIAL = { weight: 'lb', distance: 'imperial' } as const;
const demo = (index: number) => aWorkoutSnapshot().atDemoStep(index).build();

describe('player texts', () => {
  it('names the step: exercise, "Rest" or "Get ready"', () => {
    expect(stepTitle(aTimedWorkStep())).toBe('Pushups');
    expect(stepTitle(aRestTimelineStep())).toBe('Rest');
    expect(stepTitle(unwrap(requireCurrent(demo(0))))).toBe('Get ready');
  });

  it('shows the remaining time rounded up and the elapsed time rounded down', () => {
    const counting = aWorkoutSnapshot().withRemaining(39.2, 40).build().timing;
    const elapsed = aWorkoutSnapshot().withElapsed(65.9).build().timing;

    expect(clockText(counting)).toEqual({ text: '0:40', caption: 'remaining' });
    expect(clockText(elapsed)).toEqual({ text: '1:05', caption: 'elapsed' });
    expect(clockText({ mode: 'none' })).toEqual({ text: '0:00', caption: 'remaining' });
  });

  it('lists set, round and step counters, and none for the lead-in countdown', () => {
    const position = {
      number: 7,
      of: 11,
      rounds: [aRound('outer', 1, 2), aRound('circuit', 2, 3)],
      set: { number: 2, of: 4 },
    };

    expect(counterTexts(position)).toEqual(['Set 2/4', 'Round 1/2', 'Round 2/3', 'Step 7 of 11']);
    expect(counterTexts(null)).toEqual([]);
  });

  it('shows the targets of a rep-based step in the preferred units', () => {
    const weight = unwrap(createWeight(60, 'kg'));
    const distance = unwrap(createDistance(400, 'm'));
    const step = aRepsWorkStep({ reps: 12, target: { reps: 12, weight, distance } });

    expect(targetTexts(step, METRIC)).toEqual(['12 reps', '60 kg', '400 m']);
    expect(targetTexts(step, IMPERIAL)).toEqual(['12 reps', '132.28 lb', '0.25 mi']);
    expect(targetTexts(aRepsWorkStep({ reps: null }), METRIC)).toEqual(['Until done']);
    expect(targetTexts(aTimedWorkStep(), METRIC)).toEqual([]);
  });

  it('describes the next step or "Last step"', () => {
    expect(nextText(null, METRIC)).toBe('Last step');
    expect(nextText(aRestTimelineStep({ seconds: 90 }), METRIC)).toBe('Next: Rest 1 min 30 s');
    expect(nextText(aTimedWorkStep({ seconds: 40 }), METRIC)).toBe('Next: Pushups · 40 s');
    expect(nextText(aRepsWorkStep({ reps: 12 }), METRIC)).toBe('Next: Bodyweight Squat · 12 reps');
    expect(nextText(aRepsWorkStep({ reps: null }), METRIC)).toBe(
      'Next: Bodyweight Squat · Until done',
    );
  });

  it('builds the step display from the snapshot', () => {
    const snapshot = aWorkoutSnapshot()
      .atDemoStep(1)
      .withRemaining(30, 40)
      .withProgress(0.25)
      .build();

    expect(playerDisplay(snapshot, METRIC)).toMatchObject({
      kind: 'work',
      title: 'Pushups',
      clock: { text: '0:30', caption: 'remaining' },
      counters: ['Round 1/3', 'Step 1 of 11'],
      nextText: 'Next: Rest 20 s',
      paused: false,
      progress: { value: 25, max: 100, label: 'Workout progress' },
    });
    expect(playerDisplay(demo(0), METRIC)?.kind).toBe('countdown');
    expect(playerDisplay(demo(2), METRIC)?.kind).toBe('rest');
    expect(playerDisplay({ ...snapshot, phase: 'paused' }, METRIC)?.paused).toBe(true);
  });

  it('titles and describes set rows for the summary', () => {
    const step = aRepsWorkStep({
      exercise: aTimelineExercise('bodyweight-squat', 'Bodyweight Squat', ['reps', 'weight']),
      set: { number: 2, of: 4 },
      rounds: [aRound('circuit', 1, 3)],
    });
    const weight = unwrap(createWeight(60, 'kg'));
    const values = { reps: 12, weight, rpe: 8 };
    const done = aSetLogEntry(step, aCompletedSetLog({ step, values }));
    const bare = aSetLogEntry(step, aCompletedSetLog({ step, values: { reps: null } }));
    const skipped = aSetLogEntry(step, aSkippedSetLog({ step }));

    expect(setTitle(done)).toBe('Bodyweight Squat, Round 1/3, Set 2/4');
    expect(setDetail(done, METRIC)).toBe('12 reps · 60 kg · RPE 8');
    expect(setDetail(done, IMPERIAL)).toBe('12 reps · 132.28 lb · RPE 8');
    expect(setDetail(bare, METRIC)).toBe('Done');
    expect(setDetail(skipped, METRIC)).toBe('Skipped');
  });

  it('rounds the estimate of a routine to whole minutes, "about" when rep-based sets are guessed', () => {
    const exactly = (total: number) =>
      anEstimate().seconds({ exact: total, estimated: 0, repBasedStepCount: 0 }).build();

    expect(estimateText(anEstimate().build())).toBe('about 8 min');
    expect(estimateText(exactly(230))).toBe('4 min');
    expect(estimateText(exactly(45))).toBe('45 s');
  });

  it('names the set and round of a log sheet', () => {
    const several = aRepsWorkStep({ set: { number: 2, of: 4 }, rounds: [aRound('circuit', 1, 3)] });
    const single = aRepsWorkStep({ rounds: [aRound('circuit', 2, 3)] });

    expect(setSubtitle(aSetLogEntry(several))).toBe('Set 2/4 · Round 1/3');
    expect(setSubtitle(aSetLogEntry(single))).toBe('Round 2/3');
  });

  it('announces a step change once, with its duration and what comes next', () => {
    const rest = aWorkoutSnapshot().atDemoStep(2).build();
    const reps = aWorkoutSnapshot().atDemoStep(3).build();
    const long = aWorkoutSnapshot().atDemoStep(4).build();

    expect(announcementText(rest, METRIC)).toBe(
      'Rest, 20 seconds. Next: Bodyweight Squat · 12 reps',
    );
    expect(announcementText(reps, METRIC)).toBe('Bodyweight Squat, 12 reps. Next: Rest 1 min 30 s');
    expect(announcementText(long, METRIC)).toMatch(/^Rest, 1 minute 30 seconds\. Next: /);
    expect(announcementText({ ...rest, phase: 'paused' }, METRIC)).toBe('Paused');
    expect(announcementText(aWorkoutSnapshot().withCurrent(null).build(), METRIC)).toBeNull();
    expect(playerDisplay(aWorkoutSnapshot().withCurrent(null).build(), METRIC)).toBeNull();
  });

  it('lists the totals of a record in prose', () => {
    expect(summaryTotals(aWorkoutRecord().durations)).toEqual([
      { label: 'Total time', value: '8 min' },
      { label: 'Work time', value: '5 min' },
      { label: 'Rest time', value: '2 min 50 s' },
      { label: 'Paused time', value: '10 s' },
    ]);
  });
});

function requireCurrent(snapshot: ReturnType<typeof demo>) {
  return snapshot.current === null
    ? { ok: false as const, error: new Error('The snapshot has no current step.') }
    : { ok: true as const, value: snapshot.current };
}

describe('summarySave (S4-20)', () => {
  it('reads a workout without a save state, or being saved, as saving', () => {
    expect(summarySave(null)).toEqual({ status: 'saving', text: 'Saving to your history' });
    expect(summarySave({ status: 'saving' }).status).toBe('saving');
  });

  it('says when it is saved and when it could not be', () => {
    const sessionId = unwrap(parseSessionId('saved-1'));

    expect(summarySave({ status: 'saved', sessionId })).toEqual({
      status: 'saved',
      text: 'Saved to your history',
      sessionId,
    });
    expect(summarySave({ status: 'failed', error: aSessionSaveFailure() })).toEqual({
      status: 'failed',
      text: 'This workout could not be saved.',
    });
  });
});
