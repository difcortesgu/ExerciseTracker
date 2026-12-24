import { domainError } from '@shared/domain/domain-error';

import { sessionSaveFailed } from './session-save-state';

describe('sessionSaveFailed (S4-08)', () => {
  it('wraps the recorder error with its code as the cause', () => {
    const error = sessionSaveFailed(domainError('history.storage', 'Disk full.'));

    expect(error).toMatchObject({
      code: 'workout.sessionSaveFailed',
      details: { cause: 'history.storage' },
    });
  });
});
