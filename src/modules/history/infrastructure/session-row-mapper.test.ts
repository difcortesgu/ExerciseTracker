import { parseSessionId } from '@shared/domain/ids';
import { aCompletedSetLog, aSkippedSetLog } from '@test/builders/set-log.builder';
import { unwrap } from '@test/support/unwrap';

import { completedSetLogFromRow, setLogFromRow, setLogToRow } from './session-row-mapper';

const sessionId = unwrap(parseSessionId('session-1'));

describe('session row mapper (S4-07)', () => {
  it('maps a set log to a row and back unchanged', () => {
    const log = aCompletedSetLog({ restTakenSeconds: null });

    expect(setLogFromRow(setLogToRow(sessionId, log))).toEqual({ ok: true, value: log });
  });

  it('reads a completed log as completed', () => {
    const log = aCompletedSetLog();

    expect(completedSetLogFromRow(setLogToRow(sessionId, log))).toEqual({ ok: true, value: log });
  });

  it('refuses a skipped log where only completed ones are expected', () => {
    expect(completedSetLogFromRow(setLogToRow(sessionId, aSkippedSetLog()))).toEqual({
      ok: false,
      error: 'set log 3 is not completed',
    });
  });
});
