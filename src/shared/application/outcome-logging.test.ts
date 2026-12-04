import { domainError } from '@shared/domain/domain-error';
import { err, ok } from '@shared/domain/result';
import { RecordingLogger } from '@test/fakes/recording-logger';

import { createOutcomeLogger } from './outcome-logging';

describe('createOutcomeLogger (shared by every module use case, Sprint 2 design review)', () => {
  const failure = err(domainError('test.storageFailed', 'Storage failed.', { cause: 'disk' }));

  it('returns a successful outcome unchanged and logs nothing', () => {
    const logger = new RecordingLogger();
    const outcome = ok(42);

    const returned = createOutcomeLogger()(logger, 'Could not read.', outcome);

    expect(returned).toBe(outcome);
    expect(logger.entries).toEqual([]);
  });

  it('logs a failure at warn with its code and details and returns it unchanged', () => {
    const logger = new RecordingLogger();

    const returned = createOutcomeLogger()(logger, 'Could not read.', failure);

    expect(returned).toBe(failure);
    expect(logger.entries).toEqual([
      {
        level: 'warn',
        message: 'Could not read.',
        context: { code: 'test.storageFailed', details: { cause: 'disk' } },
      },
    ]);
  });

  it('logs the module’s expected outcomes (e.g. notFound) at info instead', () => {
    const logger = new RecordingLogger();
    const logged = createOutcomeLogger({ infoCodes: ['test.notFound'] });

    logged(logger, 'Could not open.', err(domainError('test.notFound', 'Gone.')));

    expect(logger.entries).toEqual([
      { level: 'info', message: 'Could not open.', context: { code: 'test.notFound' } },
    ]);
  });

  it('does not log the module’s user-input outcomes (e.g. validation) at all', () => {
    const logger = new RecordingLogger();
    const logged = createOutcomeLogger({ unloggedCodes: ['test.invalidInput'] });

    const outcome = err(domainError('test.invalidInput', 'Fix the form.'));

    expect(logged(logger, 'Could not save.', outcome)).toBe(outcome);
    expect(logger.entries).toEqual([]);
  });
});
