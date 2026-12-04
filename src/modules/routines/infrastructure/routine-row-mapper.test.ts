import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { aDemoRoutine } from '@test/builders/demo-routine';
import { aBlock, aRoutine } from '@test/builders/routine.builder';
import { unwrap } from '@test/support/unwrap';

import { encodeRoutineDocument, ROUTINE_DOCUMENT_VERSION } from './routine-document';
import { routineToRow, storedRoutineFromRow } from './routine-row-mapper';
import type { RoutineRow } from './routines.schema';

const T1 = unwrap(instantFromEpochMilliseconds(1_767_225_600_000));

const failedWith = (pattern: RegExp) => ({
  ok: false,
  error: expect.stringMatching(pattern) as unknown,
});

const demoRow = (): RoutineRow => unwrap(routineToRow(aDemoRoutine(), T1));

describe('routine row mapper (Data Mapper, S2-10, ADR-005 §4)', () => {
  describe('routineToRow', () => {
    it('writes name, notes, the v1 document of the root and the instant', () => {
      const routine = aDemoRoutine();

      expect(routineToRow(routine, T1)).toEqual({
        ok: true,
        value: {
          id: 'demo',
          name: 'Demo circuit',
          notes: '',
          document: unwrap(encodeRoutineDocument(routine.root)),
          documentVersion: ROUTINE_DOCUMENT_VERSION,
          updatedAt: T1,
        },
      });
    });

    it('fails with the encoder cause when the tree holds a non-finite value', () => {
      const routine = aRoutine().with(aBlock().repeat(Number.NaN)).build();

      expect(routineToRow(routine, T1)).toEqual(failedWith(/repeat/));
    });
  });

  describe('storedRoutineFromRow', () => {
    it('reads back the routine and its instant exactly', () => {
      expect(storedRoutineFromRow(demoRow())).toEqual({
        ok: true,
        value: { routine: aDemoRoutine(), updatedAt: T1 },
      });
    });

    it('returns a frozen stored routine', () => {
      const stored = unwrap(storedRoutineFromRow(demoRow()));

      expect(Object.isFrozen(stored)).toBe(true);
      expect(Object.isFrozen(stored.routine)).toBe(true);
    });

    it.each<[string, Partial<RoutineRow>, RegExp]>([
      ['a blank id', { id: '  ' }, /routine id is blank/],
      ['a corrupt document', { document: '[]' }, /document is not an object/],
      ['an unsupported document version', { documentVersion: 2 }, /version 2/],
      ['a non-finite instant', { updatedAt: Number.NaN }, /updated_at/],
    ])('fails on %s', (_case, overrides, cause) => {
      expect(storedRoutineFromRow({ ...demoRow(), ...overrides })).toEqual(failedWith(cause));
    });
  });
});
