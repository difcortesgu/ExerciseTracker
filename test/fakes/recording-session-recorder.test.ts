import { domainError } from '@shared/domain/domain-error';
import { parseSessionId } from '@shared/domain/ids';
import { aSessionRecord } from '@test/builders/session-record.builder';
import { unwrap } from '@test/support/unwrap';

import { RecordingSessionRecorder } from './recording-session-recorder';

describe('RecordingSessionRecorder', () => {
  it('records every saved record and answers ok', async () => {
    const recorder = new RecordingSessionRecorder();
    const record = aSessionRecord();

    expect(await recorder.record(record)).toEqual({ ok: true, value: undefined });
    expect(recorder.saved).toEqual([record]);
  });

  it('answers the arranged failures in order, then ok again', async () => {
    const recorder = new RecordingSessionRecorder();
    const failure = domainError('history.storage', 'Disk full.');
    recorder.failNext(failure);

    expect(await recorder.record(aSessionRecord())).toEqual({ ok: false, error: failure });
    expect(await recorder.record(aSessionRecord())).toEqual({ ok: true, value: undefined });
    expect(recorder.saved).toHaveLength(2);
  });

  it('stores a record id once, like the idempotent port, and never a failed save', async () => {
    const recorder = new RecordingSessionRecorder();
    const first = aSessionRecord({ id: unwrap(parseSessionId('first')) });
    const second = aSessionRecord({ id: unwrap(parseSessionId('second')) });
    recorder.failNext(domainError('history.storage', 'Disk full.'));

    await recorder.record(second);
    await recorder.record(first);
    await recorder.record(first);

    expect(recorder.stored).toEqual([first]);
    expect(recorder.saved).toHaveLength(3);
  });
});
