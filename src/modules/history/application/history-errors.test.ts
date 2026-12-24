import { parseSessionId } from '@shared/domain/ids';
import { unwrap } from '@test/support/unwrap';

import { historyStorageFailed, sessionNotFound } from './history-errors';

const sessionId = unwrap(parseSessionId('session-1'));

describe('history errors (S4-07)', () => {
  it('describes a storage failure with its cause, including wrapped causes', () => {
    expect(
      historyStorageFailed(new Error('Failed query', { cause: new Error('disk I/O error') })),
    ).toEqual({
      code: 'history.storage',
      message: 'Your workout history could not be read or saved.',
      details: { cause: 'Failed query: disk I/O error' },
    });
  });

  it('names the missing session', () => {
    expect(sessionNotFound(sessionId)).toMatchObject({
      code: 'history.notFound',
      details: { sessionId: 'session-1' },
    });
  });

  it('names the missing set log of a session', () => {
    expect(sessionNotFound(sessionId, 3)).toMatchObject({
      code: 'history.notFound',
      details: { sessionId: 'session-1', stepIndex: 3 },
    });
  });
});
