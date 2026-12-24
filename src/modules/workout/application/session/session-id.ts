import { parseSessionId, type SessionId } from '@shared/domain/ids';

/**
 * The id of a new session, minted when its journal begins (R1); an empty one from the
 * `IdGenerator` is a programmer error.
 */
export function newSessionId(next: string): SessionId {
  const id = parseSessionId(next);
  if (!id.ok) throw new Error('The id generator returned an empty session id.');
  return id.value;
}
