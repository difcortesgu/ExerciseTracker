import { parseRoutineId } from '@shared/domain/ids';
import { instantFromEpochMilliseconds, type Instant } from '@shared/domain/instant';
import { map, ok, type Result } from '@shared/domain/result';

import type { StoredRoutine } from '../application/routine-repository';
import type { Routine } from '../domain/routine';

import { decodeId, decodeValue, type Decoded } from '@shared/infrastructure/db/stored-decoding';
import {
  decodeRoutineDocument,
  encodeRoutineDocument,
  ROUTINE_DOCUMENT_VERSION,
} from './routine-document';
import type { RoutineRow } from './routines.schema';

/**
 * Data Mapper between `routines` rows and the Routine aggregate (S2-10, ADR-005 §4): the tree goes
 * into the versioned `document` column; name and notes stay in their own columns. Reading validates
 * every column, so a corrupt row becomes a described failure (the adapter reports
 * `routines.storageFailed`), never a crash or an invalid domain value.
 */

/** The row for a routine saved at `updatedAt`; a non-finite value in the tree cannot be stored. */
export function routineToRow(routine: Routine, updatedAt: Instant): Result<RoutineRow, string> {
  return map(encodeRoutineDocument(routine.root), (document) => ({
    id: routine.id,
    name: routine.name,
    notes: routine.notes,
    document,
    documentVersion: ROUTINE_DOCUMENT_VERSION,
    updatedAt,
  }));
}

export function storedRoutineFromRow(row: RoutineRow): Decoded<StoredRoutine> {
  const id = decodeId(row.id, parseRoutineId, 'routine id');
  const root = decodeRoutineDocument(row.document, row.documentVersion);
  const updatedAt = decodeValue(row.updatedAt, instantFromEpochMilliseconds, 'updated_at');
  if (!id.ok) return id;
  if (!root.ok) return root;
  if (!updatedAt.ok) return updatedAt;
  const routine: Routine = Object.freeze({
    id: id.value,
    name: row.name,
    notes: row.notes,
    root: root.value,
  });
  return ok(Object.freeze({ routine, updatedAt: updatedAt.value }));
}
