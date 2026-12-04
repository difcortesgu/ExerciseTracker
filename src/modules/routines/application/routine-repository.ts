import { createToken } from '@shared/application/di/token';
import type { DomainError } from '@shared/domain/domain-error';
import type { RoutineId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';
import type { Result } from '@shared/domain/result';

import type { Routine } from '../domain/routine';

/**
 * Repository ports of the routines module (S2-10, ADR-005 §T4), split by consumer (Interface
 * Segregation). One SQLite adapter class implements both; the in-memory fake and the SQLite
 * adapter pass the **same** contract suite (`test/contracts/routines/routine-repository.contract.ts`).
 *
 * Contract common to every method: never throws or rejects; any storage failure (including a row
 * whose document cannot be decoded) is `err(routines.storageFailed)` with `details.cause`. Any tree
 * round-trips exactly — drafts with invalid values (0 rounds, empty blocks, 0 s rests) included —
 * through explicit row ⇄ domain mappers (Data Mapper).
 */
export type RoutineStorageError = DomainError<'routines.storageFailed'>;

/** A stored routine and when it was last saved (from the `Clock` port). */
export interface StoredRoutine {
  readonly routine: Routine;
  readonly updatedAt: Instant;
}

/** Port: reads. */
export interface RoutineReader {
  /** The stored routine, or `null` when the id is unknown. */
  findById(id: RoutineId): Promise<Result<StoredRoutine | null, RoutineStorageError>>;
  /**
   * Every stored routine with its tree, in any order (the use case sorts). Tens of routines of a few
   * KB each, so whole documents are read (ADR-005 §T4: status and estimate need the trees anyway).
   */
  list(): Promise<Result<readonly StoredRoutine[], RoutineStorageError>>;
}

export const RoutineReaderToken = createToken<RoutineReader>('routines.RoutineReader');

/** Port: writes. */
export interface RoutineWriter {
  /** Inserts, or replaces the stored routine with the same id (one row, one statement). */
  save(routine: Routine, updatedAt: Instant): Promise<Result<void, RoutineStorageError>>;
  /** Hard delete (A10); `ok(false)` when the id was unknown (nothing deleted). */
  delete(id: RoutineId): Promise<Result<boolean, RoutineStorageError>>;
}

export const RoutineWriterToken = createToken<RoutineWriter>('routines.RoutineWriter');
