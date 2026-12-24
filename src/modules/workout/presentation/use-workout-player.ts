import { useCallback, useState, useSyncExternalStore } from 'react';

import { useUnitPreferences, type UnitPreferences } from '@modules/settings';
import type { Result } from '@shared/domain/result';

import type { LogSetError } from '../application/workout-errors';
import type { WorkoutSession } from '../application/session/workout-session';
import type { WorkoutSnapshot } from '../application/session/workout-snapshot';
import type { PlayerCommandType } from '../domain/player-commands';
import type { SetLogValues } from '../domain/set-log';

import type { EnabledControls } from './player-controls';

const REFUSED = 'That is not possible right now.';

export interface WorkoutPlayer {
  readonly snapshot: WorkoutSnapshot;
  readonly units: UnitPreferences;
  /** From the snapshot's `allowedCommands`; the engine owns the rules (S3-18). */
  readonly enabled: EnabledControls;
  readonly pause: () => void;
  readonly resume: () => void;
  readonly skip: () => void;
  readonly back: () => void;
  readonly done: () => void;
  readonly endWorkout: () => void;
  readonly saveSet: (stepIndex: number, values: SetLogValues) => Result<unknown, LogSetError>;
  /** Saves the finished workout again after a failure (S4-20). */
  readonly retrySave: () => void;
  readonly closeLogSheet: () => void;
  /** Sets with values (skipped ones are not counted), for "End workout? Your n logged sets…". */
  readonly loggedSetCount: number;
  /** A command the session refused (only possible with a stale tap), until the next one works. */
  readonly refusal: string | null;
}

/**
 * View model (MVVM) of the running player (S3-17 to S3-20) over the `WorkoutSession` interface:
 * the snapshot through `useSyncExternalStore(session.subscribe, session.snapshot)` (ADR-006 §T2),
 * the controls' enabled state straight from the snapshot, and the commands forwarded to the
 * session. No time math, counting or step rules here.
 */
export function useWorkoutPlayer(session: WorkoutSession): WorkoutPlayer {
  const subscribe = useCallback((listener: () => void) => session.subscribe(listener), [session]);
  const getSnapshot = useCallback(() => session.snapshot(), [session]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);
  const { units } = useUnitPreferences();
  const [refusal, setRefusal] = useState<string | null>(null);

  const send = useCallback(
    (type: PlayerCommandType) => () => {
      setRefusal(session.dispatch({ type }).ok ? null : REFUSED);
    },
    [session],
  );
  const saveSet = useCallback(
    (stepIndex: number, values: SetLogValues) => session.logSet(stepIndex, values),
    [session],
  );
  const retrySave = useCallback(() => session.retrySave(), [session]);
  const closeLogSheet = useCallback(() => session.closeLogSheet(), [session]);

  const allowed = (control: keyof EnabledControls) => snapshot.allowedCommands.has(control);

  return {
    snapshot,
    units,
    enabled: {
      pause: allowed('pause'),
      resume: allowed('resume'),
      skip: allowed('skip'),
      back: allowed('back'),
      done: allowed('done'),
    },
    pause: send('pause'),
    resume: send('resume'),
    skip: send('skip'),
    back: send('back'),
    done: send('done'),
    endWorkout: send('end'),
    saveSet,
    retrySave,
    closeLogSheet,
    loggedSetCount: snapshot.setLogs.filter(({ log }) => log.status === 'completed').length,
    refusal,
  };
}
