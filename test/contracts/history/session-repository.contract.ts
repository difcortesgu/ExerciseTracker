import type { SessionRepository } from '@modules/history/application/session-repository';
import type { SessionRecord } from '@modules/workout/domain/session-record';
import type { CompletedSetLog } from '@modules/workout/domain/set-log';
import { createDistance } from '@shared/domain/distance';
import { parseRoutineId, parseSessionId, type SessionId } from '@shared/domain/ids';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { createWeight } from '@shared/domain/weight';

import { exerciseIdOf } from '../../builders/exercise.builder';
import { aQuickSessionRecord, aSessionRecord } from '../../builders/session-record.builder';
import { aCompletedSetLog, aSkippedSetLog } from '../../builders/set-log.builder';
import { aRound, aTimedWorkStep, aTimelineExercise } from '../../builders/timeline.builder';
import { unwrap } from '../../support/unwrap';
import { defineContract } from '../contract-harness';

const MINUTE = 60_000;
const T0 = 1_767_225_600_000;

export const sessionIdOf = (id: string): SessionId => unwrap(parseSessionId(id));

const instantAt = (minutes: number) => unwrap(instantFromEpochMilliseconds(T0 + minutes * MINUTE));

const ROW = aTimelineExercise('row', 'Row', ['weight', 'reps', 'distance']);
const PUSHUPS = aTimelineExercise('pushups', 'Pushups', ['reps']);

/** A completed log of `exercise` at `stepIndex`, completed `minutes` after T0. */
const aLog = (
  stepIndex: number,
  options: { exercise?: typeof ROW; minutes?: number; reps?: number; setNumber?: number } = {},
): CompletedSetLog =>
  aCompletedSetLog({
    stepIndex,
    step: aTimedWorkStep({
      exercise: options.exercise ?? ROW,
      exerciseStepId: `${(options.exercise ?? ROW).id}-step`,
      set: { number: options.setNumber ?? 1, of: 3 },
      rounds: [aRound('circuit', 2, 3), aRound('inner', 1, 2)],
      path: [0, 2, 1],
    }),
    values: {
      reps: options.reps ?? 10,
      ...(options.exercise === PUSHUPS
        ? {}
        : {
            weight: unwrap(createWeight(62.5, 'kg')),
            distance: unwrap(createDistance(250.5, 'm')),
          }),
      rpe: 8.5,
    },
    durationSeconds: 41.25,
    restTakenSeconds: 19.5,
    completedAt: instantAt(options.minutes ?? 1),
  });

/** A session started `minutes` after T0, with `setLogs`. */
const aSessionAt = (
  id: string,
  minutes: number,
  overrides: Partial<SessionRecord> = {},
): SessionRecord =>
  aSessionRecord({
    id: sessionIdOf(id),
    startedAt: instantAt(minutes),
    endedAt: instantAt(minutes + 10),
    ...overrides,
  });

const saved = async (repository: SessionRepository, ...records: readonly SessionRecord[]) => {
  for (const record of records) unwrap(await repository.save(record));
};

const notFound = { ok: false, error: expect.objectContaining({ code: 'history.notFound' }) };

/**
 * Contract of `SessionRepository` (S4-07, ADR-007 §1): `SqliteSessionRepository` and
 * `InMemorySessionRepository` are interchangeable (Liskov). Round trips are equal, writes change
 * one log at a time, deleting a session deletes its logs, lists are newest first and keyset-paged.
 */
