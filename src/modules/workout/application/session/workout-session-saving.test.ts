import { domainError } from '@shared/domain/domain-error';
import { RecordingSessionRecorder } from '@test/fakes/recording-session-recorder';
import { flushPromises } from '@test/support/flush-promises';
import { aWorkoutSessionFixture } from '@test/support/workout-session-fixture';

const storageFailure = domainError('history.storage', 'Disk full.');

function endedSession(recorder = new RecordingSessionRecorder()) {
  const fixture = aWorkoutSessionFixture({ sessionRecorder: recorder });
  const session = fixture.start();
  fixture.tickAfter(20);
  session.dispatch({ type: 'end' });
  return { fixture, session, recorder };
}

describe('saving a finished workout (S4-08)', () => {
  it('does not save while the workout runs', () => {
    const recorder = new RecordingSessionRecorder();
    aWorkoutSessionFixture({ sessionRecorder: recorder }).start();

    expect(recorder.saved).toEqual([]);
  });

  it('saves the record once when the workout ends and shows saving, then saved', async () => {
    const { session, recorder } = endedSession();

    expect(session.snapshot().save).toEqual({ status: 'saving' });
    await flushPromises();

    const { record, save } = session.snapshot();
    expect(recorder.saved).toEqual([record]);
    expect(save).toEqual({ status: 'saved', sessionId: record?.id });
  });

  it('keeps the summary and shows a failed save with the recorder cause', async () => {
    const { session, fixture } = endedSession(
      new RecordingSessionRecorder().failNext(storageFailure),
    );
    await flushPromises();

    expect(session.snapshot()).toMatchObject({
      phase: 'finished',
      record: expect.anything(),
      save: {
        status: 'failed',
        error: { code: 'workout.sessionSaveFailed', details: { cause: 'history.storage' } },
      },
    });
    expect(fixture.logger.entriesAt('warn')).toEqual([
      expect.objectContaining({
        message: 'The workout could not be saved.',
        context: { code: 'history.storage' },
      }),
    ]);
  });

  it('saves the same record again on retry after a failure', async () => {
    const { session, recorder } = endedSession(
      new RecordingSessionRecorder().failNext(storageFailure),
    );
    await flushPromises();

    session.retrySave();
    expect(session.snapshot().save).toEqual({ status: 'saving' });
    await flushPromises();

    expect(recorder.saved).toHaveLength(2);
    expect(recorder.saved[1]).toBe(recorder.saved[0]);
    expect(session.snapshot().save?.status).toBe('saved');
  });

  it('ignores a retry while saving or after the save succeeded', async () => {
    const { session, recorder } = endedSession();

    session.retrySave();
    await flushPromises();
    session.retrySave();

    expect(recorder.saved).toHaveLength(1);
  });
});
