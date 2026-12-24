import { domainError } from '@shared/domain/domain-error';
import { aSessionRecord } from '@test/builders/session-record.builder';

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
});
