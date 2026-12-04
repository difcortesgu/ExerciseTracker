import * as fc from 'fast-check';

import type {
  RoutineReader,
  RoutineWriter,
  StoredRoutine,
} from '@modules/routines/application/routine-repository';
import { instantFromEpochMilliseconds, type Instant } from '@shared/domain/instant';

import { anyRoutine } from '../../builders/routine-draft.arbitrary';
import { routineIdOf } from '../../builders/routine-ids';
import { aBlock, anExerciseStep, aRestStep, aRoutine, aSet } from '../../builders/routine.builder';
import { unwrap } from '../../support/unwrap';
import { defineContract } from '../contract-harness';

type RoutineStore = RoutineReader & RoutineWriter;

const at = (epochMilliseconds: number): Instant =>
  unwrap(instantFromEpochMilliseconds(epochMilliseconds));

const T1 = at(1_767_225_600_000);
const T2 = at(1_767_225_660_123);

const byId = (stored: readonly StoredRoutine[]) =>
  [...stored].sort((first, second) => first.routine.id.localeCompare(second.routine.id));

/** A draft with every kind of invalid value and full-precision targets. */
const aDraftWithInvalidValues = () =>
  aRoutine()
    .named('')
    .withNotes('Line 1\nLine 2 💪')
    .with(
      aBlock().label('Empty').repeat(0).restBetweenRounds(0).withNoChildren(),
      aBlock().repeat(2.5).with(anExerciseStep().timed().withNoSets()),
      aRestStep().duration(0),
      anExerciseStep()
        .forExercise('unknown-exercise')
        .withSets(
          aSet()
            .reps(0.5)
            .weight(0.1 + 0.2, 'kg')
            .distance(1, 'mi')
            .duration(12.345)
            .restAfter(0.001),
          aSet().withoutReps().weight(135, 'lb').restAfter(0),
        ),
    )
    .build();

/**
 * Contract of the routine repository ports (S2-10, ADR-005 §4): run by `InMemoryRoutineStore` and
 * `SqliteRoutineStore` (fresh `:memory:` database per case). Storage failures are covered by each
 * implementation's own test.
 */
export const describeRoutineRepositoryContract = defineContract<RoutineStore>(
  'RoutineReader & RoutineWriter',
  (store) => {
    it('finds nothing for an unknown id and lists nothing at first', async () => {
      expect(await store().findById(routineIdOf('missing'))).toEqual({ ok: true, value: null });
      expect(await store().list()).toEqual({ ok: true, value: [] });
    });

    it('stores a routine and reads it back with its last-updated instant', async () => {
      const routine = aRoutine()
        .with(aBlock().repeat(3).with(anExerciseStep(), aRestStep()))
        .build();

      expect(await store().save(routine, T1)).toEqual({ ok: true, value: undefined });

      expect(await store().findById(routine.id)).toEqual({
        ok: true,
        value: { routine, updatedAt: T1 },
      });
    });

    it('round-trips a draft with invalid values and full-precision targets exactly', async () => {
      const draft = aDraftWithInvalidValues();
      await store().save(draft, T1);

      expect(await store().findById(draft.id)).toEqual({
        ok: true,
        value: { routine: draft, updatedAt: T1 },
      });
    });

    it('round-trips any tree, ready or draft, at any depth (property)', async () => {
      await fc.assert(
        fc.asyncProperty(anyRoutine(), async (routine) => {
          await store().save(routine, T2);

          expect(await store().findById(routine.id)).toEqual({
            ok: true,
            value: { routine, updatedAt: T2 },
          });
        }),
        { numRuns: 50 },
      );
    });

    it('replaces the stored routine with the same id', async () => {
      const original = aRoutine().withId('r-1').named('Before').build();
      const edited = aRoutine().withId('r-1').named('After').with(aRestStep()).build();
      await store().save(original, T1);

      await store().save(edited, T2);

      expect(await store().findById(original.id)).toEqual({
        ok: true,
        value: { routine: edited, updatedAt: T2 },
      });
      expect(unwrap(await store().list())).toHaveLength(1);
    });

    it('lists every stored routine with its instant', async () => {
      const first = aRoutine().withId('r-1').build();
      const second = aRoutine().withId('r-2').with(aRestStep()).build();
      await store().save(first, T1);
      await store().save(second, T2);

      expect(byId(unwrap(await store().list()))).toEqual([
        { routine: first, updatedAt: T1 },
        { routine: second, updatedAt: T2 },
      ]);
    });

    it('deletes a routine (true), after which it is not found nor listed', async () => {
      const kept = aRoutine().withId('kept').build();
      const deleted = aRoutine().withId('deleted').build();
      await store().save(kept, T1);
      await store().save(deleted, T1);

      expect(await store().delete(deleted.id)).toEqual({ ok: true, value: true });

      expect(await store().findById(deleted.id)).toEqual({ ok: true, value: null });
      expect(unwrap(await store().list())).toEqual([{ routine: kept, updatedAt: T1 }]);
    });

    it('answers false when deleting an unknown id and changes nothing', async () => {
      const kept = aRoutine().build();
      await store().save(kept, T1);

      expect(await store().delete(routineIdOf('missing'))).toEqual({ ok: true, value: false });
      expect(unwrap(await store().list())).toHaveLength(1);
    });

    it('stores a deleted id again from scratch (no leftover data)', async () => {
      const routine = aRoutine().withId('r-1').with(aBlock().with(aRestStep())).build();
      const replacement = aRoutine().withId('r-1').with().build();
      await store().save(routine, T1);
      await store().delete(routine.id);

      await store().save(replacement, T2);

      expect(await store().findById(routine.id)).toEqual({
        ok: true,
        value: { routine: replacement, updatedAt: T2 },
      });
    });
  },
);
