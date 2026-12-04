import { routineStorageFailed } from './routine-storage-failure';

describe('routineStorageFailed', () => {
  it('describes the cause of a storage failure, including wrapped causes', () => {
    const cause = new Error('Failed query', { cause: new Error('disk I/O error') });

    expect(routineStorageFailed(cause)).toEqual({
      code: 'routines.storageFailed',
      message: 'Your routines could not be read or saved.',
      details: { cause: 'Failed query: disk I/O error' },
    });
  });
});
