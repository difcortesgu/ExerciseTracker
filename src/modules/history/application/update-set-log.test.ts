import { domainError } from '@shared/domain/domain-error';
import { createWeight } from '@shared/domain/weight';
import { aSessionRecord } from '@test/builders/session-record.builder';
import { sessionIdOf } from '@test/contracts/history/session-repository.contract';
import { aHistoryFixture } from '@test/support/history-fixture';
import { unwrap } from '@test/support/unwrap';

import { createUpdateSetLog } from './update-set-log';

const record = aSessionRecord();
const weight = unwrap(createWeight(40, 'kg'));
const values = { reps: 10, weight, distance: null, rpe: 7.5 };

describe('UpdateSetLog (S4-14, Q3)', () => {
  it('replaces only the values of the completed log and publishes setLogUpdated', async () => {
    const fixture = aHistoryFixture([record]);

    unwrap(await createUpdateSetLog(fixture)({ sessionId: record.id, stepIndex: 3, values }));

    const [edited, skipped] = unwrap(await fixture.repository.get(record.id))?.setLogs ?? [];
    expect(edited).toEqual({ ...record.setLogs[0], values });
    expect(skipped).toBe(record.setLogs[1]);
    expect(fixture.published).toEqual([
      { type: 'SessionChanged', sessionId: record.id, change: 'setLogUpdated' },
    ]);
  });

  it('rejects invalid values with every field (S3-10 rule) and changes nothing', async () => {
    const fixture = aHistoryFixture([record]);
    const invalid = { reps: 2.5, weight: null, distance: null, rpe: 11 };

    const result = await createUpdateSetLog(fixture)({
      sessionId: record.id,
      stepIndex: 3,
      values: invalid,
    });

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: 'workout.invalidSetLog',
        issues: [
          { field: 'reps', reason: 'notWholeNumber' },
          { field: 'rpe', reason: 'outOfRange' },
        ],
      },
    });
    expect(unwrap(await fixture.repository.get(record.id))).toEqual(record);
    expect(fixture.published).toEqual([]);
    expect(fixture.logger.entries).toEqual([]);
  });

  it('refuses to edit a skipped log', async () => {
    const fixture = aHistoryFixture([record]);

    const result = await createUpdateSetLog(fixture)({
      sessionId: record.id,
      stepIndex: 5,
      values,
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'history.setLogNotEditable' } });
  });

  it.each([
    ['an unknown session', 'nope', 3],
    ['an unknown step', 'session-1', 8],
  ])('answers history.notFound for %s', async (_case, id, stepIndex) => {
    const fixture = aHistoryFixture([record]);

    const result = await createUpdateSetLog(fixture)({
      sessionId: sessionIdOf(id),
      stepIndex,
      values,
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'history.notFound' } });
  });

  it('publishes nothing when the corrected log cannot be written', async () => {
    const fixture = aHistoryFixture([record]);
    fixture.repository.failWritesWith('disk');

    const result = await createUpdateSetLog(fixture)({
      sessionId: record.id,
      stepIndex: 3,
      values,
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'history.storage' } });
    expect(fixture.published).toEqual([]);
  });

  it('passes storage and library failures on and publishes nothing', async () => {
    const broken = aHistoryFixture([record]);
    broken.repository.failWith('disk');
    const noLibrary = aHistoryFixture([record]);
    noLibrary.exercises.failWith(domainError('exercises.storageFailed', 'Disk.'));
    const input = { sessionId: record.id, stepIndex: 3, values };

    expect(await createUpdateSetLog(broken)(input)).toMatchObject({
      error: { code: 'history.storage' },
    });
    expect(await createUpdateSetLog(noLibrary)(input)).toMatchObject({
      error: { code: 'exercises.storageFailed' },
    });
    expect([...broken.published, ...noLibrary.published]).toEqual([]);
  });
});
