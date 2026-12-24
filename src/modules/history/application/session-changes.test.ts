import { RecordingLogger } from '@test/fakes/recording-logger';
import { sessionIdOf } from '@test/contracts/history/session-repository.contract';

import { createSessionChanges, type SessionChanged } from './session-changes';

const event: SessionChanged = {
  type: 'SessionChanged',
  sessionId: sessionIdOf('s1'),
  change: 'recorded',
};

describe('SessionChanges (S4-14, Observer)', () => {
  it('delivers each event to every listener in subscription order', () => {
    const changes = createSessionChanges(new RecordingLogger());
    const seen: string[] = [];
    changes.subscribe((each) => seen.push(`first:${each.change}`));
    changes.subscribe((each) => seen.push(`second:${each.change}`));

    changes.publish(event);

    expect(seen).toEqual(['first:recorded', 'second:recorded']);
  });

  it('stops delivering to a listener once unsubscribed', () => {
    const changes = createSessionChanges(new RecordingLogger());
    const listener = jest.fn();
    const unsubscribe = changes.subscribe(listener);

    unsubscribe();
    changes.publish(event);

    expect(listener).not.toHaveBeenCalled();
  });

  it('logs a throwing listener and still delivers to the others', () => {
    const logger = new RecordingLogger();
    const changes = createSessionChanges(logger);
    const listener = jest.fn();
    changes.subscribe(() => {
      throw new Error('boom');
    });
    changes.subscribe(listener);

    changes.publish(event);

    expect(listener).toHaveBeenCalledWith(event);
    expect(logger.entriesAt('error')).toEqual([
      {
        level: 'error',
        message: 'A session change listener failed.',
        context: { change: 'recorded', cause: 'Error: boom' },
      },
    ]);
  });
});
