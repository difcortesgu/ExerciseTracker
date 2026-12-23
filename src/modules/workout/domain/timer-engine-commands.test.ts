import { toSeconds } from '@shared/domain/duration';
import { aDemoTimeline, aRepsWorkStep, aTimeline } from '@test/builders/timeline.builder';
import { anEngine, at, play, secondsAfterStart, started } from '@test/support/workout-engine';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import type { EngineState, Phase } from './engine-state';
import type { PlayerCommandType } from './player-commands';

const engine = anEngine();
const demo = aDemoTimeline();

const runOf = (state: { readonly phase: Phase }) => ('run' in state.phase ? state.phase.run : null);
const lastCompletion = (state: EngineState) => {
  const completion = state.completions.at(-1);
  return (
    completion && {
      stepIndex: completion.stepIndex,
      outcome: completion.outcome,
      endedAt: secondsAfterStart(completion.endedAt),
      active: toSeconds(completion.activeDuration),
    }
  );
};
const rejects = (state: EngineState, type: PlayerCommandType, seconds: number) => {
  const error = unwrapErr(engine.apply(state, { type }, at(seconds)));
  expect(error.code).toBe('workout.commandNotAllowed');
  return error;
};

describe('pause and resume (S3-07)', () => {
  it('pauses the running step and announces it', () => {
    const { state, events } = play(engine, started(engine, demo), [['pause', 10]]);

    expect(state.phase).toEqual({ name: 'paused', run: runOf(state), pausedAt: at(10) });
    expect(events.at(-1)).toEqual({ type: 'WorkoutPaused', at: at(10), stepIndex: 1 });
  });

  it('resumes where it stopped: the step and everything after it end later by the pause', () => {
    const { state, events } = play(engine, started(engine, demo), [
      ['pause', 10],
      ['resume', 70],
    ]);

    expect(state.phase.name).toBe('work');
    expect(toSeconds(state.pausedTotal)).toBe(60);
    expect(events.slice(-2)).toEqual([
      { type: 'WorkoutPaused', at: at(10), stepIndex: 1 },
      { type: 'WorkoutResumed', at: at(70), stepIndex: 1 },
    ]);
    expect(engine.advanceTo(state, at(104.9)).state.phase.name).toBe('work');
    expect(runOf(engine.advanceTo(state, at(106)).state)).toMatchObject({ startedAt: at(105) });
  });

  it('pauses the countdown and rep-based steps too (A5)', () => {
    expect(started(engine, demo, [['pause', 1]]).phase.name).toBe('paused');
    const reps = started(engine, aTimeline(aRepsWorkStep()), [
      ['pause', 8],
      ['resume', 20],
    ]);
    const timing = engine.timing(reps, at(22));
    expect(timing.mode === 'elapsed' && toSeconds(timing.elapsed)).toBe(5);
  });
});

describe('skip (S3-07)', () => {
  it('starts the next step at now and marks the skipped step', () => {
    const state = started(engine, demo, [['skip', 10]]);

    expect(lastCompletion(state)).toEqual({
      stepIndex: 1,
      outcome: 'skipped',
      endedAt: 10,
      active: 5,
    });
    expect(runOf(state)).toMatchObject({ stepIndex: 2, startedAt: at(10) });
  });

  it('skips the countdown straight into the first step', () => {
    expect(runOf(started(engine, demo, [['skip', 2]]))).toMatchObject({
      stepIndex: 1,
      startedAt: at(2),
    });
  });

  it('finishes as completed when the last step is skipped', () => {
    const state = started(engine, aTimeline(aRepsWorkStep()), [['skip', 7]]);

    expect(state.phase).toEqual({ name: 'finished', reason: 'completed', at: at(7) });
  });
});

describe('done (S3-07, Q5)', () => {
  it('completes a rep-based step and starts the next step at now', () => {
    const state = started(engine, demo, [['done', 70]]);

    expect(lastCompletion(state)).toEqual({
      stepIndex: 3,
      outcome: 'completed',
      endedAt: 70,
      active: 5,
    });
    expect(runOf(state)).toMatchObject({ stepIndex: 4, startedAt: at(70) });
  });

  it('is rejected on any other kind, with the command and phase, and changes nothing', () => {
    const state = started(engine, demo);

    expect(rejects(state, 'done', 10).details).toEqual({ command: 'done', phase: 'work' });
  });

  it('is rejected while paused (resume first)', () => {
    expect(rejects(started(engine, demo, [['pause', 66]]), 'done', 67).details).toEqual({
      command: 'done',
      phase: 'paused',
    });
  });
});

