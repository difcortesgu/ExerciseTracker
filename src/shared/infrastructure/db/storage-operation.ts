import { err, mapErr, type Result } from '@shared/domain/result';

/**
 * Runs one synchronous SQLite operation for a repository port method, shared by every module's
 * SQLite adapter (Sprint 2 design review: three identical copies before).
 *
 * A failed operation (e.g. a row that cannot be decoded, with the reason as error) and a driver
 * exception both become the module's storage error, built by `storageFailed` with the cause; the
 * promise never rejects (port contract of every repository).
 */
export function runStorageOperation<T, E>(
  operation: () => Result<T, unknown>,
  storageFailed: (cause: unknown) => E,
): Promise<Result<T, E>> {
  try {
    return Promise.resolve(mapErr(operation(), storageFailed));
  } catch (cause) {
    return Promise.resolve(err(storageFailed(cause)));
  }
}
