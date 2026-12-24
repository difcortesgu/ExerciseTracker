import { toSeconds } from '@shared/domain/duration';
import { parseRoutineId, parseSessionId } from '@shared/domain/ids';
import { seconds } from '@test/builders/builder-support';
import { aCompletedSetLog, aSkippedSetLog } from '@test/builders/set-log.builder';
import { aDemoTimeline, aTimedWorkStep, aTimeline } from '@test/builders/timeline.builder';
import { unwrap } from '@test/support/unwrap';
import { anEngine, at, started } from '@test/support/workout-engine';

import { buildQuickSessionRecord, buildSessionRecord, type SessionRoutine } from './session-record';
import { BUILT_IN_STEP_KINDS, createStepKindRegistry } from './step-kind';

const registry = createStepKindRegistry(BUILT_IN_STEP_KINDS);
const engine = anEngine();
const demo = aDemoTimeline();
const id = unwrap(parseSessionId('session-7'));
const routine: SessionRoutine = { id: unwrap(parseRoutineId('routine-demo')), name: 'Demo' };
const setLogs = [aCompletedSetLog({ stepIndex: 1, restTakenSeconds: 20 }), aSkippedSetLog()];

describe('buildSessionRecord (S4-06)', () => {
  const endedEarly = started(engine, demo, [
    ['pause', 15],
    ['resume', 25],
    ['done', 90],
    ['end', 100],
  ]);

  it('records id, routine snapshot, instants and end reason of a finished run', () => {
    const record = buildSessionRecord({ id, routine, state: endedEarly, registry, setLogs });

    expect(record).toMatchObject({
      id,
      routine: { id: routine.id, name: 'Demo' },
      startedAt: at(0),
      endedAt: at(100),
      endReason: 'ended',
    });
  });

  it('measures total, active (pauses excluded), work and rest time', () => {
    const { durations } = buildSessionRecord({ id, routine, state: endedEarly, registry, setLogs });

    expect(toSeconds(durations.total)).toBe(100);
    expect(toSeconds(durations.active)).toBe(90);
    expect(durations.work === null ? null : toSeconds(durations.work)).toBe(55);
    expect(durations.rest === null ? null : toSeconds(durations.rest)).toBe(20);
  });

  it('keeps every set log as given, with actual work and rest times (PLAN §3 names)', () => {
    const record = buildSessionRecord({ id, routine, state: endedEarly, registry, setLogs });

    expect(record.setLogs).toEqual(setLogs);
    expect(record.setLogs[0]).toMatchObject({
      duration: expect.anything(),
      restTaken: expect.anything(),
    });
  });

  it('records a completed workout as completed', () => {
    const short = aTimeline(aTimedWorkStep({ seconds: 10 }));
    const finished = engine.advanceTo(started(engine, short), at(60)).state;

    expect(
      buildSessionRecord({ id, routine, state: finished, registry, setLogs: [] }).endReason,
    ).toBe('completed');
  });

  it('is immutable', () => {
    const record = buildSessionRecord({ id, routine, state: endedEarly, registry, setLogs });

    expect(Object.isFrozen(record)).toBe(true);
    expect(Object.isFrozen(record.routine)).toBe(true);
    expect(Object.isFrozen(record.durations)).toBe(true);
    expect(Object.isFrozen(record.setLogs)).toBe(true);
  });

  it('is only built from a finished run (programmer error otherwise)', () => {
    expect(() =>
      buildSessionRecord({ id, routine, state: started(engine, demo), registry, setLogs }),
    ).toThrow(/finished/);
  });
});

describe('buildQuickSessionRecord (S4-15, Q2)', () => {
  it('has no routine, no work/rest split and all wall time active', () => {
    const record = buildQuickSessionRecord({
      id,
      startedAt: at(0),
      endedAt: at(600),
      endReason: 'completed',
      setLogs,
    });

    expect(record).toEqual({
      id,
      routine: null,
      startedAt: at(0),
      endedAt: at(600),
      endReason: 'completed',
      durations: { total: seconds(600), active: seconds(600), work: null, rest: null },
      setLogs,
    });
    expect(Object.isFrozen(record.durations)).toBe(true);
  });
});
