import { domainError } from '@shared/domain/domain-error';
import { err, ok } from '@shared/domain/result';
import { routineIdOf } from '@test/builders/routine-ids';
import { RecordingLogger } from '@test/fakes/recording-logger';

import { logged, routineNotFound } from './routine-use-case-support';

describe('logged', () => {
  it('returns a success unchanged without logging', () => {
    const logger = new RecordingLogger();
    const outcome = ok(1);

    expect(logged(logger, 'message', outcome)).toBe(outcome);
    expect(logger.entries).toEqual([]);
  });

  it('logs a failure at warn with its code and details', () => {
    const logger = new RecordingLogger();
    const outcome = err(domainError('routines.storageFailed', 'x', { cause: 'disk' }));

    expect(logged(logger, 'Could not save.', outcome)).toBe(outcome);
    expect(logger.entries).toEqual([
      {
        level: 'warn',
        message: 'Could not save.',
        context: { code: 'routines.storageFailed', details: { cause: 'disk' } },
      },
    ]);
  });

  it('logs routines.notFound at info', () => {
    const logger = new RecordingLogger();

    logged(logger, 'Not found.', err(routineNotFound(routineIdOf('r-1'))));

    expect(logger.entriesAt('info')).toHaveLength(1);
    expect(logger.entriesAt('warn')).toHaveLength(0);
  });
});

describe('routineNotFound', () => {
  it('carries the id', () => {
    expect(routineNotFound(routineIdOf('r-1'))).toEqual({
      code: 'routines.notFound',
      message: 'The routine does not exist.',
      details: { id: 'r-1' },
    });
  });
});
