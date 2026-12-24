import * as fc from 'fast-check';

import { toSeconds } from '@shared/domain/duration';

import {
  aCompletedSetLog,
  aCompletedSetLogEntry,
  aSetLogEntry,
  aSkippedSetLog,
} from './set-log.builder';
import { aWorkoutTimeline } from './timeline.arbitrary';
import { aDemoTimeline, aRepsWorkStep, aTimedWorkStep } from './timeline.builder';
import { aWorkoutPlan } from './workout-plan.builder';
import { aSessionSaveFailure, aWorkoutRecord, aWorkoutSnapshot } from './workout-snapshot.builder';

describe('workout builders (Sprint 3)', () => {
  it('builds the demo plan and its 12-step timeline', () => {
    expect(aWorkoutPlan().build().steps).toHaveLength(11);
    expect(aDemoTimeline().steps).toHaveLength(12);
  });

  it('builds a running snapshot of the first Pushups set by default', () => {
    const snapshot = aWorkoutSnapshot().build();

    expect(snapshot.phase).toBe('work');
    expect(snapshot.current?.kind).toBe('work-timed');
    expect(snapshot.next?.kind).toBe('rest');
    expect([...snapshot.allowedCommands]).toEqual(['pause', 'skip', 'back', 'end']);
  });

  it('moves the snapshot to another demo step and to the last one', () => {
    expect(aWorkoutSnapshot().atDemoStep(3).build().current?.kind).toBe('work-reps');
    expect(aWorkoutSnapshot().atDemoStep(11).build().next).toBeNull();
    expect(() => aWorkoutSnapshot().atDemoStep(12)).toThrow(/no step 12/);
    expect(() => aWorkoutSnapshot().atDemoStep(-1)).toThrow(/countdown/);
  });

  it('arranges timing, position, progress, logs and notices', () => {
    const entry = aSetLogEntry();
    const snapshot = aWorkoutSnapshot()
      .inPhase('paused')
      .withCurrent(aRepsWorkStep())
      .withNext(null)
      .withElapsed(12)
      .withPosition(null)
      .withProgress(0.5)
      .allowing('resume')
      .withLogSheet(aCompletedSetLogEntry())
      .withSetLogs(entry)
      .withNotices('voiceUnavailable')
      .build();

    expect(snapshot).toMatchObject({ phase: 'paused', next: null, position: null, progress: 0.5 });
    expect(snapshot.timing).toEqual({ mode: 'elapsed', elapsed: expect.anything() });
    expect(snapshot.setLogs).toEqual([entry]);
    expect(snapshot.notices).toEqual(['voiceUnavailable']);
  });

  it('builds a countdown timing from remaining and total seconds', () => {
    const timing = aWorkoutSnapshot().withRemaining(15, 40).build().timing;

    expect(timing.mode === 'countdown' && toSeconds(timing.elapsed)).toBe(25);
  });

  it('builds a finished snapshot: completed at 1, ended at the progress so far', () => {
    expect(aWorkoutSnapshot().finished().build()).toMatchObject({ phase: 'finished', progress: 1 });
    const ended = aWorkoutSnapshot()
      .withProgress(0.4)
      .finished(aWorkoutRecord({ endReason: 'ended', totalSeconds: 60, setLogs: [] }))
      .build();
    expect(ended.progress).toBe(0.4);
    expect(ended.record?.endReason).toBe('ended');
    expect(ended.save).toEqual({ status: 'saving' });
  });

  it('builds a running snapshot with lock-screen cues off and no save', () => {
    expect(aWorkoutSnapshot().build()).toMatchObject({ backgroundCues: 'off', save: null });
    expect(aWorkoutSnapshot().withBackgroundCues('on').build().backgroundCues).toBe('on');
  });

  it('builds a save state', () => {
    const failed = { status: 'failed', error: aSessionSaveFailure() } as const;

    expect(aWorkoutSnapshot().finished().withSave(failed).build().save).toBe(failed);
    expect(aSessionSaveFailure().details).toEqual({ cause: 'history.storage' });
  });

  it('builds completed and skipped set logs through the domain factories', () => {
    const step = aTimedWorkStep();

    expect(aCompletedSetLog({ step, values: { reps: 20 }, restTakenSeconds: 20 })).toMatchObject({
      status: 'completed',
      values: { reps: 20 },
    });
    expect(aSkippedSetLog({ stepIndex: 5 }).origin.stepIndex).toBe(5);
  });

  it('generates timelines that start with the countdown', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), (timeline) => {
        expect(timeline.steps[0]?.kind).toBe('countdown');
      }),
      { numRuns: 20 },
    );
  });
});
