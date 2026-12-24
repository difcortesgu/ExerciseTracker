import { eq } from 'drizzle-orm';

import type { RoutineId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';
import { andThen, ok, type Result } from '@shared/domain/result';
import type { SqliteDatabase } from '@shared/infrastructure/db/sqlite-database';
import { runStorageOperation } from '@shared/infrastructure/db/storage-operation';

import type {
  RoutineReader,
  RoutineStorageError,
  RoutineWriter,
  StoredRoutine,
} from '../application/routine-repository';
import { routineStorageFailed } from '../application/routine-storage-failure';
import type { Routine } from '../domain/routine';

import { decodeEach, type Decoded } from '@shared/infrastructure/db/stored-decoding';
import { routineToRow, storedRoutineFromRow } from './routine-row-mapper';
import { routines } from './routines.schema';

type Stored<T> = Promise<Result<T, RoutineStorageError>>;

/**
 * Runs one synchronous SQLite operation for a port method: a driver exception or a row that cannot
 * be mapped becomes `routines.storageFailed` with its cause; the promise never rejects (port
 * contract, S2-10).
 */
function runStorage<T>(operation: () => Decoded<T>): Stored<T> {
  return runStorageOperation(operation, routineStorageFailed);
}

/**
 * Adapter (Repository): `RoutineReader` and `RoutineWriter` on SQLite (S2-10, ADR-005 §4). One row
 * per routine holding the whole tree as a versioned document, so saving is a single upsert and a
 * delete leaves no orphan data. Rows are mapped by `routine-row-mapper.ts` (Data Mapper).
 */
export class SqliteRoutineStore implements RoutineReader, RoutineWriter {
  constructor(private readonly database: SqliteDatabase) {}

  findById(id: RoutineId): Stored<StoredRoutine | null> {
    return runStorage(() => {
      const row = this.database.select().from(routines).where(eq(routines.id, id)).get();
      return row === undefined ? ok(null) : storedRoutineFromRow(row);
    });
  }

  list(): Stored<readonly StoredRoutine[]> {
    return runStorage(() =>
      decodeEach(this.database.select().from(routines).all(), storedRoutineFromRow),
    );
  }

  save(routine: Routine, updatedAt: Instant): Stored<void> {
    return runStorage(() =>
      andThen(routineToRow(routine, updatedAt), (row) => {
        this.database
          .insert(routines)
          .values(row)
          .onConflictDoUpdate({ target: routines.id, set: row })
          .run();
        return ok(undefined);
      }),
    );
  }

  delete(id: RoutineId): Stored<boolean> {
    return runStorage(() => {
      const deleted = this.database
        .delete(routines)
        .where(eq(routines.id, id))
        .returning({ id: routines.id })
        .all();
      return ok(deleted.length > 0);
    });
  }
}