describe('back (S3-07, Q7)', () => {
  it('goes to the previous step with its full duration within the first 3 s', () => {
    const state = started(engine, demo, [['back', 47]]);

    expect(lastCompletion(state)).toMatchObject({ stepIndex: 2, outcome: 'skipped' });
    expect(runOf(state)).toMatchObject({ stepIndex: 1, startedAt: at(47) });
    expect(engine.advanceTo(state, at(86.9)).state.phase.name).toBe('work');
  });

  it('restarts the current step once it has run 3 s or more', () => {
    expect(runOf(started(engine, demo, [['back', 48]]))).toMatchObject({
      stepIndex: 2,
      startedAt: at(48),
    });
  });

  it('restarts the first work step and the countdown (no step before them)', () => {
    expect(runOf(started(engine, demo, [['back', 6]]))).toMatchObject({
      stepIndex: 1,
      startedAt: at(6),
    });
    expect(runOf(started(engine, demo, [['back', 1]]))).toMatchObject({
      stepIndex: 0,
      startedAt: at(1),
    });
  });

  it('measures the 3 s without the pauses', () => {
    const state = started(engine, demo, [
      ['pause', 46],
      ['resume', 60],
      ['back', 61],
    ]);

    expect(runOf(state)).toMatchObject({ stepIndex: 1, startedAt: at(61) });
  });
});

describe('skip and back while paused (S3-07)', () => {
  it('moves to the next step and stays paused with its full time', () => {
    const state = started(engine, demo, [
      ['pause', 10],
      ['skip', 30],
    ]);

    expect(state.phase).toEqual({ name: 'paused', run: runOf(state), pausedAt: at(30) });
    expect(runOf(state)).toMatchObject({ stepIndex: 2, startedAt: at(30) });
    expect(lastCompletion(state)).toEqual({
      stepIndex: 1,
      outcome: 'skipped',
      endedAt: 30,
      active: 5,
    });
    expect(toSeconds(state.pausedTotal)).toBe(20);
    const timing = engine.timing(state, at(90));
    expect(timing.mode === 'countdown' && toSeconds(timing.remaining)).toBe(20);
  });

  it('goes back and stays paused', () => {
    const state = started(engine, demo, [
      ['pause', 46],
      ['back', 50],
    ]);

    expect(state.phase.name).toBe('paused');
    expect(runOf(state)).toMatchObject({ stepIndex: 1, startedAt: at(50) });
  });
});

describe('end (S3-07, Q9)', () => {
  it('finishes as ended at now and starts no further step', () => {
    const state = started(engine, demo, [['end', 20]]);

    expect(state.phase).toEqual({ name: 'finished', reason: 'ended', at: at(20) });
    expect(engine.advanceTo(state, at(500)).events).toEqual([]);
  });

  it('counts the open pause when ending while paused', () => {
    const state = started(engine, demo, [
      ['pause', 20],
      ['end', 50],
    ]);

    expect(toSeconds(state.pausedTotal)).toBe(30);
  });
});

describe('illegal commands (S3-07)', () => {
  it.each<[string, () => EngineState, PlayerCommandType]>([
    ['end while idle', () => engine.idle(demo), 'end'],
    ['pause while idle', () => engine.idle(demo), 'pause'],
    ['start twice', () => started(engine, demo), 'start'],
    ['resume while running', () => started(engine, demo), 'resume'],
    ['pause twice', () => started(engine, demo, [['pause', 2]]), 'pause'],
    ['anything after finished', () => started(engine, demo, [['end', 2]]), 'skip'],
  ])('rejects %s and leaves the state unchanged', (_, state, type) => {
    const before = state();

    expect(rejects(before, type, 3).details).toEqual({ command: type, phase: before.phase.name });
  });
});

describe('command log and replay (S3-07)', () => {
  const script = [
    ['skip', 1],
    ['pause', 10],
    ['resume', 25],
    ['back', 26],
    ['done', 120],
    ['end', 130],
  ] as const;

  it('records every accepted command with its instant', () => {
    const state = started(engine, demo, script);

    expect(
      state.commandLog.map(({ command, at: instant }) => [
        command.type,
        secondsAfterStart(instant),
      ]),
    ).toEqual([['start', 0], ...script]);
  });

  it('rebuilds the same state from the log', () => {
    const state = started(engine, demo, script);

    expect(unwrap(engine.replay(demo, state.commandLog))).toEqual(state);
  });

  it('refuses a log with a command its phase does not accept', () => {
    const log = [{ command: { type: 'resume' as const }, at: at(0) }];

    expect(unwrapErr(engine.replay(demo, log)).code).toBe('workout.commandNotAllowed');
  });
});

describe('allowedCommands (S3-07, S3-18)', () => {
  it.each<[string, () => EngineState, readonly PlayerCommandType[]]>([
    ['idle', () => engine.idle(demo), ['start']],
    ['countdown', () => started(engine, demo), ['pause', 'skip', 'back', 'end']],
    [
      'rep-based step',
      () =>
        started(engine, demo, [
          ['skip', 1],
          ['skip', 2],
          ['skip', 3],
        ]),
      ['pause', 'skip', 'back', 'done', 'end'],
    ],
    ['paused', () => started(engine, demo, [['pause', 1]]), ['resume', 'skip', 'back', 'end']],
    ['finished', () => started(engine, demo, [['end', 1]]), []],
  ])('lists what the %s phase accepts', (_, state, expected) => {
    expect([...engine.allowedCommands(state())].sort()).toEqual([...expected].sort());
  });
});