export const describeSessionRepositoryContract = defineContract<SessionRepository>(
  'SessionRepository',
  (subject) => {
    const repository = () => subject();

    describe('save and get', () => {
      it('returns an equal record after a round trip (completed and skipped logs)', async () => {
        const record = aSessionAt('s1', 0, {
          setLogs: [aLog(1), aSkippedSetLog({ stepIndex: 3 }), aLog(5, { exercise: PUSHUPS })],
        });
        await saved(repository(), record);

        expect(await repository().get(record.id)).toEqual({ ok: true, value: record });
      });

      it('returns an equal quick workout (no routine, no work/rest split)', async () => {
        const record = aQuickSessionRecord({ setLogs: [aLog(0)] });
        await saved(repository(), record);

        expect(await repository().get(record.id)).toEqual({ ok: true, value: record });
      });

      it('returns null for an unknown id', async () => {
        expect(await repository().get(sessionIdOf('nope'))).toEqual({ ok: true, value: null });
      });

      it('stores a session once when it is saved twice (idempotent by id)', async () => {
        const first = aSessionAt('s1', 0);
        await saved(repository(), first, { ...first, endReason: 'ended', setLogs: [] });

        expect(await repository().get(first.id)).toEqual({ ok: true, value: first });
        const page = unwrap(await repository().list({ after: null, limit: 10 }));
        expect(page.items).toHaveLength(1);
      });
    });

    describe('list', () => {
      it('summarises sessions newest first', async () => {
        const quick = aQuickSessionRecord({
          id: sessionIdOf('q'),
          startedAt: instantAt(30),
          endReason: 'ended',
          setLogs: [aLog(0), aSkippedSetLog({ stepIndex: 1 })],
        });
        await saved(repository(), aSessionAt('s1', 0), quick);

        const page = unwrap(await repository().list({ after: null, limit: 10 }));

        expect(page).toEqual({
          items: [
            {
              id: quick.id,
              routineName: null,
              startedAt: instantAt(30),
              totalDuration: quick.durations.total,
              setCount: 1,
              endedEarly: true,
            },
            expect.objectContaining({ id: 's1', routineName: 'Demo', endedEarly: false }),
          ],
          next: null,
        });
      });

      it('pages with a keyset cursor, ties on the start ordered by id', async () => {
        await saved(
          repository(),
          aSessionAt('a', 0),
          aSessionAt('b', 10),
          aSessionAt('c', 10),
          aSessionAt('d', 20),
        );

        const first = unwrap(await repository().list({ after: null, limit: 3 }));
        const second = unwrap(await repository().list({ after: first.next, limit: 3 }));

        expect(first.items.map(({ id }) => id)).toEqual(['d', 'c', 'b']);
        expect(first.next).toEqual({ startedAt: instantAt(10), id: 'b' });
        expect(second).toEqual({ items: [expect.objectContaining({ id: 'a' })], next: null });
      });

      it('has no next page when the last page is exactly full', async () => {
        await saved(repository(), aSessionAt('a', 0), aSessionAt('b', 1));

        expect(unwrap(await repository().list({ after: null, limit: 2 })).next).toBeNull();
      });
    });

    describe('set logs', () => {
      const record = aSessionAt('s1', 0, { setLogs: [aLog(1), aLog(3, { exercise: PUSHUPS })] });

      it('replaces only the log at the step index', async () => {
        await saved(repository(), record);
        const edited = Object.freeze({
          ...aLog(1),
          values: { ...aLog(1).values, reps: 12, rpe: null },
        });

        unwrap(await repository().replaceSetLog(record.id, edited));

        expect(unwrap(await repository().get(record.id))?.setLogs).toEqual([
          edited,
          record.setLogs[1],
        ]);
      });

      it('deletes only one log; the last one leaves the session (Q3)', async () => {
        await saved(repository(), record);

        unwrap(await repository().deleteSetLog(record.id, 1));
        expect(unwrap(await repository().get(record.id))?.setLogs).toEqual([record.setLogs[1]]);

        unwrap(await repository().deleteSetLog(record.id, 3));
        expect(unwrap(await repository().get(record.id))).toEqual({ ...record, setLogs: [] });
      });

      it('answers history.notFound for an unknown session or step', async () => {
        await saved(repository(), record);

        expect(await repository().replaceSetLog(sessionIdOf('nope'), aLog(1))).toEqual(notFound);
        expect(await repository().replaceSetLog(record.id, aLog(7))).toEqual(notFound);
        expect(await repository().deleteSetLog(sessionIdOf('nope'), 1)).toEqual(notFound);
        expect(await repository().deleteSetLog(record.id, 7)).toEqual(notFound);
      });
    });

    describe('delete', () => {
      it('removes the session with its logs and leaves the others', async () => {
        const kept = aSessionAt('kept', 5);
        await saved(repository(), aSessionAt('s1', 0), kept);

        unwrap(await repository().delete(sessionIdOf('s1')));

        expect(await repository().get(sessionIdOf('s1'))).toEqual({ ok: true, value: null });
        expect(await repository().get(kept.id)).toEqual({ ok: true, value: kept });
        expect(await repository().deleteSetLog(sessionIdOf('s1'), 3)).toEqual(notFound);
      });

      it('answers history.notFound for an unknown session', async () => {
        expect(await repository().delete(sessionIdOf('nope'))).toEqual(notFound);
      });
    });

    describe('prefill queries (Q7)', () => {
      const other = unwrap(parseRoutineId('routine-other'));

      it('finds the newest session of a routine', async () => {
        const newest = aSessionAt('new', 20);
        await saved(
          repository(),
          aSessionAt('old', 0),
          newest,
          aSessionAt('other', 30, { routine: { id: other, name: 'Other' } }),
          aQuickSessionRecord({ startedAt: instantAt(40) }),
        );

        const routineId = unwrap(parseRoutineId('routine-demo'));
        expect(await repository().latestOfRoutine(routineId)).toEqual({ ok: true, value: newest });
      });

      it('finds no session of a routine never played', async () => {
        expect(await repository().latestOfRoutine(other)).toEqual({ ok: true, value: null });
      });

      it('finds per exercise the completed logs of the newest session containing it', async () => {
        const rowNew = [aLog(1, { minutes: 21 }), aLog(3, { minutes: 22, setNumber: 2 })];
        const pushupsOld = aLog(5, { exercise: PUSHUPS, minutes: 2 });
        await saved(
          repository(),
          aSessionAt('old', 0, { setLogs: [aLog(1, { minutes: 1, reps: 5 }), pushupsOld] }),
          aSessionAt('new', 20, { setLogs: [...rowNew, aSkippedSetLog({ stepIndex: 7 })] }),
          aSessionAt('skipped-only', 40, {
            setLogs: [
              aSkippedSetLog({ stepIndex: 1, step: aTimedWorkStep({ exercise: PUSHUPS }) }),
            ],
          }),
        );

        const logs = unwrap(
          await repository().latestLogsOf([ROW.id, PUSHUPS.id, exerciseIdOf('never')]),
        );

        expect(logs).toEqual([...rowNew, pushupsOld]);
      });

      it('finds nothing for no exercises', async () => {
        await saved(repository(), aSessionAt('s1', 0, { setLogs: [aLog(1)] }));

        expect(await repository().latestLogsOf([])).toEqual({ ok: true, value: [] });
      });
    });
  },
);
