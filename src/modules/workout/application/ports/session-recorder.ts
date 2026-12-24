import { createToken } from '@shared/application/di/token';
import type { DomainError } from '@shared/domain/domain-error';
import type { Result } from '@shared/domain/result';

import type { SessionRecord } from '../../domain/session-record';

/**
 * Port (ADR-007 §2, S4-08): stores a finished workout. Declared here, by the consumer, and
 * implemented by `history`'s `RecordSession` use case (bound at the composition root), because
 * `history → workout` is the allowed module edge and `workout → history` would close a cycle
 * (Dependency Inversion). Idempotent: saving the same `record.id` twice stores it once.
 *
 * The error is the base `DomainError` on purpose: workout treats every failure the same way
 * (keep the journal, show retry); the concrete codes (`history.storage`) belong to history.
 * Contract: never throws or rejects.
 */
export type SessionRecorder = (record: SessionRecord) => Promise<Result<void, DomainError>>;

export const SessionRecorderToken = createToken<SessionRecorder>('workout.SessionRecorder');
