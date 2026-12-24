import { DeleteSessionToken } from './delete-session';
import { DeleteSetLogToken } from './delete-set-log';
import { FindLastSessionLogsToken } from './find-last-session-logs';
import { GetSessionToken } from './get-session';
import { ListSessionsToken } from './list-sessions';
import { RecordSessionToken } from './record-session';
import { SessionChangesToken } from './session-changes';
import { SessionRepositoryToken } from './session-repository';
import { UpdateSetLogToken } from './update-set-log';

const TOKENS = [
  // Port (implemented by the SQLite adapter, wired in src/core/di)
  [SessionRepositoryToken, 'history.SessionRepository'],
  // Observer subject for SessionChanged (history screens now, stats in Sprint 5)
  [SessionChangesToken, 'history.SessionChanges'],
  // Use cases resolved by presentation
  [ListSessionsToken, 'history.ListSessions'],
  [GetSessionToken, 'history.GetSession'],
  [UpdateSetLogToken, 'history.UpdateSetLog'],
  [DeleteSetLogToken, 'history.DeleteSetLog'],
  [DeleteSessionToken, 'history.DeleteSession'],
  // Use cases bound to the workout ports SessionRecorder / LastSessionLookup (ADR-007 §2)
  [RecordSessionToken, 'history.RecordSession'],
  [FindLastSessionLogsToken, 'history.FindLastSessionLogs'],
] as const;

describe('history port and use-case tokens', () => {
  it.each(TOKENS)('names its token after the port or use case (%#)', (token, description) => {
    expect(token.description).toBe(description);
  });

  it('gives every port and use case its own token', () => {
    const keys = TOKENS.map(([token]) => token.key);

    expect(new Set(keys).size).toBe(keys.length);
  });
});
