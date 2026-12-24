import type { SessionDetail } from '@modules/history/application/history-dtos';
import { loggedFieldsOf, type SetLog } from '@modules/workout';
import { parseSessionId } from '@shared/domain/ids';

import { unwrap } from '../support/unwrap';

import { aSessionRecord } from './session-record.builder';
import { aCompletedSetLog } from './set-log.builder';

/**
 * Builder of the History detail DTO (S4-17): one exercise group ("Bodyweight Squat", reps) with
 * one completed log at step 3 (12 reps, 35 s work, 60 s rest) unless `logs` are given (all in
 * the one group). `id` names the session.
 */
export const aSessionDetail = (
  id = 'session-1',
  name = 'Demo',
  logs: readonly SetLog[] = [
    aCompletedSetLog({ stepIndex: 3, durationSeconds: 35, restTakenSeconds: 60 }),
  ],
): SessionDetail => {
  const [log] = logs;
  if (log === undefined) throw new Error('A session detail needs at least one log.');
  const base = aSessionRecord();
  const session = {
    ...base,
    id: unwrap(parseSessionId(id)),
    routine: base.routine === null ? null : { ...base.routine, name },
    setLogs: logs,
  };
  return Object.freeze({
    session,
    groups: Object.freeze([
      Object.freeze({
        exerciseId: log.exerciseId,
        exerciseName: 'Bodyweight Squat',
        isArchived: false,
        fields: loggedFieldsOf(['reps']),
        logs: Object.freeze([...logs]),
      }),
    ]),
  });
};
