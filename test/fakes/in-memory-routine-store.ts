import type {
  RoutineReader,
  RoutineStorageError,
  RoutineWriter,
  StoredRoutine,
} from '@modules/routines/application/routine-repository';
import { routineStorageFailed } from '@modules/routines/application/routine-storage-failure';
import type { Routine } from '@modules/routines/domain/routine';
import type { RoutineId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';
import { err, ok, type Result } from '@shared/domain/result';

type Stored<T> = Promise<Result<T, RoutineStorageError>>;

/**
 * In-memory fake of the routine repository ports (Repository pattern, S2-10): `RoutineReader` and
 * `RoutineWriter` over one map, like the SQLite adapter over one table. Passes the same contract
 * suite. Test helpers: arranged initial routines, `failWith` / `recover` and `writeCount`.
 */
export class InMemoryRoutineStore implements RoutineReader, RoutineWriter {
  private readonly routines = new Map<RoutineId, StoredRoutine>();
  private failure: unknown = null;
  private writeFailure: unknown = null;
  private writes = 0;

  constructor(initial: readonly StoredRoutine[] = []) {
    initial.forEach((stored) => this.routines.set(stored.routine.id, stored));
  }

  get writeCount(): number {
    return this.writes;
  }

  failWith(cause: unknown): void {
    this.failure = cause;
  }

  /** Reads keep working; every write fails with `cause`. */
  failWritesWith(cause: unknown): void {
    this.writeFailure = cause;
  }

  recover(): void {
    this.failure = null;
    this.writeFailure = null;
  }

  findById(id: RoutineId): Stored<StoredRoutine | null> {
    return this.run(() => this.routines.get(id) ?? null);
  }

  list(): Stored<readonly StoredRoutine[]> {
    return this.run(() => [...this.routines.values()]);
  }

  save(routine: Routine, updatedAt: Instant): Stored<void> {
    return this.write(() => {
      this.routines.set(routine.id, Object.freeze({ routine, updatedAt }));
    });
  }

  delete(id: RoutineId): Stored<boolean> {
    return this.write(() => this.routines.delete(id));
  }

  private write<T>(operation: () => T): Stored<T> {
    if (this.writeFailure !== null) {
      return Promise.resolve(err(routineStorageFailed(this.writeFailure)));
    }
    return this.run(() => {
      const result = operation();
      this.writes += 1;
      return result;
    });
  }

  private run<T>(operation: () => T): Stored<T> {
    return Promise.resolve(
      this.failure === null ? ok(operation()) : err(routineStorageFailed(this.failure)),
    );
  }
}
