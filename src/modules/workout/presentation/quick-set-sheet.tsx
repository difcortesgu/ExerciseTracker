import type { ReactElement } from 'react';

import type { UnitPreferences } from '@modules/settings';
import { BodyText } from '@shared/ui';

import type { QuickExerciseEntry } from '../application/quick/quick-workout-session';
import type { SetLogValues } from '../domain/set-log';

import { SetLogSheet } from './set-log-sheet';
import { useSetLogForm, type SetLogSaveOutcome } from './use-set-log-form';

export interface QuickSetSheetProps {
  readonly entry: QuickExerciseEntry;
  /** "Set 3" for a new set or the corrected one. */
  readonly subtitle: string;
  /** The values to start from: the prefilled next set or the logged set. */
  readonly values: SetLogValues;
  readonly units: UnitPreferences;
  readonly onSave: (values: SetLogValues) => SetLogSaveOutcome;
  readonly onClose: () => void;
}

/** The shared set form over the quick workout (S4-18); mount it with a key per set. */
export function QuickSetSheet({
  entry,
  subtitle,
  values,
  units,
  onSave,
  onClose,
}: QuickSetSheetProps): ReactElement {
  const form = useSetLogForm({ fields: entry.fields, values, units, onSave, onSaved: onClose });
  return (
    <>
      <SetLogSheet
        title={entry.exercise.name}
        subtitle={subtitle}
        form={form.view}
        onSave={form.save}
        onClose={onClose}
      />
      {form.failure === null ? null : <BodyText>{form.failure}</BodyText>}
    </>
  );
}
