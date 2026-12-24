import type { ReactElement } from 'react';

import type { UnitPreferences } from '@modules/settings';
import type { Result } from '@shared/domain/result';
import { BodyText } from '@shared/ui';

import type { LogSetError } from '../application/workout-errors';
import type { SetLogEntry } from '../application/session/workout-snapshot';
import type { SetLogValues } from '../domain/set-log';

import { setSubtitle } from './player-texts';
import { SetLogSheet } from './set-log-sheet';
import { useSetLogForm } from './use-set-log-form';

export interface PlayerLogSheetProps {
  readonly entry: SetLogEntry;
  readonly units: UnitPreferences;
  readonly onSave: (stepIndex: number, values: SetLogValues) => Result<unknown, LogSetError>;
  /** After the values were stored. */
  readonly onSaved: () => void;
  readonly onClose: () => void;
}

/**
 * The log sheet of one set wired to its form view model (S3-19); the summary editor reuses it
 * (S3-20), so both validate and show messages the same way. Mount it with `key={stepIndex}`.
 */
export function PlayerLogSheet({
  entry,
  units,
  onSave,
  onSaved,
  onClose,
}: PlayerLogSheetProps): ReactElement {
  const form = useSetLogForm({
    fields: entry.fields,
    values: entry.log.status === 'completed' ? entry.log.values : null,
    units,
    onSave: (values) => onSave(entry.stepIndex, values),
    onSaved,
  });
  return (
    <>
      <SetLogSheet
        title={entry.step.exercise.name}
        subtitle={setSubtitle(entry)}
        form={form.view}
        onSave={form.save}
        onClose={onClose}
      />
      {form.failure === null ? null : <BodyText>{form.failure}</BodyText>}
    </>
  );
}
