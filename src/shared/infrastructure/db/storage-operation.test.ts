import { domainError, type DomainError } from '@shared/domain/domain-error';
import { err, ok } from '@shared/domain/result';

import { runStorageOperation } from './storage-operation';

type TestStorageError = DomainError<'test.storageFailed'>;

/** Stands in for a module's `…StorageFailed(cause)` error factory. */
const testStorageFailed = (cause: unknown): TestStorageError =>
  domainError('test.storageFailed', 'Test storage failed.', { cause });

describe('runStorageOperation (shared by every SQLite adapter, Sprint 2 design review)', () => {
  it('resolves with the value of a successful operation', async () => {
    expect(await runStorageOperation(() => ok([1, 2]), testStorageFailed)).toEqual({
      ok: true,
      value: [1, 2],
    });
  });

  it('turns a failed operation (e.g. a corrupt row) into the module storage error, with the reason as cause', async () => {
    const outcome = await runStorageOperation(
      () => err('row "r-1": unknown kind'),
      testStorageFailed,
    );

    expect(outcome).toEqual({
      ok: false,
      error: expect.objectContaining({
        code: 'test.storageFailed',
        details: { cause: 'row "r-1": unknown kind' },
      }) as unknown,
    });
  });

  it('resolves (never rejects) with the module storage error when the driver throws', async () => {
    const thrown = new TypeError('The database connection is not open');

    const outcome = await runStorageOperation(() => {
      throw thrown;
    }, testStorageFailed);

    expect(outcome).toEqual({
      ok: false,
      error: expect.objectContaining({
        code: 'test.storageFailed',
        details: { cause: thrown },
      }) as unknown,
    });
  });
});
