import { settingsStorageFailed } from './settings-storage-failure';

describe('settingsStorageFailed', () => {
  it('describes the cause, including wrapped causes', () => {
    expect(
      settingsStorageFailed(new Error('Failed query', { cause: new Error('disk I/O error') })),
    ).toEqual({
      code: 'settings.storageFailed',
      message: 'Your settings could not be read or saved.',
      details: { cause: 'Failed query: disk I/O error' },
    });
  });
});
