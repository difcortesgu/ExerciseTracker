import { useEffect, type ReactElement } from 'react';

import type { UnitPreferences } from '@modules/settings';
import {
  SetLogSheet,
  useSetLogForm,
  type CompletedSetLog,
  type SetLogSaveOutcome,
  type SetLogValues,
} from '@modules/workout';
import { BodyText } from '@shared/ui';

import type { SessionExerciseGroup } from '../application/history-dtos';

import { setLabel } from './session-detail-texts';

export interface SessionLogEditorProps {
  readonly group: SessionExerciseGroup;
  readonly log: CompletedSetLog;
  readonly units: UnitPreferences;
  /** `UpdateSetLog` for this log. */
  readonly onSave: (values: SetLogValues) => Promise<SetLogSaveOutcome>;
  /** After the values were stored, or when the user closes the editor. */
  readonly onClose: () => void;
  /** Tells the screen whether there are unsaved edits (its leave guard). */
  readonly onChangedChange: (changed: boolean) => void;
}

/**
 * Corrects the values of one saved set with the same form as the player's log sheet and the
 * summary (`useSetLogForm`, `SetLogSheet`; S4-17). Times are read-only (Q3). Mount with
 * `key={stepIndex}`.
 */
export function SessionLogEditor({
  group,
  log,
  units,
  onSave,
  onClose,
  onChangedChange,
}: SessionLogEditorProps): ReactElement {
  const form = useSetLogForm({
    fields: group.fields,
    values: log.values,
    units,
    onSave,
    onSaved: onClose,
  });
  const { changed } = form;
  useEffect(() => {
    onChangedChange(changed);
    return () => onChangedChange(false);
  }, [changed, onChangedChange]);

  return (
    <>
      <SetLogSheet
        title={group.exerciseName}
        subtitle={setLabel(log)}
        form={form.view}
        onSave={form.save}
        onClose={onClose}
      />
      {form.failure === null ? null : <BodyText>{form.failure}</BodyText>}
    </>
  );
}
