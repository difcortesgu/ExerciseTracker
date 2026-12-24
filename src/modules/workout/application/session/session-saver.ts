import type { Logger } from '@shared/application/logger';

import type { SessionRecord } from '../../domain/session-record';
import type { SessionRecorder } from '../ports/session-recorder';

import { sessionSaveFailed, type SessionSaveState } from './session-save-state';

export interface SessionSaverDependencies {
  readonly recorder: SessionRecorder;
  readonly logger: Logger;
  /** Called after every change of `state()` (the session refreshes its snapshot). */
  readonly onChange: () => void;
  /** Called once the record is stored (the journal is cleared then, S4-09). */
  readonly onSaved?: () => void;
}

export interface SessionSaver {
  /** `null` until `save` was called. */
  state(): SessionSaveState | null;
  /** Saves `record` (once per session; later calls are ignored). */
  save(record: SessionRecord): void;
  /** Saves the same record again after a failure; ignored otherwise. */
  retry(): void;
}

const SAVING: SessionSaveState = Object.freeze({ status: 'saving' });

/**
 * Saving one finished workout through `SessionRecorder` (S4-08, ADR-007 §2), shared by the timed
 * session and the quick workout: `saving` → `saved` (with the id) or `failed` (the summary stays,
 * the journal is kept, `retry()` tries again with the same record; the recorder is idempotent by
 * id, so a retry after an unclear failure never duplicates).
 */
export function createSessionSaver(deps: SessionSaverDependencies): SessionSaver {
  let record: SessionRecord | null = null;
  let current: SessionSaveState | null = null;

  const attempt = (toSave: SessionRecord): void => {
    current = SAVING;
    deps.onChange();
    void deps.recorder(toSave).then((saved) => {
      if (saved.ok) {
        current = Object.freeze({ status: 'saved', sessionId: toSave.id });
        deps.onSaved?.();
      } else {
        deps.logger.warn('The workout could not be saved.', { code: saved.error.code });
        current = Object.freeze({ status: 'failed', error: sessionSaveFailed(saved.error) });
      }
      deps.onChange();
    });
  };

  return Object.freeze({
    state: () => current,
    save(toSave: SessionRecord) {
      if (record !== null) return;
      record = toSave;
      attempt(toSave);
    },
    retry() {
      if (record !== null && current?.status === 'failed') attempt(record);
    },
  });
}
