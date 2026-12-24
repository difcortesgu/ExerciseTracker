import type { SessionDetail } from '@modules/history/application/history-dtos';
import { loggedFieldsOf } from '@modules/workout';
import { parseSessionId } from '@shared/domain/ids';

import { unwrap } from '../support/unwrap';

import { aSessionRecord } from './session-record.builder';
import { aCompletedSetLog } from './set-log.builder';

/**
 * Builder of the History detail DTO (S4-17): one exercise group ("Bodyweight Squat", reps) with
 * one completed log at step 3 (12 reps, 35 s work, 60 s rest). `id` names the session.
 */
export const aSessionDetail = (id = 'session-1', name = 'Demo'): SessionDetail => {
  const log = aCompletedSetLog({ stepIndex: 3, durationSeconds: 35, restTakenSeconds: 60 });
  const base = aSessionRecord();
  const session = {
    ...base,
    id: unwrap(parseSessionId(id)),
    routine: base.routine === null ? null : { ...base.routine, name },
    setLogs: [log],
  };
  return Object.freeze({
    session,
    groups: Object.freeze([
      Object.freeze({
        exerciseId: log.exerciseId,
        exerciseName: 'Bodyweight Squat',
        isArchived: false,
        fields: loggedFieldsOf(['reps']),
        logs: Object.freeze([log]),
      }),
    ]),
  });
};
