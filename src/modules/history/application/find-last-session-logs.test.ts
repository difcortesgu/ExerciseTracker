import { parseRoutineId } from '@shared/domain/ids';
import { aQuickSessionRecord, aSessionRecord } from '@test/builders/session-record.builder';
import { aHistoryFixture, SQUAT_REFERENCE } from '@test/support/history-fixture';
import { unwrap } from '@test/support/unwrap';

import { createFindLastSessionLogs } from './find-last-session-logs';

const record = aSessionRecord();
const routineId = unwrap(parseRoutineId('routine-demo'));

describe('FindLastSessionLogs (S4-10, Q7)', () => {
  it('returns the newest session of the routine and the per-exercise completed logs', async () => {
    const fixture = aHistoryFixture([record]);

    const logs = unwrap(
      await createFindLastSessionLogs(fixture)({ routineId, exerciseIds: [SQUAT_REFERENCE.id] }),
    );

    expect(logs).toEqual({ sameRoutine: record.setLogs, sameExercise: [record.setLogs[0]] });
  });

  it('has no same-routine logs for a quick workout or a routine never played', async () => {
    const fixture = aHistoryFixture([aQuickSessionRecord()]);
    const find = createFindLastSessionLogs(fixture);

    expect(unwrap(await find({ routineId: null, exerciseIds: [] }))).toEqual({
      sameRoutine: [],
      sameExercise: [],
    });
    expect(unwrap(await find({ routineId, exerciseIds: [] })).sameRoutine).toEqual([]);
  });

  it('passes a storage failure on and logs it', async () => {
    const fixture = aHistoryFixture([record]);
    fixture.repository.failWith('disk');

    const result = await createFindLastSessionLogs(fixture)({ routineId, exerciseIds: [] });

    expect(result).toMatchObject({ ok: false, error: { code: 'history.storage' } });
    expect(fixture.logger.entriesAt('warn')).toHaveLength(1);
  });

  it('passes a storage failure of the per-exercise query on', async () => {
    const fixture = aHistoryFixture([record]);
    fixture.repository.failWith('disk');

    const result = await createFindLastSessionLogs(fixture)({
      routineId: null,
      exerciseIds: [SQUAT_REFERENCE.id],
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'history.storage' } });
  });
});
