import { domainError } from '@shared/domain/domain-error';
import { anExerciseReference } from '@test/builders/routine-dtos.builder';
import { aSessionRecord } from '@test/builders/session-record.builder';
import { aCompletedSetLog } from '@test/builders/set-log.builder';
import { aTimedWorkStep, aTimelineExercise } from '@test/builders/timeline.builder';
import { sessionIdOf } from '@test/contracts/history/session-repository.contract';
import { aHistoryFixture, SQUAT_REFERENCE } from '@test/support/history-fixture';
import { unwrap } from '@test/support/unwrap';

import { createGetSession, UNKNOWN_EXERCISE_NAME } from './get-session';

const pushups = aTimelineExercise('pushups', 'Pushups', ['reps']);
const pushupsLog = (stepIndex: number) =>
  aCompletedSetLog({ stepIndex, step: aTimedWorkStep({ exercise: pushups }) });
const PUSHUPS_REFERENCE = anExerciseReference()
  .withId('pushups')
  .named('Push-ups')
  .tracking('reps')
  .archived()
  .build();

describe('GetSession (S4-14)', () => {
  it('groups consecutive logs of one exercise with current names and editable fields', async () => {
    const squat = aSessionRecord().setLogs;
    const record = aSessionRecord({
      setLogs: [pushupsLog(1), ...squat, pushupsLog(7), pushupsLog(9)],
    });
    const fixture = aHistoryFixture([record], [SQUAT_REFERENCE, PUSHUPS_REFERENCE]);

    const detail = unwrap(await createGetSession(fixture)(record.id));

    expect(detail.session).toEqual(record);
    expect(detail.groups).toEqual([
      {
        exerciseId: pushups.id,
        exerciseName: 'Push-ups',
        isArchived: true,
        fields: ['reps', 'rpe'],
        logs: [record.setLogs[0]],
      },
      {
        exerciseId: SQUAT_REFERENCE.id,
        exerciseName: 'Bodyweight Squat',
        isArchived: false,
        fields: ['weight', 'reps', 'rpe'],
        logs: squat,
      },
      expect.objectContaining({ exerciseId: pushups.id, logs: record.setLogs.slice(3) }),
    ]);
    expect(fixture.exercises.calls).toEqual([[pushups.id, SQUAT_REFERENCE.id]]);
  });

  it('names an exercise missing from the library and lets only RPE be edited', async () => {
    const record = aSessionRecord();
    const fixture = aHistoryFixture([record], []);

    const detail = unwrap(await createGetSession(fixture)(record.id));

    expect(detail.groups[0]).toMatchObject({
      exerciseName: UNKNOWN_EXERCISE_NAME,
      isArchived: true,
      fields: ['rpe'],
    });
  });

  it('answers history.notFound for an unknown session, logged at info', async () => {
    const fixture = aHistoryFixture();

    const result = await createGetSession(fixture)(sessionIdOf('nope'));

    expect(result).toMatchObject({ ok: false, error: { code: 'history.notFound' } });
    expect(fixture.logger.entriesAt('info')).toHaveLength(1);
  });

  it('passes storage and library failures on', async () => {
    const record = aSessionRecord();
    const broken = aHistoryFixture([record]);
    broken.repository.failWith('disk');
    const noLibrary = aHistoryFixture([record]);
    noLibrary.exercises.failWith(domainError('exercises.storageFailed', 'Disk.'));

    expect(await createGetSession(broken)(record.id)).toMatchObject({
      error: { code: 'history.storage' },
    });
    expect(await createGetSession(noLibrary)(record.id)).toMatchObject({
      error: { code: 'exercises.storageFailed' },
    });
  });
});
